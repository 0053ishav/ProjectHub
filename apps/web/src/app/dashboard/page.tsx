import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { ButtonLink } from "@/components/ui/button-link";
import { Card } from "@/components/ui/card";
import { WorkspacePortfolioTable } from "@/components/workspace-portfolio-table";
import { WorkspaceLayout } from "@/components/workspace-layout";
import { loadChangelogPreview } from "@/lib/project-changelog";

type Props = { searchParams: Promise<{ installed?: string; github_error?: string }> };
type WorkspaceMilestone = { id?: string; title?: string; status?: string; target_date?: string };
type WorkspacePhase = { id?: string; title?: string; status?: string };
type WorkspaceSnapshot = {
  project?: { name?: string; description?: string; status?: string };
  documents?: Array<{ id?: string; title?: string; status?: string; parsed?: { structuredBlocks?: Array<{ type?: string; data?: Record<string, unknown> }> } | null }>;
  warnings?: unknown[];
};
type ProjectRow = {
  repository_id: number | string;
  owner: string;
  name: string;
  full_name: string;
  is_private: boolean;
  default_branch: string;
  installation_id: string;
};
type SnapshotRow = {
  repository_id: number | string;
  project_name: string;
  project_status: string | null;
  commit_sha: string;
  fetched_at: string;
  stale_after: string | null;
  snapshot: WorkspaceSnapshot | null;
};

export const dynamic = "force-dynamic";

const countStatuses = (items: Array<{ status?: string }>, status: string) => items.filter((item) => item.status === status).length;
const dateLabel = (value: string) => {
  const date = new Date(value);
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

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
  const selectedRows = (repositories ?? []) as ProjectRow[];
  const accessChecks = await Promise.all(installationRows.map(async (installation) => {
    try {
      const verified = await verifyInstallationAccess(installation.installation_id);
      return { id: installation.id, valid: !installation.suspended_at, repositoryIds: new Set(verified.repositories.map((repository) => repository.id)) };
    } catch {
      return { id: installation.id, valid: false, repositoryIds: new Set<number>() };
    }
  }));
  const accessByInstallation = new Map(accessChecks.map((item) => [item.id, item] as const));
  const verifiedInstallations = installationRows.filter((installation) => accessByInstallation.get(installation.id)?.valid);
  const selectedRepositories = selectedRows.filter((repository) =>
    accessByInstallation.get(repository.installation_id)?.valid && accessByInstallation.get(repository.installation_id)?.repositoryIds.has(Number(repository.repository_id)),
  );

  const { data: snapshotData } = selectedRepositories.length
    ? await admin.from("project_snapshots")
      .select("repository_id, project_name, project_status, commit_sha, fetched_at, stale_after, snapshot")
      .eq("user_id", user.id)
      .in("repository_id", selectedRepositories.map((repository) => Number(repository.repository_id)))
    : { data: [] as SnapshotRow[] };
  const snapshots = (snapshotData ?? []) as SnapshotRow[];
  const snapshotByRepository = new Map(snapshots.map((snapshot) => [Number(snapshot.repository_id), snapshot] as const));
  const hasConnection = verifiedInstallations.length > 0;
  const verificationFailed = installationRows.length !== verifiedInstallations.length;
  const readyCount = selectedRepositories.filter((repository) => snapshotByRepository.has(Number(repository.repository_id))).length;
  const projectSwitcherItems = selectedRepositories.map((repository) => ({ repositoryId: Number(repository.repository_id), name: snapshotByRepository.get(Number(repository.repository_id))?.project_name ?? repository.name, fullName: repository.full_name }));

  const projects = selectedRepositories.map((repository) => {
    const record = snapshotByRepository.get(Number(repository.repository_id));
    const snapshot = record?.snapshot ?? null;
    const documents = snapshot?.documents ?? [];
    const loadedDocuments = documents.filter((document) => document.status === "loaded" && document.parsed);
    const unavailableDocuments = documents.length - loadedDocuments.length;
    const blocks = loadedDocuments.flatMap((document) => document.parsed?.structuredBlocks ?? []);
    const phases: WorkspacePhase[] = blocks.flatMap((block) =>
      block.type === "roadmap" && Array.isArray(block.data?.phases)
        ? block.data.phases as WorkspacePhase[]
        : [],
    );
    const milestones: WorkspaceMilestone[] = blocks.flatMap((block) =>
      block.type === "milestones" && Array.isArray(block.data?.milestones)
        ? block.data.milestones as WorkspaceMilestone[]
        : [],
    );
    const blockedMilestones = countStatuses(milestones, "blocked");
    const stale = Boolean(record?.stale_after && new Date(record.stale_after).valueOf() < Date.now());
    const warnings = snapshot?.warnings?.length ?? 0;
    const reasons = [
      ...(stale ? ["Snapshot is stale"] : []),
      ...(warnings ? [warnings + " PHMS warning" + (warnings === 1 ? "" : "s")] : []),
      ...(unavailableDocuments ? [unavailableDocuments + " unavailable document" + (unavailableDocuments === 1 ? "" : "s")] : []),
      ...(blockedMilestones ? [blockedMilestones + " blocked milestone" + (blockedMilestones === 1 ? "" : "s")] : []),
      ...(!record ? ["No validated snapshot"] : []),
    ];
    return {
      repository,
      record,
      name: snapshot?.project?.name ?? record?.project_name ?? repository.name,
      status: snapshot?.project?.status ?? record?.project_status ?? "unknown",
      description: snapshot?.project?.description ?? "",
      documents: documents.length,
      phases,
      milestones,
      blockedMilestones,
      attention: reasons.length > 0,
      reasons,
    };
  });

  const attentionProjects = projects.filter((project) => project.attention);
  const allPhases = projects.flatMap((project) => project.phases);
  const allMilestones = projects.flatMap((project) => project.milestones);
  const phaseCounts = [
    { key: "completed", label: "Completed", count: countStatuses(allPhases, "completed") },
    { key: "in_progress", label: "In progress", count: countStatuses(allPhases, "in_progress") },
    { key: "planned", label: "Planned", count: countStatuses(allPhases, "planned") },
    { key: "cancelled", label: "Cancelled", count: countStatuses(allPhases, "cancelled") },
  ];
  const milestoneCounts = [
    { key: "completed", label: "Completed", count: countStatuses(allMilestones, "completed") },
    { key: "in_progress", label: "In progress", count: countStatuses(allMilestones, "in_progress") },
    { key: "planned", label: "Planned", count: countStatuses(allMilestones, "planned") },
    { key: "blocked", label: "Blocked", count: countStatuses(allMilestones, "blocked") },
  ];
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const datedMilestones = projects.flatMap((project) => project.milestones
    .filter((milestone) => milestone.target_date && milestone.status !== "completed")
    .map((milestone) => ({ ...milestone, projectName: project.name, href: "/dashboard/projects/" + project.repository.repository_id + "/milestones" })))
    .filter((milestone) => !Number.isNaN(new Date((milestone.target_date ?? "") + "T00:00:00").valueOf()))
    .sort((a, b) => (a.target_date ?? "").localeCompare(b.target_date ?? ""));
  const overdueMilestones = datedMilestones.filter((milestone) => new Date((milestone.target_date ?? "") + "T00:00:00") < today);
  const upcomingMilestones = datedMilestones.filter((milestone) => new Date((milestone.target_date ?? "") + "T00:00:00") >= today).slice(0, 6);
  const latestSnapshots = projects.filter((project) => project.record)
    .sort((a, b) => new Date(b.record?.fetched_at ?? 0).valueOf() - new Date(a.record?.fetched_at ?? 0).valueOf())
    .slice(0, 8);
  const registeredDocuments = projects.reduce((total, project) => total + project.documents, 0);
  const activeProjects = projects.filter((project) => project.status === "active" || project.status === "in_progress").length;
  const dataLoadFailed = Boolean(installationError || repositoryError);
  const dashboardReleases = (await Promise.all(projects.map(async (project) => {
    if (!project.record) return null;
    const installation = installationRows.find((item) => item.id === project.repository.installation_id);
    if (!installation) return null;
    const changelog = await loadChangelogPreview({
      repository_id: Number(project.repository.repository_id),
      full_name: project.repository.full_name,
      default_branch: project.repository.default_branch,
      installation_id: Number(installation.installation_id),
    }, { commitSha: project.record.commit_sha });
    return changelog.latest ? { project, release: changelog.latest } : null;
  }))).filter((item): item is NonNullable<typeof item> => item !== null)
    .sort((a, b) => (b.release.date ?? "").localeCompare(a.release.date ?? "")).slice(0, 5);


  return (
    <WorkspaceLayout user={user} active="overview" projects={projectSwitcherItems} title="Overview" status="GitHub access verified">
          <div className="workspace-content workspace-overview">
            <div className="dashboard-intro">
              <div><div className="eyebrow">WORKSPACE OVERVIEW</div><h1>Your project portfolio.</h1><p>A live view of project health, delivery progress, and what needs attention.</p></div>
              {hasConnection ? <ButtonLink href="/dashboard/connections" className="button button-primary">Manage GitHub connections</ButtonLink> : <ButtonLink href="/api/github/install" className="button button-primary"><span aria-hidden="true">＋</span> Connect GitHub</ButtonLink>}
            </div>

            {params.installed ? <p className="notice success">GitHub App installation connected. Choose repositories to add to your workspace.</p> : null}
            {params.github_error ? <p className="notice error">GitHub App connection could not be completed ({params.github_error.replaceAll("_", " ")}).</p> : null}
            {dataLoadFailed ? <p className="notice error">Workspace data could not be loaded completely. Refresh the page or try again.</p> : null}
            {verificationFailed ? <p className="notice error">Some GitHub installations or repository permissions could not be verified. Their cached project data is hidden until access is restored.</p> : null}

            <section className="overview-metrics workspace-metrics" aria-label="Workspace summary">
              <Card className="metric-card metric-primary"><div className="metric-top"><span>Selected projects</span><span className="metric-icon">◈</span></div><strong>{selectedRepositories.length}</strong><small>Repositories in this workspace</small></Card>
              <Card className="metric-card"><div className="metric-top"><span>Active projects</span><span className="metric-icon">↗</span></div><strong>{activeProjects}</strong><small>Explicitly marked active or in progress</small></Card>
              <Card className="metric-card"><div className="metric-top"><span>Registered documents</span><span className="metric-icon">▤</span></div><strong>{registeredDocuments}</strong><small>{readyCount} validated project snapshots</small></Card>
              <Card className="metric-card"><div className="metric-top"><span>Needs attention</span><span className="metric-icon">!</span></div><strong>{attentionProjects.length}</strong><small>{attentionProjects.length ? "Projects with reported issues" : "No reported project issues"}</small></Card>
            </section>

            <section className="workspace-overview-section workspace-attention-section">
              <div className="dashboard-section-heading"><div><div className="section-kicker">PRIORITY</div><h2>Attention required</h2><p>Issues detected from repository access and structured PHMS snapshots.</p></div><span className="section-counter">{attentionProjects.length} PROJECTS</span></div>
              {attentionProjects.length ? <div className="workspace-attention-list">{attentionProjects.map((project) => <Link href={"/dashboard/projects/" + project.repository.repository_id} className="workspace-attention-row" key={project.repository.repository_id}><span className="workspace-attention-mark">!</span><span className="workspace-attention-copy"><strong>{project.name}</strong><small>{project.reasons.join(" · ")}</small></span><span className="workspace-attention-action">Review <span aria-hidden="true">↗</span></span></Link>)}</div> : <div className="workspace-clear-state"><span>✓</span><div><strong>All selected projects look healthy</strong><small>No stale snapshots, PHMS warnings, unavailable documents, or blocked milestones were found.</small></div></div>}
            </section>

            <section className="workspace-overview-section workspace-release-preview">
              <div className="dashboard-section-heading"><div><div className="section-kicker">RELEASES</div><h2>Latest releases</h2><p>Most recent published versions across your connected projects.</p></div><Link className="workspace-section-link" href="/dashboard/releases">Release hub ↗</Link></div>
              {dashboardReleases.length ? <div className="workspace-overview-list">{dashboardReleases.map(({ project, release }) => <Link href={"/dashboard/projects/" + project.repository.repository_id + "/changelog"} key={project.repository.repository_id + ":" + release.version} className="workspace-overview-list-row"><span className="workspace-snapshot-icon">↗</span><span className="workspace-overview-list-copy"><strong>{project.name} <small>v{release.version}</small></strong><small>{project.repository.full_name}</small></span><span className="workspace-snapshot-date">{release.date ? dateLabel(release.date) : "Undated"}</span></Link>)}</div> : <div className="workspace-overview-empty">No published changelog releases found yet. Add a root CHANGELOG.md to your projects to track releases here.</div>}
            </section>

            <section className="workspace-overview-section">
              <div className="dashboard-section-heading"><div><div className="section-kicker">PORTFOLIO</div><h2>All projects</h2><p>Project status and snapshot health across connected repositories.</p></div><Link className="workspace-section-link" href="/dashboard/projects">View all projects ↗</Link></div>
              {projects.length ? <WorkspacePortfolioTable projects={projects.map((project) => ({ id: String(project.repository.repository_id), name: project.name, fullName: project.repository.full_name, status: project.status, documents: project.documents, fetchedAt: project.record?.fetched_at ?? null, attention: project.attention }))} /> : <div className="dashboard-empty"><div className="empty-illustration">◈</div><h3>{hasConnection ? "No projects selected yet" : "No projects in your workspace"}</h3><p>{hasConnection ? "Choose repositories from your connected GitHub installation to add projects to this workspace." : <>Connect GitHub and select repositories with a valid root <code>PROJECT_HUB.md</code> manifest.</>}</p>{hasConnection ? <ButtonLink className="button button-primary" href="/dashboard/repositories">Manage repositories <span>↗</span></ButtonLink> : <ButtonLink className="button button-primary" href="/api/github/install">Connect GitHub <span>↗</span></ButtonLink>}</div>}
            </section>

            <section className="workspace-overview-section">
              <div className="dashboard-section-heading"><div><div className="section-kicker">DELIVERY</div><h2>Cross-project progress</h2><p>Aggregated status counts from structured PHMS roadmap and milestone blocks. These are counts, not an overall completion score.</p></div></div>
              <div className="workspace-delivery-grid">
                {[{ title: "Roadmap phases", items: phaseCounts, total: allPhases.length }, { title: "Milestones", items: milestoneCounts, total: allMilestones.length }].map((chart) => <div className="workspace-delivery-card" key={chart.title}><div className="workspace-delivery-heading"><strong>{chart.title}</strong><span>{chart.total} total</span></div>{chart.total ? <><div className="project-chart-bar" role="img" aria-label={chart.title + ": " + chart.items.map((item) => item.label + " " + item.count).join(", ")}>{chart.items.filter((item) => item.count > 0).map((item) => <span key={item.key} className={"project-chart-segment " + item.key} style={{ width: (item.count / chart.total * 100) + "%" }} title={item.label + ": " + item.count} />)}</div><div className="project-chart-legend">{chart.items.map((item) => <span key={item.key}><i className={"project-chart-dot " + item.key} /><span>{item.label}</span><b>{item.count}</b></span>)}</div></> : <div className="workspace-overview-empty">No structured {chart.title.toLowerCase()} data found in selected projects.</div>}</div>)}
              </div>
            </section>

            <div className="workspace-overview-bottom-grid workspace-overview-command-grid">
              <section className="workspace-overview-section workspace-overview-panel">
                <div className="dashboard-section-heading"><div><div className="section-kicker">DELIVERY SCHEDULE</div><h2>Milestone timeline</h2><p>Explicit PHMS target dates across your projects.</p></div><Link className="workspace-section-link" href="/dashboard/projects">All projects ↗</Link></div>
                {overdueMilestones.length ? <div className="workspace-timeline-group"><div className="workspace-timeline-label overdue">Overdue <span>{overdueMilestones.length}</span></div><div className="workspace-overview-list">{overdueMilestones.slice(0, 4).map((milestone) => <Link href={milestone.href} key={(milestone.id ?? milestone.title ?? "") + milestone.projectName} className="workspace-overview-list-row"><span className="workspace-overview-date overdue-date">{dateLabel(milestone.target_date ?? "")}</span><span className="workspace-overview-list-copy"><strong>{milestone.title ?? milestone.id ?? "Untitled milestone"}</strong><small>{milestone.projectName}</small></span><span className={"project-inline-status " + (milestone.status ?? "planned")}>{(milestone.status ?? "unknown").replaceAll("_", " ")}</span></Link>)}</div></div> : null}
                {upcomingMilestones.length ? <div className="workspace-timeline-group"><div className="workspace-timeline-label">Upcoming <span>{upcomingMilestones.length}</span></div><div className="workspace-overview-list">{upcomingMilestones.map((milestone) => <Link href={milestone.href} key={(milestone.id ?? milestone.title ?? "") + milestone.projectName} className="workspace-overview-list-row"><span className="workspace-overview-date">{dateLabel(milestone.target_date ?? "")}</span><span className="workspace-overview-list-copy"><strong>{milestone.title ?? milestone.id ?? "Untitled milestone"}</strong><small>{milestone.projectName}</small></span><span className={"project-inline-status " + (milestone.status ?? "planned")}>{(milestone.status ?? "unknown").replaceAll("_", " ")}</span></Link>)}</div></div> : null}
                {!overdueMilestones.length && !upcomingMilestones.length ? <div className="workspace-overview-empty">No outstanding milestones with valid target dates are recorded.</div> : null}
              </section>
              <section className="workspace-overview-section workspace-overview-panel">
                <div className="dashboard-section-heading"><div><div className="section-kicker">PROJECT ACTIVITY</div><h2>Recent snapshot activity</h2><p>Latest successful reads from connected repositories.</p></div></div>
                {latestSnapshots.length ? <div className="workspace-overview-list workspace-activity-list">{latestSnapshots.map((project) => <Link href={"/dashboard/projects/" + project.repository.repository_id + "/activity"} key={project.repository.repository_id} className="workspace-overview-list-row"><span className="workspace-snapshot-icon">↻</span><span className="workspace-overview-list-copy"><strong>{project.name}</strong><small>Snapshot refreshed · {project.repository.default_branch} · {project.record?.commit_sha.slice(0, 7)}</small></span><span className="workspace-snapshot-date">{project.record?.fetched_at ? new Date(project.record.fetched_at).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "Unknown"}</span></Link>)}</div> : <div className="workspace-overview-empty">No successful snapshot activity yet.</div>}
                <p className="workspace-overview-note">This feed reports Project Hub snapshot reads only. It does not imply Git commits or individual document edits.</p>
              </section>
            </div>

            <section className="workspace-overview-section workspace-quick-actions">
              <div className="dashboard-section-heading"><div><div className="section-kicker">SHORTCUTS</div><h2>Quick actions</h2><p>Jump straight into common workspace workflows.</p></div></div>
              <div className="workspace-quick-action-grid">
                <Link href="/dashboard/projects" className="workspace-quick-action"><span className="workspace-quick-action-icon">◈</span><span><strong>Browse projects</strong><small>Open your project portfolio</small></span><span className="workspace-quick-action-arrow">↗</span></Link>
                <Link href="/dashboard/repositories" className="workspace-quick-action"><span className="workspace-quick-action-icon">⌘</span><span><strong>Manage repositories</strong><small>Choose connected repositories</small></span><span className="workspace-quick-action-arrow">↗</span></Link>
                <Link href="/dashboard/connections" className="workspace-quick-action"><span className="workspace-quick-action-icon">⇄</span><span><strong>GitHub connections</strong><small>Review installation access</small></span><span className="workspace-quick-action-arrow">↗</span></Link>
                <Link href="/api/github/install" className="workspace-quick-action"><span className="workspace-quick-action-icon">＋</span><span><strong>Add another GitHub account</strong><small>Connect an additional GitHub installation</small></span><span className="workspace-quick-action-arrow">↗</span></Link>
              </div>
            </section>

            <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> POWERED BY PHMS</span><span>Repositories remain the source of truth.</span></footer>
          </div>
        </WorkspaceLayout>
  );
}
