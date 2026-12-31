import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";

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
  if (length > 4_096) return jsonError("Request body is too large.", 413);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("Invalid JSON body.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body) ||
      (body as { confirmation?: unknown }).confirmation !== "DELETE") {
    return jsonError('Type "DELETE" to confirm account deletion.');
  }

  const lastSignIn = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : Number.NaN;
  if (!Number.isFinite(lastSignIn) || Date.now() - lastSignIn > 10 * 60 * 1000 ||
      lastSignIn > Date.now() + 60_000) {
    return jsonError("For security, sign out and sign in again before deleting your account.", 428);
  }

  // Clear this browser's session before deleting the Auth user. This ensures
  // the browser cannot keep presenting a stale session if the deletion succeeds.
  const supabase = await createClient();
  const { error: signOutError } = await supabase.auth.signOut({ scope: "local" });
  if (signOutError) return jsonError("Could not securely end this session. Account was not deleted.", 500);

  const admin = createAdminClient();
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return jsonError("Account deletion failed. Sign in again to retry.", 500);

  return Response.json({ deleted: true }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
