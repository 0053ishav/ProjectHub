import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await requireUser();
  const admin = createAdminClient();
  const [installations, repositories, snapshots] = await Promise.all([
    admin.from("github_installations").select("installation_id, account_login, account_type, repository_selection, suspended_at, created_at").eq("user_id", user.id),
    admin.from("selected_repositories").select("repository_id, owner, name, full_name, is_private, default_branch, created_at").eq("user_id", user.id),
    admin.from("project_snapshots").select("repository_id, branch, commit_sha, phms_version, project_id, project_name, project_description, project_status, snapshot, content_hash, fetched_at, stale_after").eq("user_id", user.id),
  ]);
  if (installations.error || repositories.error || snapshots.error) {
    return Response.json({ error: "Your data export could not be prepared. Please retry." }, { status: 500, headers: { "Cache-Control": "private, no-store" } });
  }

  const payload = {
    exportedAt: new Date().toISOString(),
    account: {
      id: user.id,
      email: user.email ?? null,
      emailConfirmedAt: user.email_confirmed_at ?? null,
      createdAt: user.created_at,
      lastSignInAt: user.last_sign_in_at ?? null,
      displayName: user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.user_metadata?.user_name ?? null,
      providers: user.app_metadata?.providers ?? [],
    },
    githubInstallations: installations.data ?? [],
    selectedRepositories: repositories.data ?? [],
    projectSnapshots: snapshots.data ?? [],
    note: "This export contains Project Hub account and cached workspace data. It does not contain GitHub credentials, Supabase secrets, or data stored only on GitHub.",
  };
  const date = new Date().toISOString().slice(0, 10);
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="project-hub-data-${date}.json"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
