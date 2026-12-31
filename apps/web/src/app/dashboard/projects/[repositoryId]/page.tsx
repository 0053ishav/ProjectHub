import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProjectSidebarSearch } from "@/components/project-sidebar-search";
import { ProjectSwitcher } from "@/components/project-switcher";
import { signOut } from "@/app/actions";
import { MarkdownContent, MilestonesView, RoadmapView } from "@/components/phms-views";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Sidebar, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Activity, Cable, ChevronsUpDown, ExternalLink, FileText, Flag, FolderKanban, GitBranch, LayoutDashboard, LogOut, Route } from "lucide-react";

type StructuredBlock = { type: string; data: Record<string, unknown> };
type SnapshotDocument = {
  id: string;
  type: string;
  title: string;
  path: string;
  section: string | null;
  status: "loaded" | "unavailable";
  parsed: { body: string; structuredBlocks: StructuredBlock[] } | null;
};
type Snapshot = {
  project: { id?: string; name: string; description?: string; status?: string };
  branch: string;
  commitSha: string;
  phmsVersion: string;
  documents: SnapshotDocument[];
  warnings: unknown[];
};
type Props = { params: Promise<{ repositoryId: string }> };

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: Props) {
  const user = await requireUser();
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();

  const admin = createAdminClient();
  const { data: repository } = await admin.from("selected_repositories")
    .select("repository_id, full_name, default_branch, is_private, installation_id")
    .eq("user_id", user.id).eq("repository_id", repositoryId).maybeSingle();
  if (!repository) notFound();

  const { data: installation } = await admin.from("github_installations")
    .select("installation_id, suspended_at").eq("user_id", user.id)
    .eq("id", repository.installation_id).maybeSingle();
  if (!installation || installation.suspended_at) notFound();

  try {
    const verified = await verifyInstallationAccess(installation.installation_id);
    if (!verified.repositories.some((item) => item.id === repositoryId)) notFound();
  } catch {
    notFound();
  }

  const { data: record } = await admin.from("project_snapshots")
    .select("snapshot, commit_sha, fetched_at, stale_after")
    .eq("user_id", user.id).eq("repository_id", repositoryId)
    .eq("branch", repository.default_branch).order("fetched_at", { ascending: false })
    .limit(1).maybeSingle();
  const snapshot = record?.snapshot as Snapshot | null;
  const { data: selectedProjects } = await admin.from("selected_repositories").select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true });
  const projectSwitcherItems = (selectedProjects ?? []).map((item) => ({ repositoryId: item.repository_id, name: Number(item.repository_id) === repositoryId ? snapshot?.project.name ?? item.full_name : item.full_name, fullName: item.full_name }));
  const documents = snapshot?.documents ?? [];
  const userLabel = user.user_metadata?.user_name ?? user.email ?? "Signed in";
  const searchItems = [
    { label: "Overview", href: "#overview", group: "Project" },
    { label: "Roadmap", href: "#roadmap", group: "Project" },
    { label: "Milestones", href: "#milestones", group: "Project" },
    { label: "Activity & snapshot", href: "#activity", group: "Project resources" },
    ...documents.map((document) => ({ label: document.title, href: "#doc-" + document.id, group: document.section?.trim() || "Documentation" })),
  ];
  const loadedDocuments = documents.filter((document) => document.status === "loaded" && document.parsed);
  const roadmapBlocks = loadedDocuments.flatMap((document) => (document.parsed?.structuredBlocks ?? [])
    .filter((block) => block.type === "roadmap").map((block) => ({ document, data: block.data })));
  const milestoneBlocks = loadedDocuments.flatMap((document) => (document.parsed?.structuredBlocks ?? [])
    .filter((block) => block.type === "milestones").map((block) => ({ document, data: block.data })));

  return (
    <SidebarProvider><main className="project-workspace">
      <Sidebar className="project-sidebar" collapsible="none">
        <details className="project-workspace-switcher">
          <summary><span className="workspace-avatar">W</span><span><strong>My workspace</strong><small>Personal</small></span><ChevronsUpDown className="switcher-chevron size-4" aria-hidden="true" /></summary>
          <div className="project-workspace-menu"><Link href="/dashboard">Personal workspace <span>✓</span></Link></div>
        </details>
        <ProjectSidebarSearch items={searchItems}/>
        <div className="project-sidebar-scroll-area">
        <div className="project-nav-label">PROJECT</div>
        <nav className="project-nav" aria-label="Project navigation">
          <a href="#overview" className="project-nav-link active"><LayoutDashboard aria-hidden="true" />Overview</a>
          <a href="#roadmap" className="project-nav-link"><Route aria-hidden="true" />Roadmap <small>{roadmapBlocks.length}</small></a>
          <a href="#milestones" className="project-nav-link"><Flag aria-hidden="true" />Milestones <small>{milestoneBlocks.length}</small></a>
        </nav>
        <details className="project-document-dropdown" open>
          <summary className="project-nav-label documents-label">
            <span>DOCUMENTATION</span>
            <ChevronsUpDown className="size-3" aria-hidden="true" />
          </summary>
          <div className="project-document-dropdown-content">
            {Array.from(new Set(documents.map((document) => document.section?.trim() || "General"))).map((section) => (
              <div className="project-document-group" key={section}>
                <div className="project-document-group-label">{section}</div>
                <nav className="project-nav document-nav" aria-label={section + " documents"}>
                  {documents.filter((document) => (document.section?.trim() || "General") === section).map((document) => (
                    <a key={document.id} href={"#doc-" + document.id} className="project-nav-link">
                      {document.type === "architecture" ? <GitBranch className="doc-nav-icon" aria-hidden="true" /> : document.type === "roadmap" ? <Route className="doc-nav-icon" aria-hidden="true" /> : document.type === "milestones" ? <Flag className="doc-nav-icon" aria-hidden="true" /> : <FileText className="doc-nav-icon" aria-hidden="true" />}
                      <span className="doc-nav-title">{document.title}</span>
                      {document.status === "unavailable" ? <i className="doc-unavailable"/> : null}
                    </a>
                  ))}
                </nav>
              </div>
            ))}
          </div>
        </details>
        <div className="project-nav-label project-activity-label">PROJECT RESOURCES</div>
        <nav className="project-nav" aria-label="Project resources">
          <a href="#activity" className="project-nav-link"><Activity aria-hidden="true" />Activity & snapshot</a>
          <a href={"https://github.com/" + repository.full_name} target="_blank" rel="noreferrer" className="project-nav-link"><ExternalLink aria-hidden="true" />GitHub repository <small>↗</small></a>
        </nav>
        <div className="project-sidebar-workspace-links">
          <div className="project-sidebar-divider"/>
          <Link href="/dashboard/projects" className="project-nav-link"><FolderKanban aria-hidden="true" />All projects</Link>
          <Link href="/dashboard/connections" className="project-nav-link"><Cable aria-hidden="true" />Connections</Link>
        </div>
        </div>
        <div className="project-sidebar-footer project-sidebar-user">
          <span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span>
          <span className="project-sidebar-user-info"><strong>{userLabel}</strong><small>Personal account</small></span>
          <form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></Button></form>
        </div>
      </Sidebar>

      <section className="project-workspace-main">
        <header className="project-workspace-topbar"><SidebarTrigger /><ProjectSwitcher projects={projectSwitcherItems} activeRepositoryId={repository.repository_id} />
          <div className="breadcrumbs"><Link href="/dashboard">Workspace</Link></div>
          <div className="project-top-meta"><span>{repository.default_branch}</span><span className="visibility-tag">{repository.is_private ? "Private" : "Public"}</span><a href={"https://github.com/" + repository.full_name} target="_blank" rel="noreferrer"><ExternalLink className="size-3" /> Open repository</a><ThemeToggle /></div>
        </header>

        {!snapshot ? (
          <div className="project-workspace-content"><div className="workspace-empty"><span className="eyebrow">PHMS PROJECT</span><h1>No valid snapshot</h1><p>This repository is selected, but Project Hub could not validate its root <code>PROJECT_HUB.md</code> manifest. Check the repository and save the selection again after fixing it.</p><ButtonLink variant="secondary" className="button button-secondary" href="/dashboard">Back to workspace</ButtonLink></div></div>
        ) : (
          <div className="project-workspace-content">
            <section id="overview" className="project-hero">
              <div className="eyebrow">PROJECT OVERVIEW</div>
              <div className="project-title-row"><div><h1>{snapshot.project.name}</h1><p>{snapshot.project.description || "No project description provided."}</p></div><span className="project-state">{(snapshot.project.status ?? "unknown").replaceAll("_", " ")}</span></div>
              <div className="project-facts"><div><span>PHMS VERSION</span><strong>{snapshot.phmsVersion}</strong></div><div><span>DEFAULT BRANCH</span><strong>{snapshot.branch}</strong></div><div><span>REGISTERED DOCS</span><strong>{documents.length}</strong></div><div><span>LAST SNAPSHOT</span><strong>{record?.fetched_at ? new Date(record.fetched_at).toLocaleDateString() : "Unknown"}</strong></div></div>
              <div className="project-commit-line"><span>Snapshot commit</span><code>{snapshot.commitSha}</code><span className="commit-dot"/> <span>{record?.stale_after && new Date(record.stale_after) < new Date() ? "Snapshot may be stale" : "Pinned and consistent"}</span></div>
            </section>

            <section id="roadmap" className="project-section">
              <div className="project-section-heading"><div><span className="section-kicker">DIRECTION & DELIVERY</span><h2>Roadmap</h2><p>Phases declared in your registered PHMS documents.</p></div><span className="section-count">{roadmapBlocks.reduce((sum, item) => sum + ((item.data.phases as unknown[] | undefined)?.length ?? 0), 0)} PHASES</span></div>
              {roadmapBlocks.length ? roadmapBlocks.map(({ document, data }, index) => <div className="structured-document" key={document.id + index}><div className="structured-source">From {document.title} <span>· {document.path}</span></div><RoadmapView data={data as { phases: never[] }}/></div>) : <div className="workspace-empty compact"><h3>No roadmap block found</h3><p>Add a <code>yaml phms:roadmap</code> block to a registered PHMS document to see roadmap phases here.</p></div>}
            </section>

            <section id="milestones" className="project-section">
              <div className="project-section-heading"><div><span className="section-kicker">OUTCOMES & EXIT CRITERIA</span><h2>Milestones</h2><p>Milestone progress is displayed exactly as declared in PHMS.</p></div><span className="section-count">{milestoneBlocks.reduce((sum, item) => sum + ((item.data.milestones as unknown[] | undefined)?.length ?? 0), 0)} MILESTONES</span></div>
              {milestoneBlocks.length ? milestoneBlocks.map(({ document, data }, index) => <div className="structured-document" key={document.id + index}><div className="structured-source">From {document.title} <span>· {document.path}</span></div><MilestonesView data={data as { milestones: never[] }}/></div>) : <div className="workspace-empty compact"><h3>No milestones block found</h3><p>Add a <code>yaml phms:milestones</code> block to a registered PHMS document to see milestones here.</p></div>}
            </section>

            <section className="project-section documents-section">
              <div className="project-section-heading"><div><span className="section-kicker">SOURCE OF TRUTH</span><h2>Project documents</h2><p>Rendered from the files registered in the root manifest.</p></div><span className="section-count">{loadedDocuments.length} / {documents.length} LOADED</span></div>
              {documents.map((document) => <article id={"doc-" + document.id} className="workspace-document" key={document.id}>
                <div className="workspace-document-heading"><div><span className="document-type">{document.type}</span><h3>{document.title}</h3><p>{document.path}{document.section ? " · " + document.section : ""}</p></div><span className={document.status === "loaded" ? "status-pill" : "status-pill status-warning"}>{document.status}</span></div>
                {document.parsed ? <MarkdownContent source={document.parsed.body}/> : <div className="document-unavailable">This optional document is currently unavailable in the latest snapshot.</div>}
              </article>)}
            </section>
            <section id="activity" className="project-section project-activity-section">
              <div className="project-section-heading"><div><span className="section-kicker">REPOSITORY PROVENANCE</span><h2>Activity & snapshot</h2><p>Read-only information from the latest successfully stored repository snapshot.</p></div></div>
              <div className="snapshot-details">
                <div><span>LAST FETCHED</span><strong>{record?.fetched_at ? new Date(record.fetched_at).toLocaleString() : "Unknown"}</strong></div>
                <div><span>SNAPSHOT FRESHNESS</span><strong>{record?.stale_after && new Date(record.stale_after) < new Date() ? "May be stale" : "Within refresh window"}</strong></div>
                <div><span>COMMIT</span><code>{snapshot.commitSha}</code></div>
                <div><span>DOCUMENTS</span><strong>{loadedDocuments.length} loaded · {documents.length - loadedDocuments.length} unavailable</strong></div>
              </div>
              {snapshot.warnings.length ? <p className="notice">This snapshot contains {snapshot.warnings.length} warning(s). Review the source documents and manifest.</p> : <p className="snapshot-clean">No PHMS snapshot warnings were recorded.</p>}
              <a className="snapshot-source-link" href={"https://github.com/" + repository.full_name + "/commit/" + snapshot.commitSha} target="_blank" rel="noreferrer">View source commit on GitHub ↗</a>
            </section>
          </div>
        )}
      </section>
    </main>
    </SidebarProvider>
  );
}
