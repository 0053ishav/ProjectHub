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
  try {
    const result = await synchronizeSelectedRepository(admin, user.id, repositoryId);
    return Response.json({ refreshed: true, ...result }, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Repository synchronization failed.";
    return jsonError(message, 502);
  }
}
