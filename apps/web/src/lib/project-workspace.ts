import "server-only";

import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";

export type StructuredBlock = { type: string; data: Record<string, unknown> };
export type SnapshotDocument = {
  id: string;
  type: string;
  title: string;
  path: string;
  section: string | null;
  status: "loaded" | "unavailable";
  parsed: { body: string; structuredBlocks: StructuredBlock[] } | null;
};
export type ProjectSnapshot = {
  project: { id?: string; name: string; description?: string; status?: string };
  branch: string;
  commitSha: string;
  phmsVersion: string;
  documents: SnapshotDocument[];
  warnings: unknown[];
};

export async function loadProjectWorkspace(repositoryId: number) {
  const user = await requireUser();
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const admin = createAdminClient();
  const { data: repository } = await admin.from("selected_repositories")
    .select("repository_id, full_name, default_branch, is_private, installation_id")
    .eq("user_id", user.id).eq("repository_id", repositoryId).maybeSingle();
  if (!repository) notFound();

  const { data: installation } = await admin.from("github_installations")
    .select("installation_id, suspended_at").eq("user_id", user.id)
    .eq("id", repository.installation_id).maybeSingle();
  if (!installation || installation.suspended_at) notFound();

  try {
    const verified = await verifyInstallationAccess(installation.installation_id);
    if (!verified.repositories.some((item) => item.id === repositoryId)) notFound();
  } catch {
    notFound();
  }

  const { data: record } = await admin.from("project_snapshots")
    .select("snapshot, commit_sha, fetched_at, stale_after, sync_status, last_sync_attempt_at, last_sync_error")
    .eq("user_id", user.id).eq("repository_id", repositoryId)
    .eq("branch", repository.default_branch).order("fetched_at", { ascending: false })
    .limit(1).maybeSingle();
  const snapshot = record?.snapshot as ProjectSnapshot | null;
  const { data: selectedProjects } = await admin.from("selected_repositories")
    .select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true });
  const projects = (selectedProjects ?? []).map((item) => ({
    repositoryId: item.repository_id,
    name: Number(item.repository_id) === repositoryId ? snapshot?.project.name ?? item.full_name : item.full_name,
    fullName: item.full_name,
  }));

  return {
    user,
    userLabel: user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.user_metadata?.user_name ?? user.email ?? "Signed in",
    repository: { ...repository, installation_id: installation.installation_id },
    record,
    snapshot,
    projects,
  };
}
