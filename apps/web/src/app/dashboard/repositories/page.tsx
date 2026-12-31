import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { ThemeToggle } from "@/components/theme-toggle";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { ProjectSwitcher } from "@/components/project-switcher";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { RepositoryPicker } from "@/components/repository-picker";
import { Button } from "@/components/ui/button";

type Props = { searchParams: Promise<{ installationId?: string }> };

export const dynamic = "force-dynamic";

export default async function RepositoriesPage({ searchParams }: Props) {
  const user = await requireUser();
  const params = await searchParams;
  const installationId = Number(params.installationId);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) notFound();

  const admin = createAdminClient();
  const [{ data: installation }, { data: selectedRepositories }, { data: snapshots }] = await Promise.all([
    admin.from("github_installations")
      .select("installation_id, account_login, account_type, repository_selection")
      .eq("user_id", user.id)
      .eq("installation_id", installationId)
      .maybeSingle(),
    admin.from("selected_repositories")
      .select("repository_id, full_name")
      .eq("user_id", user.id)
      .order("full_name", { ascending: true }),
    admin.from("project_snapshots")
      .select("repository_id, project_name")
      .eq("user_id", user.id),
  ]);

  if (!installation) notFound();

  const projectNames = new Map((snapshots ?? []).map((snapshot) => [
    Number(snapshot.repository_id),
    snapshot.project_name,
  ]));
  const projectSwitcherItems = (selectedRepositories ?? []).map((repository) => ({
    repositoryId: repository.repository_id,
    name: projectNames.get(Number(repository.repository_id)) ?? repository.full_name,
    fullName: repository.full_name,
  }));

  return (
    <SidebarProvider>
      <main className="workspace-shell">
        <WorkspaceSidebar user={user} active="repositories" projects={projectSwitcherItems} />
        <section className="workspace-main">
          <header className="workspace-topbar">
            <SidebarTrigger />
            <ProjectSwitcher projects={projectSwitcherItems} />
            <div className="breadcrumbs">
              <Link href="/dashboard">Workspace</Link>
              <span className="breadcrumb-separator">/</span>
              <Link href="/dashboard/projects">Projects</Link>
              <span className="breadcrumb-separator">/</span>
              <strong>Repositories</strong>
            </div>
            <div className="workspace-top-actions">
              <span className="live-indicator"><i /> GitHub connection</span>
              <ThemeToggle />
            </div>
          </header>

          <div className="workspace-content">
            <div className="dashboard-intro">
              <div>
                <div className="eyebrow">GITHUB CONNECTION</div>
                <h1>Repositories</h1>
                <p>
                  Choose which repositories from <strong>{installation.account_login}</strong> are part
                  of your Project Hub workspace.
                </p>
              </div>
              <Button asChild variant="secondary" size="sm">
                <Link href="/dashboard/projects" aria-label="Back to projects">
                  <span aria-hidden="true">←</span> Back to projects
                </Link>
              </Button>
            </div>

            <section className="dashboard-section">
              <div className="dashboard-section-heading">
                <div>
                  <div className="section-kicker">REPOSITORY ACCESS</div>
                  <h2>{installation.account_login}</h2>
                  <p>
                    {installation.account_type ?? "GitHub account"} · {installation.repository_selection} access
                  </p>
                </div>
              </div>
              <RepositoryPicker installationId={installation.installation_id} />
            </section>

            <footer className="workspace-footer">
              <span>PROJECT HUB <b>·</b> REPOSITORY SELECTION</span>
              <span>Only repositories you select are added to this workspace.</span>
            </footer>
          </div>
        </section>
      </main>
    </SidebarProvider>
  );
}
