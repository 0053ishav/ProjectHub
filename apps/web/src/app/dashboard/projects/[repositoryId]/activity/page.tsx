import { notFound } from "next/navigation";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { loadProjectWorkspace } from "@/lib/project-workspace";
import { RefreshSnapshotButton } from "@/components/refresh-snapshot-button";

type Props = { params: Promise<{ repositoryId: string }> };
export const dynamic = "force-dynamic";

export default async function ProjectActivityPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();
  const { repository, snapshot, projects, userLabel, user, record } = await loadProjectWorkspace(repositoryId);
  const documents = snapshot?.documents ?? [];
  const loadedCount = documents.filter((document) => document.status === "loaded" && document.parsed).length;
  const stale = Boolean(record?.stale_after && new Date(record.stale_after) < new Date());

  return (
    <ProjectWorkspaceLayout repository={repository} snapshot={snapshot} projects={projects} userLabel={userLabel} email={user.email} activeSection="activity">
      <section className="project-page-heading">
        <div className="eyebrow">REPOSITORY PROVENANCE</div>
        <h1>Activity & snapshot</h1>
        <p>Inspect the latest successfully stored repository snapshot and the exact source revision used to build this workspace.</p>
        <div className="docs-page-meta"><span>{documents.length} registered documents</span><span>{loadedCount} loaded</span><span>{snapshot ? "Commit " + snapshot.commitSha.slice(0, 7) : "No snapshot"}</span></div>
      </section>
      {!snapshot ? <div className="workspace-empty compact"><h2>No snapshot available</h2><p>Project Hub has not stored a valid snapshot for this repository and branch yet.</p></div> : (
        <>
          <section className="project-section project-activity-section">
            <div className="project-section-heading"><div><span className="section-kicker">LATEST SNAPSHOT</span><h2>Snapshot details</h2><p>All registered documents in this snapshot were read from one pinned commit.</p></div><div className="snapshot-heading-actions"><span className={stale ? "status-pill status-warning" : "status-pill"}>{stale ? "May be stale" : "Within refresh window"}</span><RefreshSnapshotButton repositoryId={repositoryId} /></div></div>
            <div className="snapshot-details">
              <div><span>LAST FETCHED</span><strong>{record?.fetched_at ? new Date(record.fetched_at).toLocaleString() : "Unknown"}</strong></div>
              <div><span>SNAPSHOT FRESHNESS</span><strong>{stale ? "May be stale" : "Within refresh window"}</strong></div>
              <div><span>BRANCH</span><strong>{snapshot.branch}</strong></div>
              <div><span>PHMS VERSION</span><strong>{snapshot.phmsVersion}</strong></div>
              <div><span>DOCUMENTS LOADED</span><strong>{loadedCount} of {documents.length}</strong></div>
              <div><span>WARNINGS</span><strong>{snapshot.warnings.length}</strong></div>
              <div className="snapshot-commit-detail"><span>PINNED COMMIT</span><code>{snapshot.commitSha}</code></div>
            </div>
            {snapshot.warnings.length ? <p className="notice">This snapshot contains {snapshot.warnings.length} warning(s). Review the source documents and manifest.</p> : <p className="snapshot-clean">No PHMS snapshot warnings were recorded.</p>}
            <a className="snapshot-source-link" href={"https://github.com/" + repository.full_name + "/commit/" + snapshot.commitSha} target="_blank" rel="noreferrer">View source commit on GitHub ↗</a>
          </section>
          <section className="project-section">
            <div className="project-section-heading"><div><span className="section-kicker">DOCUMENT INVENTORY</span><h2>Registered documents</h2><p>Availability of files declared in the root manifest.</p></div></div>
            <div className="activity-document-list">
              {documents.map((document) => <div className="activity-document-row" key={document.id}><span><strong>{document.title}</strong><small>{document.path}</small></span><span className={document.status === "loaded" ? "status-pill" : "status-pill status-warning"}>{document.status}</span></div>)}
            </div>
          </section>
        </>
      )}
    </ProjectWorkspaceLayout>
  );
}
