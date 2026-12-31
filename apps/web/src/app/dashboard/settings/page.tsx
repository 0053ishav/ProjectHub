import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectSwitcher } from "@/components/project-switcher";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Card } from "@/components/ui/card";
import { Cable, ExternalLink, FolderGit2, ShieldCheck, UserRound } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function WorkspaceSettingsPage() {
  const user = await requireUser();
  const admin = createAdminClient();
  const [{ count: connectionCount }, { count: repositoryCount }, { data: repositories }, { data: snapshots }] = await Promise.all([
    admin.from("github_installations").select("id", { count: "exact", head: true }).eq("user_id", user.id),
    admin.from("selected_repositories").select("repository_id", { count: "exact", head: true }).eq("user_id", user.id),
    admin.from("selected_repositories").select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true }),
    admin.from("project_snapshots").select("repository_id, project_name").eq("user_id", user.id),
  ]);
  const projectNames = new Map((snapshots ?? []).map((item) => [Number(item.repository_id), item.project_name]));
  const projectSwitcherItems = (repositories ?? []).map((item) => ({
    repositoryId: item.repository_id,
    name: projectNames.get(Number(item.repository_id)) ?? item.full_name,
    fullName: item.full_name,
  }));

  return (
    <SidebarProvider>
      <main className="workspace-shell">
        <WorkspaceSidebar user={user} active="settings" projects={projectSwitcherItems} />
        <section className="workspace-main">
          <header className="workspace-topbar">
            <SidebarTrigger />
            <ProjectSwitcher projects={projectSwitcherItems} />
            <div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span className="breadcrumb-separator">/</span><strong>Settings</strong></div>
            <div className="workspace-top-actions"><span className="live-indicator"><i /> Workspace settings</span><ThemeToggle /></div>
          </header>
          <div className="workspace-content">
            <div className="dashboard-intro">
              <div><div className="eyebrow">PREFERENCES</div><h1>Workspace settings</h1><p>Review your workspace identity, connected services, and access model.</p></div>
            </div>

            <section className="workspace-settings-grid" aria-label="Workspace settings">
              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><UserRound aria-hidden="true" /></span><div><h2>Workspace profile</h2><p>Identity and account currently associated with this workspace.</p></div></div>
                <dl className="workspace-settings-details">
                  <div><dt>Workspace</dt><dd>Project Hub</dd></div>
                  <div><dt>Workspace type</dt><dd>Personal</dd></div>
                  <div><dt>Signed-in account</dt><dd>{user.email ?? "GitHub account"}</dd></div>
                </dl>
                <p className="workspace-settings-note">Workspace profile editing and shared membership controls are not available yet.</p>
              </Card>

              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><Cable aria-hidden="true" /></span><div><h2>Integrations</h2><p>GitHub installations and selected source repositories.</p></div></div>
                <dl className="workspace-settings-details">
                  <div><dt>GitHub connections</dt><dd>{connectionCount ?? 0}</dd></div>
                  <div><dt>Selected repositories</dt><dd>{repositoryCount ?? 0}</dd></div>
                </dl>
                <div className="workspace-settings-links"><Link href="/dashboard/connections">Manage GitHub connections <ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></Link><Link href="/dashboard/repositories">Manage repositories <ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></Link></div>
              </Card>

              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><ShieldCheck aria-hidden="true" /></span><div><h2>Data and access</h2><p>How Project Hub handles connected project data.</p></div></div>
                <ul className="workspace-settings-points">
                  <li>GitHub repositories remain the source of truth.</li>
                  <li>Repository access is checked before private cached data is shown.</li>
                  <li>Project Hub requests read-only repository permissions.</li>
                </ul>
              </Card>

              <Card className="workspace-settings-card">
                <div className="workspace-settings-card-heading"><span><FolderGit2 aria-hidden="true" /></span><div><h2>Project preferences</h2><p>Project display and workspace defaults.</p></div></div>
                <p className="workspace-settings-note">Project-specific preferences are currently controlled by each repository's PHMS manifest and registered documents. Workspace-level overrides are not available.</p>
                <Link className="workspace-settings-inline-link" href="/dashboard/projects">Browse projects <ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></Link>
              </Card>
            </section>

            <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> WORKSPACE SETTINGS</span><span>Settings reflect the current personal-workspace model.</span></footer>
          </div>
        </section>
      </main>
    </SidebarProvider>
  );
}
