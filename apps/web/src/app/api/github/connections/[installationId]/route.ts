import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasTrustedOrigin, isPositiveSafeInteger, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ installationId: string }> };

export async function DELETE(request: NextRequest, context: Context) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) {
    return jsonError("Request origin is not allowed.", 403);
  }

  const { installationId: rawId } = await context.params;
  if (!/^[1-9]\d*$/.test(rawId)) return jsonError("A valid installation ID is required.");
  const installationId = Number(rawId);
  if (!isPositiveSafeInteger(installationId)) return jsonError("A valid installation ID is required.");

  const admin = createAdminClient();
  const { data: installation, error: lookupError } = await admin
    .from("github_installations")
    .select("id, account_login")
    .eq("user_id", user.id)
    .eq("installation_id", installationId)
    .maybeSingle();

  if (lookupError) return jsonError("Connection could not be checked.", 500);
  if (!installation) return jsonError("GitHub connection not found.", 404);

  // The database foreign keys cascade through selected repositories to snapshots.
  // This removes only this user's Project Hub association; it does not uninstall
  // the GitHub App or affect other users linked to the same installation.
  const { error } = await admin
    .from("github_installations")
    .delete()
    .eq("user_id", user.id)
    .eq("installation_id", installationId);

  if (error) return jsonError("GitHub connection could not be removed. Please retry.", 500);

  return Response.json({ removed: true, account: installation.account_login }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
