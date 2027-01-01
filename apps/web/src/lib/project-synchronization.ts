import "server-only";

import { createHash } from "node:crypto";
import { discoverProject, normalizeRepository } from "@project-hub/core";
import { createGitHubReadAdapter } from "@project-hub/github";
import { createGitHubApp } from "@/lib/github-app";
import type { createAdminClient } from "@/lib/supabase/admin";

type AdminClient = ReturnType<typeof createAdminClient>;

export async function synchronizeSelectedRepository(
  admin: AdminClient,
  userId: string,
  repositoryId: number,
) {
  const { data: repository, error: repositoryError } = await admin
    .from("selected_repositories")
    .select("repository_id, owner, name, default_branch, installation_id")
    .eq("user_id", userId)
    .eq("repository_id", repositoryId)
    .maybeSingle();
  if (repositoryError) throw repositoryError;
  if (!repository) throw new Error("Repository is no longer selected in this workspace.");

  const { data: installation, error: installationError } = await admin
    .from("github_installations")
    .select("installation_id, suspended_at")
    .eq("user_id", userId)
    .eq("id", repository.installation_id)
    .maybeSingle();
  if (installationError) throw installationError;
  if (!installation || installation.suspended_at) throw new Error("GitHub App installation is unavailable.");

  const github = createGitHubApp();
  const token = await github.createInstallationToken(installation.installation_id, {
    repositoryIds: [repositoryId],
  });
  const accessible = await github.listInstallationRepositories(token.token);
  if (!accessible.some((item) => item.id === repositoryId)) {
    throw new Error("Repository access has been removed from the GitHub App installation.");
  }

  const normalized = normalizeRepository({
    repositoryId,
    owner: repository.owner,
    name: repository.name,
    defaultBranch: repository.default_branch,
  });
  const snapshot = await discoverProject({
    repository: normalized,
    branch: normalized.defaultBranch,
    github: createGitHubReadAdapter({ tokenProvider: async () => token.token }),
  });
  const contentHash = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
  const fetchedAt = snapshot.fetchedAt ?? new Date().toISOString();
  const { error: saveError } = await admin.from("project_snapshots").upsert({
    user_id: userId,
    repository_id: repositoryId,
    branch: snapshot.branch,
    commit_sha: snapshot.commitSha,
    phms_version: snapshot.phmsVersion,
    project_id: snapshot.project.id,
    project_name: snapshot.project.name,
    project_description: snapshot.project.description ?? null,
    project_status: snapshot.project.status ?? null,
    snapshot,
    content_hash: contentHash,
    fetched_at: fetchedAt,
    stale_after: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    sync_status: "current",
    last_sync_attempt_at: new Date().toISOString(),
    last_sync_error: null,
  }, { onConflict: "user_id,repository_id,branch" });
  if (saveError) throw saveError;

  return {
    repositoryId,
    branch: snapshot.branch,
    commitSha: snapshot.commitSha,
    projectName: snapshot.project.name,
    fetchedAt,
  };
}
