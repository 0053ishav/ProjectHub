import { createHmac, timingSafeEqual } from "node:crypto";
import { NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type GitHubRepository = {
  id?: unknown;
  name?: unknown;
  full_name?: unknown;
  default_branch?: unknown;
  owner?: { login?: unknown };
};
type GitHubWebhookPayload = {
  action?: unknown;
  installation?: { id?: unknown };
  repository?: GitHubRepository;
  ref?: unknown;
  repositories_removed?: Array<{ id?: unknown }>;
};

function positiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}

export async function POST(request: NextRequest) {
  const rawBytes = Buffer.from(await request.arrayBuffer());
  if (rawBytes.byteLength > 1_048_576) {
    return Response.json({ error: "Payload too large." }, { status: 413 });
  }

  const raw = rawBytes.toString("utf8");
  const signature = request.headers.get("x-hub-signature-256") ?? "";
  const deliveryId = request.headers.get("x-github-delivery") ?? "";
  const event = request.headers.get("x-github-event") ?? "";
  if (!deliveryId || deliveryId.length > 128 || !event) {
    return Response.json({ error: "Missing or invalid GitHub webhook headers." }, { status: 400 });
  }

  let secret: string;
  try {
    secret = serverEnv.githubAppWebhookSecret();
  } catch {
    return Response.json({ error: "GitHub webhook is not configured." }, { status: 503 });
  }

  const expected = "sha256=" + createHmac("sha256", secret).update(rawBytes).digest("hex");
  const providedBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  if (providedBuffer.length !== expectedBuffer.length || !timingSafeEqual(providedBuffer, expectedBuffer)) {
    return Response.json({ error: "Invalid webhook signature." }, { status: 401 });
  }

  const supported = new Set(["installation", "installation_repositories", "push", "repository"]);
  if (!supported.has(event)) {
    return Response.json({ received: true, ignored: true }, {
      status: 202,
      headers: { "Cache-Control": "no-store" },
    });
  }

  let payload: GitHubWebhookPayload;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Invalid payload");
    payload = parsed as GitHubWebhookPayload;
  } catch {
    return Response.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  const action = typeof payload.action === "string" ? payload.action : "";
  const installationId = payload.installation?.id;
  const repositoryId = payload.repository?.id;
  if ((event === "installation" || event === "installation_repositories" || event === "push") && !positiveInteger(installationId)) {
    return Response.json({ error: "Missing installation ID." }, { status: 400 });
  }
  if ((event === "push" || event === "repository") && !positiveInteger(repositoryId)) {
    return Response.json({ error: "Missing repository ID." }, { status: 400 });
  }
  if (event === "push" && (typeof payload.ref !== "string" || payload.ref.length > 512)) {
    return Response.json({ error: "Missing or invalid branch ref." }, { status: 400 });
  }

  const removedRepositoryIds = Array.isArray(payload.repositories_removed)
    ? payload.repositories_removed.map((repository) => repository.id).filter(positiveInteger)
    : [];

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("process_github_webhook_delivery", {
    p_delivery_id: deliveryId,
    p_event: event,
    p_action: action,
    p_installation_id: positiveInteger(installationId) ? installationId : null,
    p_repository_id: positiveInteger(repositoryId) ? repositoryId : null,
    p_ref: typeof payload.ref === "string" ? payload.ref : null,
    p_repository_ids: removedRepositoryIds,
    p_owner: typeof payload.repository?.owner?.login === "string" ? payload.repository.owner.login : null,
    p_name: typeof payload.repository?.name === "string" ? payload.repository.name : null,
    p_full_name: typeof payload.repository?.full_name === "string" ? payload.repository.full_name : null,
    p_default_branch: typeof payload.repository?.default_branch === "string" ? payload.repository.default_branch : null,
  });

  if (error) {
    return Response.json({ error: "GitHub delivery could not be recorded for synchronization." }, {
      status: 503,
      headers: { "Cache-Control": "no-store" },
    });
  }

  return Response.json({
    received: true,
    duplicate: data === false,
    event,
    action,
  }, {
    status: 202,
    headers: { "Cache-Control": "no-store" },
  });
}
