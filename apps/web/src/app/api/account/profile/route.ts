import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const user = await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  if (!(request.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return jsonError("Content-Type must be application/json.", 415);
  const length = Number(request.headers.get("content-length") ?? "0");
  if (length > 4096) return jsonError("Request body is too large.", 413);

  let body: unknown;
  try { body = await request.json(); } catch { return jsonError("Invalid JSON body."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return jsonError("Invalid request body.");
  const input = body as { displayName?: unknown; email?: unknown };
  if (typeof input.displayName !== "string" || input.displayName.trim().length < 1 || input.displayName.trim().length > 80) {
    return jsonError("Display name must be between 1 and 80 characters.");
  }
  const displayName = input.displayName.trim();
  const requestedEmail = typeof input.email === "string" ? input.email.trim().toLowerCase() : user.email ?? "";
  if (requestedEmail.length > 254 || (requestedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requestedEmail))) {
    return jsonError("Enter a valid email address.");
  }

  const emailChanged = Boolean(requestedEmail && requestedEmail !== (user.email ?? "").toLowerCase());
  if (emailChanged) {
    const lastSignIn = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : Number.NaN;
    if (!Number.isFinite(lastSignIn) || Date.now() - lastSignIn > 10 * 60 * 1000 || lastSignIn > Date.now() + 60_000) {
      return jsonError("For security, sign out and sign in again before changing your email.", 428);
    }
  }

  const supabase = await createClient();
  const attributes: { data: Record<string, unknown>; email?: string } = {
    data: { ...user.user_metadata, full_name: displayName, name: displayName },
  };
  if (emailChanged) attributes.email = requestedEmail;
  const { error } = await supabase.auth.updateUser(attributes);
  if (error) return jsonError(emailChanged ? "Profile could not be saved or email confirmation could not be started." : "Profile could not be saved.", 400);

  return Response.json({
    saved: true,
    displayName,
    emailChangePending: emailChanged,
    message: emailChanged ? "Profile saved. Confirm the email change using the verification message sent by Supabase Auth." : "Profile saved.",
  }, { headers: { "Cache-Control": "private, no-store" } });
}
