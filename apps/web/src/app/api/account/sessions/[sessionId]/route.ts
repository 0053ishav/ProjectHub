import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";
type Context = { params: Promise<{ sessionId: string }> };

export async function DELETE(request: NextRequest, context: Context) {
  await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) return jsonError("Request origin is not allowed.", 403);
  const { sessionId } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) return jsonError("A valid session ID is required.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("revoke_my_auth_session", { target_session_id: sessionId });
  if (error) return jsonError("Session could not be revoked.", 500);
  if (data !== true) return jsonError("Session not found or it is the current session.", 404);
  return Response.json({ revoked: true }, { headers: { "Cache-Control": "private, no-store" } });
}
