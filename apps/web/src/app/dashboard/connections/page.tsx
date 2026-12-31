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
import { DestructiveAction } from "@/components/destructive-action";
import { ConnectionHealthCheck } from "@/components/connection-health-check";
import { ArrowRight, ExternalLink, Plus } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function ConnectionsPage() {
  const user = await requireUser();
  const admin = createAdminClient();
  const { data: installations, error } = await admin.from("github_installations")
    .select("id, installation_id, account_login, account_type, repository_selection, suspended_at")
    .eq("user_id", user.id).order("created_at", { ascending: false });
  const results = await Promise.all((installations ?? []).map(async (item) => {
    try {
      const access = await verifyInstallationAccess(item.installation_id);
      return { installation: item, valid: !item.suspended_at, repositoryCount: access.repositories.length };
    } catch { return { installation: item, valid: false, repositoryCount: 0 }; }
  }));
  const connectedCount = results.filter((item) => item.valid).length;
  const { data: selectedProjects } = await admin.from("selected_repositories").select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true });
  const projectSwitcherItems = (selectedProjects ?? []).map((repo) => ({ repositoryId: repo.repository_id, name: repo.full_name, fullName: repo.full_name }));

  return <SidebarProvider><main className="workspace-shell">
    <WorkspaceSidebar user={user} active="connections" projects={projectSwitcherItems} />
    <section className="workspace-main">
      <header className="workspace-topbar"><SidebarTrigger /><ProjectSwitcher projects={projectSwitcherItems} /><div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span className="breadcrumb-separator">/</span><strong>Connections</strong></div><div className="workspace-top-actions"><span className="live-indicator"><i /> Live access checks</span><ThemeToggle /></div></header>
      <div className="workspace-content">
        <div className="dashboard-intro"><div><div className="eyebrow">ACCESS & PERMISSIONS</div><h1>Connections</h1><p>Manage the GitHub App installations that provide read-only project access.</p></div><ButtonLink className="button button-primary" href="/api/github/install"><Plus className="size-3.5" aria-hidden="true" /> Add connection <ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></ButtonLink></div>
        {error ? <p className="notice error">Connection records could not be loaded. Refresh the page and try again.</p> : null}
        <section className="connection-summary"><div><span>ACTIVE CONNECTIONS</span><strong>{connectedCount}</strong></div><div><span>INSTALLATIONS</span><strong>{results.length}</strong></div><div><span>ACCESS MODEL</span><strong>Read-only</strong></div></section>
        <div className="dashboard-section-heading projects-page-heading"><div><div className="section-kicker">GITHUB APP</div><h2>Installed accounts</h2><p>Access is checked against GitHub before cached private project data is displayed.</p></div></div>
        {results.length ? <div className="connection-list">{results.map(({ installation, valid, repositoryCount }) => <Card className="connection-row connection-row-detailed" key={installation.id}>
          <div className="connection-avatar">{installation.account_login.slice(0, 1).toUpperCase()}</div>
          <div className="connection-copy"><strong>{installation.account_login}</strong><small>{installation.account_type ?? "GitHub account"} · {installation.repository_selection} repository selection</small></div>
          <span className={valid ? "connection-status" : "connection-status connection-status-error"}><i />{valid ? "Access verified" : "Access unavailable"}</span>
          <div className="connection-repo-count"><strong>{repositoryCount}</strong><small>accessible repositories</small></div>
          <div className="connection-row-actions">
            <ConnectionHealthCheck installationId={installation.installation_id} />
            <Link className="manage-link" href={"/dashboard/repositories?installationId=" + installation.installation_id}>Manage repositories <ArrowRight className="size-3" aria-hidden="true" /></Link>
            <DestructiveAction
              endpoint={"/api/github/connections/" + installation.installation_id}
              label="Disconnect"
              confirmTitle={"Remove " + installation.account_login + " from Project Hub?"}
              confirmMessage="This removes this connection from your workspace and deletes its selected repository records and cached snapshots. It does not uninstall the GitHub App."
              confirmationText="DISCONNECT"
              successMessage="The GitHub connection and its Project Hub data were removed."
              variant="ghost"
            />
            <a className="manage-link" href={installation.account_type === "Organization" ? "https://github.com/organizations/" + encodeURIComponent(installation.account_login) + "/settings/installations" : "https://github.com/settings/installations"} target="_blank" rel="noreferrer">GitHub App settings <ExternalLink className="size-3" aria-hidden="true" /></a>
          </div>
        </Card>)}</div> : <div className="dashboard-empty"><div className="empty-illustration">⌘</div><h3>No GitHub connections yet</h3><p>Install the Project Hub GitHub App to discover repositories. Project Hub requests read-only access.</p><ButtonLink className="button button-primary" href="/api/github/install">Connect GitHub App <ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></ButtonLink></div>}
        <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> CONNECTIONS</span><span>No repository write permissions are requested.</span></footer>
      </div>
    </section>
  </main></SidebarProvider>;
}
