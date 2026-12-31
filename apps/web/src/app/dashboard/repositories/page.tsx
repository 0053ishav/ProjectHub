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
import { ArrowLeft, ArrowRight, FolderGit2 } from "lucide-react";
import { DestructiveAction } from "@/components/destructive-action";
import { RepositoryBulkRemove } from "@/components/repository-bulk-remove";

type Props = { searchParams: Promise<{ installationId?: string }> };

export const dynamic = "force-dynamic";

export default async function RepositoriesPage({ searchParams }: Props) {
  const user = await requireUser();
  const params = await searchParams;
  const admin = createAdminClient();

  if (!params.installationId) {
    const [{ data: selected }, { data: installations }, { data: snapshots }] = await Promise.all([
      admin.from("selected_repositories")
        .select("repository_id, owner, name, full_name, is_private, default_branch, installation_id")
        .eq("user_id", user.id)
        .order("full_name", { ascending: true }),
      admin.from("github_installations")
        .select("id, installation_id, account_login")
        .eq("user_id", user.id),
      admin.from("project_snapshots")
        .select("repository_id, project_name")
        .eq("user_id", user.id),
    ]);
    const installationById = new Map((installations ?? []).map((item) => [item.id, item]));
    const projectNames = new Map((snapshots ?? []).map((item) => [Number(item.repository_id), item.project_name]));
    const projectSwitcherItems = (selected ?? []).map((item) => ({
      repositoryId: item.repository_id,
      name: projectNames.get(Number(item.repository_id)) ?? item.name,
      fullName: item.full_name,
    }));
    return (
      <SidebarProvider>
        <main className="workspace-shell">
          <WorkspaceSidebar user={user} active="repositories" projects={projectSwitcherItems} />
          <section className="workspace-main">
            <header className="workspace-topbar">
              <SidebarTrigger />
              <ProjectSwitcher projects={projectSwitcherItems} />
              <div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><span className="breadcrumb-separator">/</span><strong>Repositories</strong></div>
              <div className="workspace-top-actions"><span className="live-indicator"><i /> GitHub access</span><ThemeToggle /></div>
            </header>
            <div className="workspace-content">
              <div className="dashboard-intro">
                <div><div className="eyebrow">SOURCE REPOSITORIES</div><h1>Repositories</h1><p>Manage which GitHub repositories are included in your workspace.</p></div>
                <Button asChild variant="secondary" size="sm"><Link href="/dashboard/connections">Manage connections <ArrowRight aria-hidden="true" className="size-3" /></Link></Button>
              </div>
              <section className="dashboard-section">
                <div className="dashboard-section-heading"><div><div className="section-kicker">SELECTED SOURCES</div><h2>{selected?.length ?? 0} repositories</h2><p>Each repository remains the source of truth for its project documents.</p></div></div>
                {selected?.length ? <div className="repository-overview-list">{selected.map((item) => {
                  const installation = installationById.get(item.installation_id);
                  return <article className="repository-overview-row" key={item.repository_id}>
                    <span className="repository-overview-icon"><FolderGit2 aria-hidden="true" /></span>
                    <span className="repository-overview-copy"><strong>{item.full_name}</strong><small>{installation?.account_login ?? "GitHub installation"} · {item.default_branch} · {item.is_private ? "Private" : "Public"}</small></span>
                    <div className="repository-overview-actions">
                      {projectNames.has(Number(item.repository_id)) ? <Link className="repository-overview-open" href={"/dashboard/projects/" + item.repository_id}>Open project <ArrowRight aria-hidden="true" className="size-3" /></Link> : null}
                      {installation ? <Link className="repository-overview-manage" href={"/dashboard/repositories?installationId=" + installation.installation_id}>Manage selection <ArrowRight aria-hidden="true" className="size-3" /></Link> : null}
                      <DestructiveAction
                        endpoint={"/api/github/repositories/" + item.repository_id}
                        label="Remove"
                        confirmTitle={"Remove " + item.full_name + " from Project Hub?"}
                        confirmMessage="This removes the repository from this workspace and deletes its cached project snapshot. The GitHub repository and its contents will not be changed."
                        successMessage="The repository was removed from this workspace."
                        variant="ghost"
                      />
                    </div>
                  </article>;
                })}</div> : <div className="dashboard-empty"><div className="empty-illustration">⌘</div><h3>No repositories selected</h3><p>Connect a GitHub installation and choose repositories to add them to your workspace.</p><Button asChild variant="default"><Link href="/dashboard/connections">View GitHub connections</Link></Button></div>}
                {selected?.length ? <RepositoryBulkRemove repositories={selected.map((item) => ({ repository_id: Number(item.repository_id), full_name: item.full_name }))} /> : null}
              </section>
              <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> REPOSITORIES</span><span>GitHub remains the source of truth.</span></footer>
            </div>
          </section>
        </main>
      </SidebarProvider>
    );
  }

  const installationId = Number(params.installationId);
  if (!Number.isSafeInteger(installationId) || installationId <= 0) notFound();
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
                  <ArrowLeft aria-hidden="true" className="size-3" /> Back to projects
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
