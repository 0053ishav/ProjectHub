import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectSwitcher } from "@/components/project-switcher";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";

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
    (accessByInstallation.get(repository.installation_id)?.valid && accessByInstallation.get(repository.installation_id)?.repositoryIds.has(Number(repository.repository_id))),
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
  const projectSwitcherItems = selectedRepositories.map((repository) => ({ repositoryId: repository.repository_id, name: snapshotByRepository.get(Number(repository.repository_id))?.project_name ?? repository.name, fullName: repository.full_name }));

  return (
    <SidebarProvider>
    <main className="workspace-shell">
      <WorkspaceSidebar user={user} active="overview" projects={projectSwitcherItems} />

      <section className="workspace-main">
        <header className="workspace-topbar"><SidebarTrigger /><ProjectSwitcher projects={projectSwitcherItems} />
          <div className="breadcrumbs"><span>Workspace</span><span className="breadcrumb-separator">/</span><strong>Overview</strong></div>
          <div className="workspace-top-actions"><span className="live-indicator"><i /> GitHub sync active</span><ThemeToggle /></div>
        </header>

        <div className="workspace-content">
          <div className="dashboard-intro">
            <div><div className="eyebrow">WORKSPACE OVERVIEW</div><h1>Good to see you.</h1><p>Here’s what’s happening across your projects.</p></div>
            <ButtonLink href="/api/github/install" className="button button-primary"><span aria-hidden="true">＋</span> Connect GitHub</ButtonLink>
          </div>

          {params.installed ? <p className="notice success">GitHub App installation connected. Choose repositories to add to your workspace.</p> : null}
          {params.github_error ? <p className="notice error">GitHub App connection could not be completed ({params.github_error.replaceAll("_", " ")}).</p> : null}
          {installationError || repositoryError ? <p className="notice error">Workspace data could not be loaded. Refresh the page or try again.</p> : null}
          {verificationFailed ? <p className="notice error">Some GitHub installations or repository permissions could not be verified. Their cached project data is hidden until access is restored.</p> : null}

          <section className="overview-metrics" aria-label="Workspace summary">
            <Card className="metric-card metric-primary"><div className="metric-top"><span>PHMS projects</span><span className="metric-icon">◈</span></div><strong>{readyCount}</strong><small><i /> Validated project snapshots</small></Card>
            <Card className="metric-card"><div className="metric-top"><span>Repositories</span><span className="metric-icon">⌘</span></div><strong>{selectedRepositories.length}</strong><small>Selected for this workspace</small></Card>
            <Card className="metric-card"><div className="metric-top"><span>Connections</span><span className="metric-icon">↗</span></div><strong>{verifiedInstallations.length}</strong><small>Verified GitHub accounts</small></Card>
          </section>

          <section className="dashboard-section overview-destinations"><div className="dashboard-section-heading"><div><div className="section-kicker">WORKSPACE</div><h2>Pick up where you left off</h2><p>Jump into a focused view of your workspace.</p></div></div><div className="destination-grid"><Link className="destination-card" href="/dashboard/projects"><span className="destination-icon">◇</span><div><strong>Explore projects</strong><p>Browse selected repositories, PHMS status, and project workspaces.</p></div><span className="destination-arrow">↗</span></Link><Link className="destination-card" href="/dashboard/connections"><span className="destination-icon">⌘</span><div><strong>Manage connections</strong><p>Review GitHub App installations and repository access.</p></div><span className="destination-arrow">↗</span></Link></div></section>
          <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> POWERED BY PHMS</span><span>Repositories remain the source of truth.</span></footer>
        </div>
      </section>
    </main>
    </SidebarProvider>
  );
}
