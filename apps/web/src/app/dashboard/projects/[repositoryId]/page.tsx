import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";

type Props = { params: Promise<{ repositoryId: string }> };

type SnapshotDocument = {
  id: string;
  type: string;
  title: string;
  path: string;
  section: string | null;
  status: "loaded" | "unavailable";
  parsed: { body: string; structuredBlocks: { type: string; data: Record<string, unknown> }[] } | null;
};

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: Props) {
  const user = await requireUser();
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();

  const admin = createAdminClient();
  const { data: repository } = await admin.from("selected_repositories")
    .select("repository_id, full_name, default_branch, is_private, installation_id")
    .eq("user_id", user.id)
    .eq("repository_id", repositoryId)
    .maybeSingle();

  if (!repository) notFound();

  const { data: installation } = await admin.from("github_installations")
    .select("installation_id, suspended_at")
    .eq("user_id", user.id)
    .eq("id", repository.installation_id)
    .maybeSingle();

  if (!installation || installation.suspended_at) notFound();

  try {
    const verified = await verifyInstallationAccess(installation.installation_id);
    if (!verified.repositories.some((item) => item.id === repositoryId)) notFound();
  } catch {
    notFound();
  }

  const { data: record } = await admin.from("project_snapshots")
    .select("snapshot, commit_sha, fetched_at, stale_after, project_name, project_description, project_status")
    .eq("user_id", user.id)
    .eq("repository_id", repositoryId)
    .eq("branch", repository.default_branch)
    .order("fetched_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const snapshot = record?.snapshot as {
    project: { name: string; description?: string; status?: string };
    branch: string;
    commitSha: string;
    phmsVersion: string;
    documents: SnapshotDocument[];
    warnings: unknown[];
  } | null;

  return (
    <main className="app-shell">
      <header className="topbar"><Link href="/dashboard" className="brand">project<span>hub</span></Link><Link className="text-button" href="/dashboard">← Workspace</Link></header>
      <div className="dashboard-content">
        <div className="page-heading"><div><Link href="/dashboard" className="back-link">← All projects</Link><div className="eyebrow">PHMS PROJECT</div><h1>{snapshot?.project.name ?? repository.full_name}</h1><p className="muted">{repository.full_name} · {repository.default_branch}</p></div><span className={snapshot ? "status-pill" : "status-pill status-warning"}>{snapshot ? "Snapshot loaded" : "No valid snapshot"}</span></div>
        {!snapshot ? (
          <div className="empty-state"><h3>This repository is selected, but not yet a PHMS project.</h3><p className="muted">Project Hub could not validate its root PROJECT_HUB.md manifest. Check the repository and save the selection again after fixing it.</p></div>
        ) : (
          <>
            <section className="panel project-summary"><div className="eyebrow">PROJECT OVERVIEW</div><p>{snapshot.project.description ?? "No project description provided."}</p><div className="snapshot-meta"><span>PHMS {snapshot.phmsVersion}</span><span>Branch: {snapshot.branch}</span><span>Commit: <code>{snapshot.commitSha.slice(0, 12)}</code></span><span>Fetched: {new Date(record!.fetched_at).toLocaleString()}</span></div></section>
            <section className="section-block"><div className="section-heading"><div><h2>Project documents</h2><p className="muted">Only files registered in PROJECT_HUB.md are shown.</p></div></div>
              <div className="document-list">
                {snapshot.documents.map((document) => (
                  <article className="document-card" key={document.id}>
                    <div className="document-heading"><div><span className="document-type">{document.type}</span><h3>{document.title}</h3><small>{document.path}{document.section ? ` · ${document.section}` : ""}</small></div><span className={document.status === "loaded" ? "status-pill" : "status-pill status-warning"}>{document.status}</span></div>
                    {document.parsed ? <pre className="markdown-source">{document.parsed.body.trim() || "This document contains only structured PHMS data."}</pre> : <p className="muted small">This optional document is currently unavailable.</p>}
                    {document.parsed?.structuredBlocks?.length ? <div className="structured-summary">{document.parsed.structuredBlocks.map((block, index) => <span key={index}>{block.type} data available</span>)}</div> : null}
                  </article>
                ))}
              </div>
            </section>
            {snapshot.warnings.length ? <p className="notice">{snapshot.warnings.length} optional document warning(s) were reported.</p> : null}
          </>
        )}
      </div>
    </main>
  );
}
