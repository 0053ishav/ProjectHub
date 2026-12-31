import Link from "next/link";
import { notFound } from "next/navigation";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { loadProjectWorkspace } from "@/lib/project-workspace";
import { Activity, FileText, Flag, Route } from "lucide-react";

type Props = { params: Promise<{ repositoryId: string }> };
export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const data = await loadProjectWorkspace(repositoryId);
  const { repository, snapshot, projects, userLabel, user, record } = data;
  const documents = snapshot?.documents ?? [];
  const loadedCount = documents.filter((document) => document.status === "loaded" && document.parsed).length;
  const base = `/dashboard/projects/${repositoryId}`;

  return (
    <ProjectWorkspaceLayout repository={repository} snapshot={snapshot} projects={projects} userLabel={userLabel} email={user.email} activeSection="overview">
      {!snapshot ? (
        <div className="workspace-empty"><span className="eyebrow">PHMS PROJECT</span><h1>No valid snapshot</h1><p>This repository is selected, but Project Hub could not validate its root <code>PROJECT_HUB.md</code> manifest. Check the repository and save the selection again after fixing it.</p><Link className="button button-secondary" href="/dashboard">Back to workspace</Link></div>
      ) : (
        <>
          <section id="overview" className="project-hero">
            <div className="eyebrow">PROJECT OVERVIEW</div>
            <div className="project-title-row"><div><h1>{snapshot.project.name}</h1><p>{snapshot.project.description || "No project description provided."}</p></div><span className="project-state">{(snapshot.project.status ?? "unknown").replaceAll("_", " ")}</span></div>
            <div className="project-facts">
              <div><span>PHMS VERSION</span><strong>{snapshot.phmsVersion}</strong></div>
              <div><span>DEFAULT BRANCH</span><strong>{snapshot.branch}</strong></div>
              <div><span>REGISTERED DOCS</span><strong>{documents.length}</strong></div>
              <div><span>LAST SNAPSHOT</span><strong>{record?.fetched_at ? new Date(record.fetched_at).toLocaleDateString() : "Unknown"}</strong></div>
            </div>
            <div className="project-commit-line"><span>Snapshot commit</span><code>{snapshot.commitSha}</code><span className="commit-dot" /><span>{record?.stale_after && new Date(record.stale_after) < new Date() ? "Snapshot may be stale" : "Pinned and consistent"}</span></div>
          </section>
          <section className="project-overview-destinations">
            <div className="project-section-heading"><div><span className="section-kicker">EXPLORE THIS PROJECT</span><h2>Workspace</h2><p>Each area has its own focused page.</p></div></div>
            <div className="project-overview-grid">
              <Link href={base + "/roadmap"} className="project-overview-card"><Route aria-hidden="true" /><span><strong>Roadmap</strong><small>Explore planned phases and outcomes.</small></span><span className="overview-card-arrow">↗</span></Link>
              <Link href={base + "/milestones"} className="project-overview-card"><Flag aria-hidden="true" /><span><strong>Milestones</strong><small>Review delivery goals and exit criteria.</small></span><span className="overview-card-arrow">↗</span></Link>
              <Link href={base + "/docs"} className="project-overview-card"><FileText aria-hidden="true" /><span><strong>Documentation</strong><small>Read {documents.length} manifest-registered documents.</small></span><span className="overview-card-arrow">↗</span></Link>
              <Link href={base + "/activity"} className="project-overview-card"><Activity aria-hidden="true" /><span><strong>Activity & snapshot</strong><small>Inspect freshness, source commit and warnings.</small></span><span className="overview-card-arrow">↗</span></Link>
            </div>
          </section>
          <div className="project-overview-footnote">{loadedCount} of {documents.length} registered documents loaded in the latest snapshot.</div>
        </>
      )}
    </ProjectWorkspaceLayout>
  );
}
