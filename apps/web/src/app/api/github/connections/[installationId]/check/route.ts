import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ installationId: string }> };

export async function POST(request: NextRequest, context: Context) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  const { installationId: rawId } = await context.params;
  if (!/^[1-9]\d*$/.test(rawId)) return jsonError("A valid installation ID is required.");
  const installationId = Number(rawId);
  if (!Number.isSafeInteger(installationId)) return jsonError("A valid installation ID is required.");
  const admin = createAdminClient();
  const { data: record, error } = await admin.from("github_installations")
    .select("installation_id, suspended_at").eq("user_id", user.id)
    .eq("installation_id", installationId).maybeSingle();
  if (error) return jsonError("Connection could not be checked.", 500);
  if (!record) return jsonError("GitHub connection not found.", 404);
  try {
    const result = await verifyInstallationAccess(installationId);
    return Response.json({
      ok: !record.suspended_at,
      checkedAt: new Date().toISOString(),
      accessibleRepositories: result.repositories.length,
      suspended: Boolean(record.suspended_at),
    }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return jsonError("GitHub could not verify this installation. Reinstall or restore the GitHub App access, then check again.", 502);
  }
}
