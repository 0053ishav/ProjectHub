import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { discoverProject, normalizeRepository } from "@project-hub/core";
import { createGitHubReadAdapter } from "@project-hub/github";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createGitHubApp } from "@/lib/github-app";
import { isPositiveSafeInteger, jsonError, hasTrustedOrigin } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getOwnedInstallation(admin: ReturnType<typeof createAdminClient>, userId: string, id: number) {
  const { data, error } = await admin
    .from("github_installations")
    .select("id, installation_id, account_login, account_type, repository_selection, suspended_at")
    .eq("user_id", userId)
    .eq("installation_id", id)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const installationId = Number(request.nextUrl.searchParams.get("installationId"));
  if (!isPositiveSafeInteger(installationId)) return jsonError("A valid installationId is required.");

  const admin = createAdminClient();
  const installation = await getOwnedInstallation(admin, user.id, installationId);
  if (!installation || installation.suspended_at) return jsonError("Installation not found or unavailable.", 404);

  try {
    const github = createGitHubApp();
    const token = await github.createInstallationToken(installation.installation_id);
    const repositories = await github.listInstallationRepositories(token.token);
    const { data: selected, error } = await admin
      .from("selected_repositories")
      .select("repository_id")
      .eq("user_id", user.id)
      .eq("installation_id", installation.id);

    if (error) throw error;
    const selectedIds = new Set((selected ?? []).map((item) => Number(item.repository_id)));

    return Response.json({
      repositories: repositories.map((repository) => ({
        ...repository,
        selected: selectedIds.has(repository.id),
      })),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return jsonError("GitHub could not list repositories. Check that the App installation is still active.", 502);
  }
}

export async function POST(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) {
    return jsonError("Request origin is not allowed.", 403);
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return jsonError("Content-Type must be application/json.", 415);
  }

  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 16_384) return jsonError("Request body is too large.", 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.");
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const input = body as { installationId?: unknown; repositoryIds?: unknown };
  if (!isPositiveSafeInteger(input.installationId) || !Array.isArray(input.repositoryIds) ||
      input.repositoryIds.length > 100 ||
      input.repositoryIds.some((id) => !isPositiveSafeInteger(id)) ||
      new Set(input.repositoryIds).size !== input.repositoryIds.length) {
    return jsonError("Provide a valid installationId and up to 100 unique repository IDs.");
  }

  const admin = createAdminClient();
  const installation = await getOwnedInstallation(admin, user.id, input.installationId);
  if (!installation || installation.suspended_at) return jsonError("Installation not found or unavailable.", 404);

  try {
    const github = createGitHubApp();
    const token = await github.createInstallationToken(installation.installation_id);
    const accessible = await github.listInstallationRepositories(token.token);
    const accessibleIds = new Set(accessible.map((repository) => repository.id));
    if (input.repositoryIds.some((id) => !accessibleIds.has(id as number))) {
      return jsonError("One or more repositories are no longer accessible through this installation.", 403);
    }
    const byId = new Map(accessible.map((repository) => [repository.id, repository]));
    const chosen = input.repositoryIds.map((id) => byId.get(id as number));

    if (chosen.some((repository) => !repository)) {
      return jsonError("One or more repositories are no longer accessible through this installation.", 403);
    }
    if (chosen.some((repository) => !repository!.defaultBranch)) {
      return jsonError("A selected repository has no default branch and cannot be indexed yet.");
    }

    if (chosen.length) {
      const rows = chosen.map((repository) => ({
        user_id: user.id,
        installation_id: installation.id,
        repository_id: repository!.id,
        owner: repository!.owner,
        name: repository!.name,
        full_name: repository!.fullName,
        is_private: repository!.private,
        default_branch: repository!.defaultBranch!,
      }));
      const { error } = await admin.from("selected_repositories").upsert(rows, {
        onConflict: "user_id,repository_id",
      });
      if (error) throw error;
    }

    // Delete every previously selected repository from this installation that is
    // absent from the new selection. The FK cascades deletion to its cached snapshots.
    let removal = admin.from("selected_repositories")
      .delete()
      .eq("user_id", user.id)
      .eq("installation_id", installation.id);

    if (input.repositoryIds.length) {
      removal = removal.not("repository_id", "in", `(${input.repositoryIds.join(",")})`);
    }

    const { error: deleteError } = await removal;
    if (deleteError) throw deleteError;

    const discovery = [];
    for (const repository of chosen) {
      const normalized = normalizeRepository({
        repositoryId: repository!.id,
        owner: repository!.owner,
        name: repository!.name,
        defaultBranch: repository!.defaultBranch!,
      });
      try {
        const scopedToken = await github.createInstallationToken(installation.installation_id, {
          repositoryIds: [repository!.id],
        });
        const readAdapter = createGitHubReadAdapter({
          tokenProvider: async () => scopedToken.token,
        });
        const snapshot = await discoverProject({
          repository: normalized,
          branch: normalized.defaultBranch,
          github: readAdapter,
        });
        const serialized = JSON.stringify(snapshot);
        const contentHash = createHash("sha256").update(serialized).digest("hex");
        const { error } = await admin.from("project_snapshots").upsert({
          user_id: user.id,
          repository_id: repository!.id,
          branch: snapshot.branch,
          commit_sha: snapshot.commitSha,
          phms_version: snapshot.phmsVersion,
          project_id: snapshot.project.id,
          project_name: snapshot.project.name,
          project_description: snapshot.project.description ?? null,
          project_status: snapshot.project.status ?? null,
          snapshot,
          content_hash: contentHash,
          fetched_at: snapshot.fetchedAt,
          stale_after: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
        }, { onConflict: "user_id,repository_id,branch" });
        if (error) throw error;
        discovery.push({ repositoryId: repository!.id, ok: true, projectName: snapshot.project.name });
      } catch {
        discovery.push({
          repositoryId: repository!.id,
          ok: false,
          message: "Repository is saved, but Project Hub could not build a valid PHMS snapshot.",
        });
      }
    }

    return Response.json({ saved: chosen.length, discovery }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return jsonError("Repository selection could not be saved. Please retry.", 502);
  }
}
