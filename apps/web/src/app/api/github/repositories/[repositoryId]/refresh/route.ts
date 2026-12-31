import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { discoverProject, normalizeRepository } from "@project-hub/core";
import { createGitHubReadAdapter } from "@project-hub/github";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGitHubApp } from "@/lib/github-app";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ repositoryId: string }> };

export async function POST(request: NextRequest, context: Context) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  const { repositoryId: rawId } = await context.params;
  if (!/^[1-9]\d*$/.test(rawId)) return jsonError("A valid repository ID is required.");
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId)) return jsonError("A valid repository ID is required.");

  const admin = createAdminClient();
  const { data: repository, error: repoError } = await admin.from("selected_repositories")
    .select("repository_id, owner, name, default_branch, installation_id")
    .eq("user_id", user.id).eq("repository_id", repositoryId).maybeSingle();
  if (repoError) return jsonError("Repository could not be checked.", 500);
  if (!repository) return jsonError("Repository is not selected in this workspace.", 404);
  const { data: installation, error: installError } = await admin.from("github_installations")
    .select("installation_id, suspended_at").eq("user_id", user.id)
    .eq("id", repository.installation_id).maybeSingle();
  if (installError) return jsonError("GitHub connection could not be checked.", 500);
  if (!installation || installation.suspended_at) return jsonError("GitHub connection is unavailable.", 403);

  try {
    const github = createGitHubApp();
    const token = await github.createInstallationToken(installation.installation_id, { repositoryIds: [repositoryId] });
    const available = await github.listInstallationRepositories(token.token);
    if (!available.some((item) => item.id === repositoryId)) return jsonError("This repository is no longer accessible through the GitHub App.", 403);
    const normalized = normalizeRepository({
      repositoryId, owner: repository.owner, name: repository.name, defaultBranch: repository.default_branch,
    });
    const snapshot = await discoverProject({
      repository: normalized,
      branch: normalized.defaultBranch,
      github: createGitHubReadAdapter({ tokenProvider: async () => token.token }),
    });
    const serialized = JSON.stringify(snapshot);
    const contentHash = createHash("sha256").update(serialized).digest("hex");
    const fetchedAt = new Date().toISOString();
    const { error } = await admin.from("project_snapshots").upsert({
      user_id: user.id, repository_id: repositoryId, branch: snapshot.branch,
      commit_sha: snapshot.commitSha, phms_version: snapshot.phmsVersion,
      project_id: snapshot.project.id, project_name: snapshot.project.name,
      project_description: snapshot.project.description ?? null,
      project_status: snapshot.project.status ?? null, snapshot, content_hash: contentHash,
      fetched_at: fetchedAt, stale_after: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
    }, { onConflict: "user_id,repository_id,branch" });
    if (error) throw error;
    return Response.json({ refreshed: true, fetchedAt, commitSha: snapshot.commitSha, projectName: snapshot.project.name }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return jsonError("Project Hub could not refresh this repository. Check GitHub access and the PHMS manifest, then retry.", 502);
  }
}
