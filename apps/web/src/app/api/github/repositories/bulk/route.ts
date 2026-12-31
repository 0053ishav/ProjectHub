import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin, jsonError, isPositiveSafeInteger } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";

export async function DELETE(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 8192) return jsonError("Request body is too large.", 413);
  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("Invalid JSON body."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const ids = (body as { repositoryIds?: unknown }).repositoryIds;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100 || ids.some((id) => !isPositiveSafeInteger(id)) || new Set(ids).size !== ids.length) {
    return jsonError("Select between 1 and 100 unique repositories.");
  }
  const admin = createAdminClient();
  const { data, error } = await admin.from("selected_repositories").delete()
    .eq("user_id", user.id).in("repository_id", ids).select("repository_id");
  if (error) return jsonError("Selected repositories could not be removed.", 500);
  return Response.json({ removed: data?.length ?? 0 }, { headers: { "Cache-Control": "private, no-store" } });
}
