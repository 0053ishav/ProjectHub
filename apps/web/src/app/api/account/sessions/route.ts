import { NextRequest } from "next/server";
import { requireUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { hasTrustedOrigin, jsonError } from "@/lib/http";
import { publicEnv } from "@/lib/public-env";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  await requireUser();
  if (!hasTrustedOrigin(request, publicEnv.siteUrl())) {
    return jsonError("Request origin is not allowed.", 403);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signOut({ scope: "global" });
  if (error) return jsonError("Could not revoke all sessions. Please retry.", 500);

  return Response.json({ signedOut: true }, {
    headers: { "Cache-Control": "private, no-store" },
  });
}
