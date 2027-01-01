import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { synchronizeSelectedRepository } from "@/lib/project-synchronization";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ repositoryId: string }> };

export async function POST(request: NextRequest, context: Context) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) {
    return jsonError("Content-Type must be application/json.", 415);
  }

  const { repositoryId: rawId } = await context.params;
  if (!/^[1-9]\\d*$/.test(rawId)) return jsonError("A valid repository ID is required.");
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId)) return jsonError("A valid repository ID is required.");

  const admin = createAdminClient();
  const { data: repository } = await admin.from("selected_repositories")
    .select("default_branch").eq("user_id", user.id)
    .eq("repository_id", repositoryId).maybeSingle();
  if (!repository) return jsonError("Repository is no longer selected in this workspace.", 404);
  await admin.from("project_snapshots").update({
    sync_status: "syncing",
    last_sync_attempt_at: new Date().toISOString(),
    last_sync_error: null,
  }).eq("user_id", user.id).eq("repository_id", repositoryId).eq("branch", repository.default_branch);

  try {
    const result = await synchronizeSelectedRepository(admin, user.id, repositoryId);
    return Response.json({ refreshed: true, ...result }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Repository synchronization failed.";
    await admin.from("project_snapshots").update({
      sync_status: "failed",
      last_sync_attempt_at: new Date().toISOString(),
      last_sync_error: message.slice(0, 1000),
    }).eq("user_id", user.id).eq("repository_id", repositoryId).eq("branch", repository.default_branch);
    return jsonError(message, 502);
  }
}
