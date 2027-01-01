import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/server-env";
import { synchronizeSelectedRepository } from "@/lib/project-synchronization";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

type SyncJob = {
  id: number;
  user_id: string;
  repository_id: number;
  installation_row_id: string;
  branch: string;
  attempts: number;
};

function authorized(request: Request, secret: string) {
  const supplied = request.headers.get("authorization") ?? "";
  const expected = "Bearer " + secret;
  const left = Buffer.from(supplied);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function GET(request: Request) {
  let secret: string;
  try {
    secret = serverEnv.cronSecret();
  } catch {
    return Response.json({ error: "Synchronization worker is not configured." }, { status: 503 });
  }
  if (!authorized(request, secret)) {
    return Response.json({ error: "Unauthorized." }, { status: 401 });
  }

  const admin = createAdminClient();
  const { error: reconcileError } = await admin.rpc("enqueue_stale_project_sync_jobs");
  if (reconcileError) {
    return Response.json({ error: "Synchronization reconciliation failed." }, { status: 503 });
  }

  const { data, error } = await admin.rpc("claim_project_sync_jobs", { p_limit: 5 });
  if (error) {
    return Response.json({ error: "Synchronization jobs could not be claimed." }, { status: 503 });
  }

  const jobs = (data ?? []) as SyncJob[];
  let succeeded = 0;
  let failed = 0;
  for (const job of jobs) {
    try {
      await synchronizeSelectedRepository(admin, job.user_id, Number(job.repository_id));
      const { error: finishError } = await admin.rpc("finish_project_sync_job", {
        p_job_id: job.id,
        p_success: true,
        p_error: null,
      });
      if (finishError) throw finishError;
      succeeded += 1;
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : "Repository synchronization failed.";
      await admin.rpc("finish_project_sync_job", {
        p_job_id: job.id,
        p_success: false,
        p_error: message.slice(0, 1000),
      });
      failed += 1;
    }
  }

  return Response.json({
    processed: jobs.length,
    succeeded,
    failed,
    reconciled: true,
    finishedAt: new Date().toISOString(),
  }, {
    headers: { "Cache-Control": "no-store" },
  });
}
