import Link from "next/link";
import { notFound } from "next/navigation";
import { MarkdownContent } from "@/components/phms-views";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { loadChangelogPreview } from "@/lib/project-changelog";
import { loadProjectWorkspace } from "@/lib/project-workspace";
import {
  Activity, AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, GitBranch,
  CircleDashed, Clock3, FileCheck2, FileText, Flag, Layers3, Route, Target,
} from "lucide-react";

type Props = { params: Promise<{ repositoryId: string }> };
export const dynamic = "force-dynamic";

type Phase = {
  id: string;
  title: string;
  status: "planned" | "in_progress" | "completed" | "cancelled";
  target_date?: string;
  start_date?: string;
  outcomes?: string[];
};
type Criterion = { id: string; description: string; status: "pending" | "met" | "not_met" };
type Milestone = {
  id: string;
  title: string;
  status: "planned" | "in_progress" | "completed" | "blocked";
  target_date?: string;
  description?: string;
  goal?: string;
  exit_criteria?: Criterion[];
};
type DashboardDocument = {
  id: string;
  title: string;
  type: string;
  path: string;
  status: "loaded" | "unavailable";
  parsed: {
    structuredBlocks: { type: string; data: Record<string, unknown> }[];
    frontmatter?: { updated_at?: string; status?: string } | null;
  } | null;
};

const percent = (value: number, total: number) => total ? Math.round((value / total) * 100) : 0;
const dateLabel = (value?: string) => {
  if (!value) return "No target date";
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};
const statusLabel = (value: string) => value.replaceAll("_", " ");

export default async function ProjectPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const data = await loadProjectWorkspace(repositoryId);
  const { repository, snapshot, projects, userLabel, user, record } = data;
  const documents = (snapshot?.documents ?? []) as DashboardDocument[];
  const loadedDocuments = documents.filter((document) => document.status === "loaded" && document.parsed);
  const unavailableCount = documents.length - loadedDocuments.length;
  const roadmapPhases: Phase[] = loadedDocuments.flatMap((document) =>
    document.parsed!.structuredBlocks.filter((block) => block.type === "roadmap")
      .flatMap((block) => (Array.isArray(block.data.phases) ? block.data.phases as Phase[] : []))
  );
  const milestones: Milestone[] = loadedDocuments.flatMap((document) =>
    document.parsed!.structuredBlocks.filter((block) => block.type === "milestones")
      .flatMap((block) => (Array.isArray(block.data.milestones) ? block.data.milestones as Milestone[] : []))
  );
  const completedPhases = roadmapPhases.filter((phase) => phase.status === "completed").length;
  const activePhases = roadmapPhases.filter((phase) => phase.status === "in_progress").length;
  const completedMilestones = milestones.filter((milestone) => milestone.status === "completed").length;
  const blockedMilestones = milestones.filter((milestone) => milestone.status === "blocked").length;
  const roadmapBreakdown = [
    { key: "completed", label: "Completed", count: completedPhases },
    { key: "in_progress", label: "In progress", count: activePhases },
    { key: "planned", label: "Planned", count: roadmapPhases.filter((phase) => phase.status === "planned").length },
    { key: "cancelled", label: "Cancelled", count: roadmapPhases.filter((phase) => phase.status === "cancelled").length },
  ];
  const milestoneBreakdown = [
    { key: "completed", label: "Completed", count: completedMilestones },
    { key: "in_progress", label: "In progress", count: milestones.filter((milestone) => milestone.status === "in_progress").length },
    { key: "planned", label: "Planned", count: milestones.filter((milestone) => milestone.status === "planned").length },
    { key: "blocked", label: "Blocked", count: blockedMilestones },
  ];
  const criteria = milestones.flatMap((milestone) => milestone.exit_criteria ?? []);
  const metCriteria = criteria.filter((criterion) => criterion.status === "met").length;
  const timelineMilestones = milestones
    .filter((milestone) => milestone.target_date)
    .sort((a, b) => (a.target_date ?? "").localeCompare(b.target_date ?? ""))
    .slice(0, 6);
  const warnings = snapshot?.warnings ?? [];
  const base = `/dashboard/projects/${repositoryId}`;
  const snapshotIsStale = Boolean(record?.stale_after && new Date(record.stale_after) < new Date());
  const syncStatus = record?.sync_status === "current" && snapshotIsStale ? "stale" : record?.sync_status ?? (snapshotIsStale ? "stale" : "current");
  const hasHealthWarnings = warnings.length > 0 || unavailableCount > 0 || blockedMilestones > 0 || snapshotIsStale || syncStatus === "failed";
  const changelog = snapshot ? await loadChangelogPreview(repository, snapshot) : null;

  return (
    <ProjectWorkspaceLayout repository={repository} snapshot={snapshot} projects={projects} userLabel={userLabel} email={user.email} activeSection="overview">
      {!snapshot ? (
        <div className="workspace-empty"><span className="eyebrow">PHMS PROJECT</span><h1>No valid snapshot</h1><p>This repository is selected, but Project Hub could not validate its root <code>PROJECT_HUB.md</code> manifest. Check the repository and save the selection again after fixing it.</p><Link className="button button-secondary" href="/dashboard">Back to workspace</Link></div>
      ) : (
        <div className="project-dashboard">
          <section className="project-dashboard-heading">
            <div>
              <div className="eyebrow">PROJECT OVERVIEW</div>
              <div className="project-title-row">
                <div><h1>{snapshot.project.name}</h1><p>{snapshot.project.description || "No project description provided in the PHMS manifest."}</p></div>
                <span className="project-state">{statusLabel(snapshot.project.status ?? "not configured")}</span>
              </div>
            </div>
            <Link href={base + "/activity"} className="project-dashboard-updated"><Activity aria-hidden="true" /><span><small>SNAPSHOT UPDATED</small><strong>{record?.fetched_at ? new Date(record.fetched_at).toLocaleString() : "Unknown"}</strong></span><ArrowRight aria-hidden="true" /></Link>
          </section>

          {syncStatus !== "current" ? (
            <div className={"project-sync-notice " + syncStatus} role="status">
              <strong>{syncStatus === "queued" ? "Synchronization queued" : syncStatus === "syncing" ? "Synchronizing repository" : syncStatus === "failed" ? "Synchronization needs attention" : "Snapshot is stale"}</strong>
              <span>{syncStatus === "failed" ? record?.last_sync_error ?? "The latest synchronization failed. The previous snapshot remains available." : syncStatus === "stale" ? "The scheduled reconciliation will check GitHub for newer project content." : "Project Hub is refreshing this repository from its configured GitHub branch."}</span>
            </div>
          ) : null}
          <section className="project-kpi-grid" aria-label="Project summary">
            <article className="project-kpi-card project-kpi-primary">
              <div className="project-kpi-top"><span>Roadmap progress</span><Route aria-hidden="true" /></div>
              <strong>{percent(completedPhases, roadmapPhases.length)}%</strong>
              <div className="project-kpi-foot">{completedPhases} of {roadmapPhases.length} phases completed</div>
              <div className="project-progress-track"><span style={{ width: percent(completedPhases, roadmapPhases.length) + "%" }} /></div>
            </article>
            <article className="project-kpi-card">
              <div className="project-kpi-top"><span>Milestones delivered</span><Flag aria-hidden="true" /></div>
              <strong>{completedMilestones}<small> / {milestones.length}</small></strong>
              <div className="project-kpi-foot">{blockedMilestones ? blockedMilestones + " blocked" : "No blocked milestones recorded"}</div>
              <div className="project-progress-track"><span style={{ width: percent(completedMilestones, milestones.length) + "%" }} /></div>
            </article>
            <article className="project-kpi-card">
              <div className="project-kpi-top"><span>Exit criteria met</span><CheckCircle2 aria-hidden="true" /></div>
              <strong>{metCriteria}<small> / {criteria.length}</small></strong>
              <div className="project-kpi-foot">{percent(metCriteria, criteria.length)}% of defined criteria met</div>
              <div className="project-progress-track"><span style={{ width: percent(metCriteria, criteria.length) + "%" }} /></div>
            </article>
            <article className="project-kpi-card">
              <div className="project-kpi-top"><span>Documentation</span><FileCheck2 aria-hidden="true" /></div>
              <strong>{loadedDocuments.length}<small> / {documents.length}</small></strong>
              <div className="project-kpi-foot">{unavailableCount ? unavailableCount + " unavailable" : "All registered files loaded"}</div>
              <div className="project-progress-track"><span style={{ width: percent(loadedDocuments.length, documents.length) + "%" }} /></div>
            </article>
          </section>

          <section className="project-dashboard-grid project-changelog-overview" aria-label="Project changelog">
            <article className="project-dashboard-panel">
              <div className="project-panel-heading">
                <div>
                  <span className="section-kicker">LATEST RELEASE</span>
                  <h2>{changelog?.latest ? changelog.latest.version : "Latest version"}</h2>
                  <p>{changelog?.latest?.date ? "Released " + dateLabel(changelog.latest.date) : "Most recent published version and changes."}</p>
                </div>
                <Link href={base + "/changelog"}>Full changelog <ArrowRight aria-hidden="true" /></Link>
              </div>
              {changelog?.latest ? (
                <div className="project-changelog-preview">
                  <MarkdownContent source={changelog.latest.body || "No release notes recorded for this version."} />
                </div>
              ) : (
                <div className="project-data-empty compact">
                  <FileText aria-hidden="true" />
                  <strong>{changelog?.unavailable ? "Changelog unavailable" : "No released version recorded"}</strong>
                  <span>{changelog?.unavailable ? "Project Hub could not read the changelog from the pinned repository snapshot." : "Add a project CHANGELOG.md with a versioned release section."}</span>
                </div>
              )}
            </article>
            <article className="project-dashboard-panel">
              <div className="project-panel-heading">
                <div>
                  <span className="section-kicker">IN DEVELOPMENT</span>
                  <h2>Unreleased changes</h2>
                  <p>Changes documented for the next release.</p>
                </div>
                <Link href={base + "/changelog"}>View all <ArrowRight aria-hidden="true" /></Link>
              </div>
              {changelog?.unreleased ? (
                <div className="project-changelog-preview">
                  <MarkdownContent source={changelog.unreleased} />
                </div>
              ) : (
                <div className="project-data-empty compact">
                  <Clock3 aria-hidden="true" />
                  <strong>{changelog?.unavailable ? "Changelog unavailable" : "Nothing unreleased"}</strong>
                  <span>{changelog?.unavailable ? "Check repository access and refresh the project snapshot." : "The [Unreleased] section is empty or has not been added yet."}</span>
                </div>
              )}
            </article>
          </section>

          <section className="project-dashboard-panel project-delivery-chart" aria-label="Delivery status charts">
            <div className="project-panel-heading">
              <div><span className="section-kicker">DELIVERY ANALYTICS</span><h2>Progress at a glance</h2><p>Status distribution from the structured roadmap and milestone data.</p></div>
            </div>
            <div className="project-chart-grid">
              {[
                { title: "Roadmap phases", items: roadmapBreakdown, total: roadmapPhases.length },
                { title: "Milestones", items: milestoneBreakdown, total: milestones.length },
              ].map((chart) => (
                <div className="project-status-chart" key={chart.title}>
                  <div className="project-chart-title"><strong>{chart.title}</strong><span>{chart.total} total</span></div>
                  {chart.total ? (
                    <>
                      <div className="project-chart-bar" role="img" aria-label={chart.title + ": " + chart.items.map((item) => item.label + " " + item.count).join(", ")}>
                        {chart.items.filter((item) => item.count > 0).map((item) => (
                          <span key={item.key} className={"project-chart-segment " + item.key} style={{ width: percent(item.count, chart.total) + "%" }} title={item.label + ": " + item.count} />
                        ))}
                      </div>
                      <div className="project-chart-legend">
                        {chart.items.map((item) => (
                          <span key={item.key}><i className={"project-chart-dot " + item.key} /><span>{item.label}</span><b>{item.count}</b></span>
                        ))}
                      </div>
                    </>
                  ) : <div className="project-chart-empty">No structured {chart.title.toLowerCase()} data available yet.</div>}
                </div>
              ))}
            </div>
          </section>

          <div className="project-dashboard-grid">
            <section className="project-dashboard-panel project-roadmap-panel">
              <div className="project-panel-heading">
                <div><span className="section-kicker">DELIVERY PLAN</span><h2>Roadmap</h2><p>Progress from structured PHMS roadmap data.</p></div>
                <Link href={base + "/roadmap"}>View roadmap <ArrowRight aria-hidden="true" /></Link>
              </div>
              {roadmapPhases.length ? (
                <>
                  <div className="project-roadmap-summary">
                    <span><i className="roadmap-dot completed" />{completedPhases} completed</span>
                    <span><i className="roadmap-dot active" />{activePhases} in progress</span>
                    <span><i className="roadmap-dot planned" />{roadmapPhases.filter((phase) => phase.status === "planned").length} planned</span>
                  </div>
                  <div className="project-phase-list">
                    {roadmapPhases.slice(0, 5).map((phase) => (
                      <div className="project-phase-row" key={phase.id}>
                        <span className={"project-phase-marker " + phase.status}>{phase.status === "completed" ? "✓" : phase.status === "in_progress" ? "•" : "○"}</span>
                        <span className="project-phase-copy"><strong>{phase.title}</strong><small>{phase.id}{phase.target_date ? " · Target " + dateLabel(phase.target_date) : ""}</small></span>
                        <span className={"project-inline-status " + phase.status}>{statusLabel(phase.status)}</span>
                      </div>
                    ))}
                  </div>
                  {roadmapPhases.length > 5 ? <Link className="project-panel-more" href={base + "/roadmap"}>See all {roadmapPhases.length} phases <ArrowRight aria-hidden="true" /></Link> : null}
                </>
              ) : <div className="project-data-empty"><Layers3 aria-hidden="true" /><strong>No structured roadmap yet</strong><span>Add a `yaml phms:roadmap` block to a registered PHMS document.</span></div>}
            </section>

            <section className="project-dashboard-panel project-milestones-panel">
              <div className="project-panel-heading">
                <div><span className="section-kicker">DELIVERY TRACKER</span><h2>Milestones</h2><p>Defined delivery checkpoints and status.</p></div>
                <Link href={base + "/milestones"}>View all <ArrowRight aria-hidden="true" /></Link>
              </div>
              {milestones.length ? (
                <div className="project-milestone-list">
                  {milestones.slice(0, 5).map((milestone) => (
                    <div className="project-milestone-row" key={milestone.id}>
                      <span className={"project-milestone-icon " + milestone.status}>{milestone.status === "completed" ? <CheckCircle2 aria-hidden="true" /> : milestone.status === "blocked" ? <AlertTriangle aria-hidden="true" /> : milestone.status === "in_progress" ? <Clock3 aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}</span>
                      <span className="project-milestone-copy"><strong>{milestone.title}</strong><small>{milestone.id} · {dateLabel(milestone.target_date)}</small></span>
                      <span className={"project-inline-status " + milestone.status}>{statusLabel(milestone.status)}</span>
                    </div>
                  ))}
                </div>
              ) : <div className="project-data-empty"><Flag aria-hidden="true" /><strong>No milestones defined</strong><span>Add a `yaml phms:milestones` block to a registered document.</span></div>}
            </section>

            <section className="project-dashboard-panel project-milestone-timeline">
              <div className="project-panel-heading">
                <div><span className="section-kicker">DELIVERY SCHEDULE</span><h2>Milestone timeline</h2><p>Target dates recorded in structured PHMS milestones.</p></div>
                <Link href={base + "/milestones"}>View all <ArrowRight aria-hidden="true" /></Link>
              </div>
              {timelineMilestones.length ? (
                <div className="project-timeline-list">
                  {timelineMilestones.map((milestone) => (
                    <div className="project-timeline-item" key={milestone.id}>
                      <span className={"project-timeline-marker " + milestone.status} />
                      <span className="project-timeline-date">{dateLabel(milestone.target_date)}</span>
                      <span className="project-timeline-copy"><strong>{milestone.title}</strong><small>{milestone.id}</small></span>
                      <span className={"project-inline-status " + milestone.status}>{statusLabel(milestone.status)}</span>
                    </div>
                  ))}
                </div>
              ) : <div className="project-data-empty compact"><CalendarDays aria-hidden="true" /><strong>No milestone dates recorded</strong><span>Add target dates to PHMS milestones to build a delivery timeline.</span></div>}
            </section>

            <section className="project-dashboard-panel">
              <div className="project-panel-heading">
                <div><span className="section-kicker">PROJECT HEALTH</span><h2>Project health</h2><p>Documentation coverage, validation and source freshness.</p><span className={"project-health-status " + (hasHealthWarnings ? "needs-attention" : "healthy")} role="status">{hasHealthWarnings ? "Needs attention" : "Healthy"}</span></div>
                <Link href={base + "/activity"}>Details <ArrowRight aria-hidden="true" /></Link>
              </div>
              <div className="project-health-list">
                <div><span className="project-health-icon"><FileText aria-hidden="true" /></span><span><strong>Registered documents</strong><small>{documents.length} declared in PROJECT_HUB.md</small></span><b>{loadedDocuments.length}/{documents.length}</b></div>
                <div><span className="project-health-icon"><AlertTriangle aria-hidden="true" /></span><span><strong>Snapshot warnings</strong><small>{warnings.length ? "Review document and validation warnings" : "No warnings in the saved snapshot"}</small></span><b>{warnings.length}</b></div>
                <div><span className="project-health-icon"><Target aria-hidden="true" /></span><span><strong>Source branch</strong><small>{snapshot.branch}</small></span><b className="project-health-sha">{snapshot.commitSha.slice(0, 7)}</b></div>
                <div><span className="project-health-icon"><Clock3 aria-hidden="true" /></span><span><strong>Snapshot freshness</strong><small>{snapshotIsStale ? "Past its configured freshness window" : "Within its configured freshness window"}</small></span><b className={snapshotIsStale ? "health-warning" : "health-good"}>{snapshotIsStale ? "Stale" : "Current"}</b></div>
              </div>
              <div className="project-health-footer"><span>PHMS {snapshot.phmsVersion}</span><span>{repository.is_private ? "Private repository" : "Public repository"}</span><Link href={base + "/docs"}>Browse docs <ArrowRight aria-hidden="true" /></Link></div>
            </section>
          </div>
          <section className="project-dashboard-panel project-snapshot-activity">
            <div className="project-panel-heading">
              <div><span className="section-kicker">LATEST ACTIVITY</span><h2>Snapshot activity</h2><p>What Project Hub knows about the latest successful repository read.</p></div>
              <Link href={base + "/activity"}>View details <ArrowRight aria-hidden="true" /></Link>
            </div>
            <div className="project-activity-feed">
              <div className="project-activity-item">
                <span className="project-activity-icon"><CheckCircle2 aria-hidden="true" /></span>
                <span><strong>Repository snapshot stored</strong><small>{record?.fetched_at ? new Date(record.fetched_at).toLocaleString() : "Fetch time unavailable"}</small></span>
                <b className="health-good">Saved</b>
              </div>
              <div className="project-activity-item">
                <span className="project-activity-icon"><GitBranch aria-hidden="true" /></span>
                <span><strong>Source revision pinned</strong><small>{snapshot.branch} · {snapshot.commitSha.slice(0, 12)}</small></span>
                <b>GitHub</b>
              </div>
              <div className="project-activity-item">
                <span className="project-activity-icon"><AlertTriangle aria-hidden="true" /></span>
                <span><strong>Snapshot validation</strong><small>{warnings.length ? "Review the recorded warnings in snapshot details" : "No snapshot warnings recorded"}</small></span>
                <b className={warnings.length ? "health-warning" : "health-good"}>{warnings.length ? warnings.length + " warnings" : "Clean"}</b>
              </div>
            </div>
            <p className="project-activity-disclaimer">This is snapshot provenance, not a Git commit history or a record of individual document edits.</p>
          </section>
          <div className="project-dashboard-footer-note">Dashboard metrics are calculated only from structured PHMS data in registered repository files. No task, owner or sprint data is inferred.</div>
        </div>
      )}
    </ProjectWorkspaceLayout>
  );
}
