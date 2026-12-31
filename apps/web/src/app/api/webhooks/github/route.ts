import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > 1_048_576) return Response.json({ error: "Payload too large." }, { status: 413 });
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  const delivery = request.headers.get("x-github-delivery");
  const event = request.headers.get("x-github-event");
  if (!delivery || !event) return Response.json({ error: "Missing GitHub webhook headers." }, { status: 400 });

  let secret: string;
  try { secret = serverEnv.githubAppWebhookSecret(); }
  catch { return Response.json({ error: "GitHub webhook is not configured." }, { status: 503 }); }
  const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
  }
  if (event !== "installation") return Response.json({ received: true, ignored: true });

  let payload: unknown;
  try { payload = JSON.parse(raw); } catch { return Response.json({ error: "Invalid JSON payload." }, { status: 400 }); }
  if (!payload || typeof payload !== "object") return Response.json({ error: "Invalid webhook payload." }, { status: 400 });
  const data = payload as { action?: unknown; installation?: { id?: unknown } };
  const action = data.action;
  const installationId = data.installation?.id;
  if (!Number.isSafeInteger(installationId) || Number(installationId) <= 0) {
    return Response.json({ error: "Missing installation ID." }, { status: 400 });
  }

  const admin = createAdminClient();
  if (action === "deleted") {
    const { error } = await admin.from("github_installations").delete().eq("installation_id", installationId as number);
    if (error) return Response.json({ error: "Installation cleanup failed." }, { status: 500 });
  } else if (action === "suspend" || action === "unsuspend") {
    const { error } = await admin.from("github_installations").update({
      suspended_at: action === "suspend" ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    }).eq("installation_id", installationId as number);
    if (error) return Response.json({ error: "Installation status update failed." }, { status: 500 });
  }
  return Response.json({ received: true, action }, { headers: { "Cache-Control": "no-store" } });
}
