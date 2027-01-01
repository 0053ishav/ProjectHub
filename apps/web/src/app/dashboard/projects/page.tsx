import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { ButtonLink } from "@/components/ui/button-link";
import { WorkspaceLayout } from "@/components/workspace-layout";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const user = await requireUser();
  const admin = createAdminClient();
  const [{ data: installations, error: installationError }, { data: repositories, error: repositoryError }] = await Promise.all([
    admin.from("github_installations").select("id, installation_id, suspended_at").eq("user_id", user.id),
    admin.from("selected_repositories").select("repository_id, full_name, is_private, default_branch, installation_id").eq("user_id", user.id).order("full_name", { ascending: true }),
  ]);
  const checks = await Promise.all((installations ?? []).map(async (item) => {
    try {
      const access = await verifyInstallationAccess(item.installation_id);
      return { id: item.id, valid: !item.suspended_at, repositoryIds: new Set(access.repositories.map((repo) => repo.id)) };
    } catch { return { id: item.id, valid: false, repositoryIds: new Set<number>() }; }
  }));
  const accessById = new Map(checks.map((item) => [item.id, item] as const));
  const visibleRepositories = (repositories ?? []).filter((repo) => (accessById.get(repo.installation_id)?.valid && accessById.get(repo.installation_id)?.repositoryIds.has(Number(repo.repository_id))));
  const { data: snapshots } = visibleRepositories.length ? await admin.from("project_snapshots").select("repository_id, project_name, sync_status, stale_after, last_sync_error").eq("user_id", user.id).in("repository_id", visibleRepositories.map((repo) => Number(repo.repository_id))) : { data: [] as { repository_id: number; project_name: string; sync_status: string; stale_after: string | null; last_sync_error: string | null }[] };
  const snapshotById = new Map((snapshots ?? []).map((item) => [Number(item.repository_id), item] as const));
  const firstInstallation = (installations ?? []).find((item) => accessById.get(item.id)?.valid);
  const projectSwitcherItems = visibleRepositories.map((repo) => ({ repositoryId: repo.repository_id, name: snapshotById.get(Number(repo.repository_id))?.project_name ?? repo.full_name, fullName: repo.full_name }));

  return (
    <WorkspaceLayout user={user} active="projects" projects={projectSwitcherItems} title="Projects" status="GitHub access verified">
      <div className="workspace-content">
        <div className="dashboard-intro"><div><div className="eyebrow">YOUR WORKSPACE</div><h1>Projects</h1><p>Repositories selected for your Project Hub workspace.</p></div><ButtonLink className="button button-primary" href={firstInstallation ? "/dashboard/repositories?installationId=" + firstInstallation.installation_id : "/api/github/install"}>{firstInstallation ? "＋ Add repository" : "Connect GitHub"} <span>↗</span></ButtonLink></div>
        {installationError || repositoryError ? <p className="notice error">Project data could not be loaded. Refresh the page and try again.</p> : null}
        <div className="dashboard-section-heading projects-page-heading"><div><div className="section-kicker">PROJECT DIRECTORY</div><h2>All projects</h2><p>{visibleRepositories.length} selected {visibleRepositories.length === 1 ? "repository" : "repositories"}</p></div><span className="section-counter">{snapshotById.size} PHMS READY</span></div>
        {visibleRepositories.length ? <div className="project-grid">{visibleRepositories.map((repo) => {
          const snapshot = snapshotById.get(Number(repo.repository_id));
          return <Link className="project-card project-card-link" href={"/dashboard/projects/" + repo.repository_id} key={repo.repository_id}>
            <div className="project-card-top"><span className="repo-symbol">◈</span><span className="repo-visibility">{repo.is_private ? "PRIVATE" : "PUBLIC"}</span></div>
            <h3>{snapshot?.project_name ?? repo.full_name}</h3><p className="muted project-repo-name">{repo.full_name}</p>
            <div className="project-card-bottom"><span className={snapshot ? "status-pill" : "status-pill status-warning"} title={snapshot?.last_sync_error ?? undefined}><i />{!snapshot ? "Manifest required" : snapshot.sync_status === "queued" ? "Sync queued" : snapshot.sync_status === "syncing" ? "Syncing" : snapshot.sync_status === "failed" ? "Sync failed" : snapshot.stale_after && new Date(snapshot.stale_after) < new Date() ? "Snapshot stale" : "PHMS ready"}</span><span className="project-branch">{repo.default_branch}</span></div>
          </Link>;
        })}<Link className="project-add-card" href={firstInstallation ? "/dashboard/repositories?installationId=" + firstInstallation.installation_id : "/api/github/install"}><span>＋</span><strong>Add a project</strong><small>Select another repository</small></Link></div> : <div className="dashboard-empty"><div className="empty-illustration">◈</div><h3>No projects in your workspace</h3><p>Connect GitHub and select repositories with a valid root <code>PROJECT_HUB.md</code> manifest.</p><ButtonLink className="button button-primary" href={firstInstallation ? "/dashboard/repositories?installationId=" + firstInstallation.installation_id : "/api/github/install"}>{firstInstallation ? "Choose repositories" : "Connect GitHub"} <span>↗</span></ButtonLink></div>}
        <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> PROJECT DIRECTORY</span><span>GitHub repositories remain the source of truth.</span></footer>
          </div>
    </WorkspaceLayout>
  );
}
