import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { signOut } from "@/app/actions";
import { ThemeToggle } from "@/components/theme-toggle";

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

  const installationRows = installations ?? [];
  const selectedRows = repositories ?? [];
  const accessChecks = await Promise.all(installationRows.map(async (installation) => {
    try {
      const verified = await verifyInstallationAccess(installation.installation_id);
      return { id: installation.id, valid: true, repositoryIds: new Set(verified.repositories.map((repository) => repository.id)) };
    } catch {
      return { id: installation.id, valid: false, repositoryIds: new Set<number>() };
    }
  }));
  const accessByInstallation = new Map(accessChecks.map((item) => [item.id, item] as const));
  const verifiedInstallations = installationRows.filter((installation) => accessByInstallation.get(installation.id)?.valid);
  const selectedRepositories = selectedRows.filter((repository) =>
    accessByInstallation.get(repository.installation_id)?.repositoryIds.has(Number(repository.repository_id)),
  );

  const { data: snapshots } = selectedRepositories.length
    ? await admin.from("project_snapshots")
      .select("repository_id, project_name, project_status, commit_sha, fetched_at, stale_after")
      .eq("user_id", user.id)
      .in("repository_id", selectedRepositories.map((repository) => Number(repository.repository_id)))
    : { data: [] as { repository_id: number; project_name: string; project_status: string | null; commit_sha: string; fetched_at: string; stale_after: string | null }[] };

  const snapshotByRepository = new Map((snapshots ?? []).map((snapshot) => [Number(snapshot.repository_id), snapshot] as const));
  const hasConnection = verifiedInstallations.length > 0;
  const verificationFailed = installationRows.length !== verifiedInstallations.length;
  const readyCount = selectedRepositories.filter((repository) => snapshotByRepository.has(Number(repository.repository_id))).length;

  return (
    <main className="workspace-shell">
      <aside className="workspace-sidebar">
        <Link href="/" className="brand sidebar-brand">project<span>hub</span><span className="brand-mark">◈</span></Link>
        <div className="workspace-switcher"><span className="workspace-avatar">W</span><span><strong>My workspace</strong><small>Personal</small></span><span className="switcher-chevron">⌄</span></div>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <Link className="sidebar-link active" href="/dashboard"><span className="nav-icon">▦</span>Overview</Link>
          <a className="sidebar-link" href="#projects"><span className="nav-icon">◇</span>Projects<span className="nav-count">{selectedRepositories.length}</span></a>
          <a className="sidebar-link" href="#connections"><span className="nav-icon">⌘</span>Connections<span className="nav-count">{verifiedInstallations.length}</span></a>
        </nav>
        <div className="sidebar-label sidebar-resources-label">RESOURCES</div>
        <nav className="sidebar-nav sidebar-resources-nav" aria-label="Project Hub resources">
          <a className="sidebar-link" href="https://github.com/0053ishav/phms" target="_blank" rel="noreferrer"><span className="nav-icon">◇</span>PHMS specification<span className="external-nav-mark">↗</span></a>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><span className="help-icon">?</span><span><strong>Built on PHMS</strong><small>Structured project docs</small></span></div>
          <div className="sidebar-user"><span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span><span className="sidebar-user-info"><strong>{user.user_metadata?.user_name ?? user.email ?? "Signed in"}</strong><small>Personal account</small></span><form action={signOut}><button className="signout-icon" aria-label="Sign out" title="Sign out">↗</button></form></div>
        </div>
      </aside>

      <section className="workspace-main">
        <header className="workspace-topbar">
          <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-separator">/</span><strong>Overview</strong></div>
          <div className="workspace-top-actions"><span className="live-indicator"><i /> GitHub sync active</span><ThemeToggle /></div>
        </header>

        <div className="workspace-content">
          <div className="dashboard-intro">
            <div><div className="eyebrow">WORKSPACE OVERVIEW</div><h1>Good to see you.</h1><p>Here’s what’s happening across your projects.</p></div>
            <a className="button button-primary" href="/api/github/install"><span aria-hidden="true">＋</span> Connect GitHub</a>
          </div>

          {params.installed ? <p className="notice success">GitHub App installation connected. Choose repositories to add to your workspace.</p> : null}
          {params.github_error ? <p className="notice error">GitHub App connection could not be completed ({params.github_error.replaceAll("_", " ")}).</p> : null}
          {installationError || repositoryError ? <p className="notice error">Workspace data could not be loaded. Refresh the page or try again.</p> : null}
          {verificationFailed ? <p className="notice error">Some GitHub installations or repository permissions could not be verified. Their cached project data is hidden until access is restored.</p> : null}

          <section className="overview-metrics" aria-label="Workspace summary">
            <article className="metric-card metric-primary"><div className="metric-top"><span>PHMS projects</span><span className="metric-icon">◈</span></div><strong>{readyCount}</strong><small><i /> Validated project snapshots</small></article>
            <article className="metric-card"><div className="metric-top"><span>Repositories</span><span className="metric-icon">⌘</span></div><strong>{selectedRepositories.length}</strong><small>Selected for this workspace</small></article>
            <article className="metric-card"><div className="metric-top"><span>Connections</span><span className="metric-icon">↗</span></div><strong>{verifiedInstallations.length}</strong><small>Verified GitHub accounts</small></article>
          </section>

          <section className="dashboard-section" id="projects">
            <div className="dashboard-section-heading"><div><div className="section-kicker">YOUR WORK</div><h2>Projects</h2><p>Validated project snapshots from your connected repositories.</p></div><span className="section-counter">{readyCount} READY</span></div>
            {selectedRepositories.length ? (
              <div className="project-grid">
                {selectedRepositories.map((repository) => {
                  const snapshot = snapshotByRepository.get(Number(repository.repository_id));
                  return (
                    <Link className="project-card project-card-link" href={`/dashboard/projects/${repository.repository_id}`} key={repository.repository_id}>
                      <div className="project-card-top"><span className="repo-symbol">◈</span><span className="repo-visibility">{repository.is_private ? "PRIVATE" : "PUBLIC"}</span></div>
                      <h3>{snapshot?.project_name ?? repository.full_name}</h3>
                      <p className="muted project-repo-name">{repository.full_name}</p>
                      <div className="project-card-bottom"><span className={snapshot ? "status-pill" : "status-pill status-warning"}><i />{snapshot ? "PHMS ready" : "Manifest required"}</span><span className="project-branch">{repository.default_branch}</span></div>
                    </Link>
                  );
                })}
                <a className="project-add-card" href={verifiedInstallations[0] ? `/dashboard/repositories?installationId=${verifiedInstallations[0].installation_id}` : "/api/github/install"}><span>＋</span><strong>Add a project</strong><small>Connect another repository</small></a>
              </div>
            ) : (
              <div className="dashboard-empty"><div className="empty-illustration">◈</div><h3>Your workspace starts here</h3><p>Connect GitHub and select repositories with a root <code>PROJECT_HUB.md</code> manifest to bring your projects into one view.</p><a className="button button-primary" href="/api/github/install">Connect GitHub App <span>↗</span></a></div>
            )}
          </section>

          <section className="dashboard-section connections-section" id="connections">
            <div className="dashboard-section-heading"><div><div className="section-kicker">ACCESS & PERMISSIONS</div><h2>GitHub connections</h2><p>Read-only installations that power your workspace.</p></div><a className="subtle-link" href="/api/github/install">Add connection ↗</a></div>
            {verifiedInstallations.length ? <div className="connection-list">{verifiedInstallations.map((installation) => (
              <div className="connection-row" key={installation.id}><div className="connection-avatar">{installation.account_login.slice(0, 1).toUpperCase()}</div><div className="connection-copy"><strong>{installation.account_login}</strong><small>{installation.account_type ?? "GitHub account"} · {installation.repository_selection} repositories</small></div><span className="connection-status"><i /> Connected</span><Link className="manage-link" href={`/dashboard/repositories?installationId=${installation.installation_id}`}>Manage repositories <span>→</span></Link></div>
            ))}</div> : <div className="connection-empty"><span>⌘</span><div><strong>No GitHub connections yet</strong><small>Connect an account to start discovering projects.</small></div><a href="/api/github/install">Connect ↗</a></div>}
          </section>
          <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> POWERED BY PHMS</span><span>Repositories remain the source of truth.</span></footer>
        </div>
      </section>
    </main>
  );
}
