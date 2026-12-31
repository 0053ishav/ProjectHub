import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { signOut } from "@/app/actions";

type Props = { searchParams: Promise<{ installed?: string; github_error?: string }> };

export const dynamic = "force-dynamic";

export default async function DashboardPage({ searchParams }: Props) {
  const user = await requireUser();
  const params = await searchParams;
  const admin = createAdminClient();

  const [{ data: installations, error: installationError }, { data: repositories, error: repositoryError }] = await Promise.all([
    admin.from("github_installations")
      .select("id, installation_id, account_login, account_type, repository_selection, suspended_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false }),
    admin.from("selected_repositories")
      .select("repository_id, owner, name, full_name, is_private, default_branch, installation_id")
      .eq("user_id", user.id)
      .order("full_name", { ascending: true }),
  ]);

  const selectedRepositories = repositories ?? [];
  const { data: snapshots } = selectedRepositories.length
    ? await admin.from("project_snapshots")
      .select("repository_id, project_name, project_status, commit_sha, fetched_at, stale_after")
      .eq("user_id", user.id)
    : { data: [] as { repository_id: number; project_name: string; project_status: string | null; commit_sha: string; fetched_at: string; stale_after: string | null }[] };

  const snapshotByRepository = new Map((snapshots ?? []).map((snapshot) => [Number(snapshot.repository_id), snapshot]));
  const hasConnection = (installations ?? []).length > 0;

  return (
    <main className="app-shell">
      <header className="topbar">
        <Link href="/" className="brand">project<span>hub</span></Link>
        <div className="topbar-right">
          <span className="user-chip">{user.email ?? user.user_metadata?.user_name ?? "Signed in"}</span>
          <form action={signOut}><button className="text-button" type="submit">Sign out</button></form>
        </div>
      </header>
      <div className="dashboard-content">
        <div className="page-heading">
          <div><div className="eyebrow">YOUR WORKSPACE</div><h1>Projects at a glance.</h1><p className="muted">A single view of your PHMS-compatible repositories.</p></div>
          <a className="button button-primary" href="/api/github/install">Connect GitHub App <span aria-hidden="true">↗</span></a>
        </div>

        {params.installed ? <p className="notice success">GitHub App installation connected. Choose repositories to add to your workspace.</p> : null}
        {params.github_error ? <p className="notice error">GitHub App connection could not be completed ({params.github_error.replaceAll("_", " ")}).</p> : null}
        {installationError || repositoryError ? <p className="notice error">Workspace data could not be loaded. Refresh the page or try again.</p> : null}

        <div className="stats-grid">
          <div className="stat-card"><span>Connected accounts</span><strong>{installations?.length ?? 0}</strong></div>
          <div className="stat-card"><span>Selected repositories</span><strong>{selectedRepositories.length}</strong></div>
          <div className="stat-card"><span>Valid PHMS projects</span><strong>{snapshotByRepository.size}</strong></div>
        </div>

        <section className="section-block">
          <div className="section-heading"><div><h2>GitHub installations</h2><p className="muted">Connect a personal account or organization through the Project Hub App.</p></div></div>
          {hasConnection ? (
            <div className="installation-list">
              {installations!.map((installation) => (
                <div className="installation-card" key={installation.id}>
                  <div className="installation-avatar">{installation.account_login.slice(0, 1).toUpperCase()}</div>
                  <div className="installation-info"><strong>{installation.account_login}</strong><small>{installation.account_type ?? "GitHub account"} · {installation.repository_selection} repositories</small></div>
                  <span className={installation.suspended_at ? "status-pill status-danger" : "status-pill"}>{installation.suspended_at ? "Suspended" : "Connected"}</span>
                  <Link className="text-button" href={`/dashboard/repositories?installationId=${installation.installation_id}`}>Manage repositories →</Link>
                </div>
              ))}
            </div>
          ) : (
            <div className="empty-state"><div className="empty-icon">⌘</div><h3>Connect your GitHub account</h3><p className="muted">Install the read-only Project Hub App to discover repositories you want to track.</p><a className="button button-secondary" href="/api/github/install">Install GitHub App</a></div>
          )}
        </section>

        <section className="section-block">
          <div className="section-heading"><div><h2>Your projects</h2><p className="muted">Selected repositories with their latest validated PHMS snapshot.</p></div></div>
          {selectedRepositories.length ? (
            <div className="project-grid">
              {selectedRepositories.map((repository) => {
                const snapshot = snapshotByRepository.get(Number(repository.repository_id));
                return (
                  <Link className="project-card project-card-link" href={`/dashboard/projects/${repository.repository_id}`} key={repository.repository_id}>
                    <div className="project-card-top"><span className="repo-symbol">⌘</span><span className="repo-visibility">{repository.is_private ? "Private" : "Public"}</span></div>
                    <h3>{snapshot?.project_name ?? repository.full_name}</h3>
                    <p className="muted">{repository.full_name}</p>
                    <div className="project-card-bottom"><span className={snapshot ? "status-pill" : "status-pill status-warning"}>{snapshot ? "PHMS ready" : "Needs valid manifest"}</span><span className="muted small">{repository.default_branch}</span></div>
                  </Link>
                );
              })}
            </div>
          ) : (
            <div className="empty-state"><h3>No projects yet</h3><p className="muted">Connect GitHub, then select repositories that contain a valid root PROJECT_HUB.md manifest.</p>{hasConnection ? <Link className="button button-secondary" href={`/dashboard/repositories?installationId=${installations![0].installation_id}`}>Choose repositories</Link> : null}</div>
          )}
        </section>
      </div>
    </main>
  );
}
