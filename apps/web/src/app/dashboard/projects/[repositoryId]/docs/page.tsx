import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProjectSidebarSearch } from "@/components/project-sidebar-search";
import { ProjectSwitcher } from "@/components/project-switcher";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { signOut } from "@/app/actions";
import { MarkdownContent } from "@/components/phms-views";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { ArrowLeft, BookOpen, Cable, ChevronRight, ExternalLink, FileText, FolderKanban, GitBranch, History, LogOut } from "lucide-react";
import { DocumentationAnchorLink } from "@/components/documentation-anchor-link";

type SnapshotDocument = {
  id: string;
  type: string;
  title: string;
  path: string;
  section: string | null;
  status: "loaded" | "unavailable";
  parsed: { body: string; structuredBlocks: { type: string; data: Record<string, unknown> }[] } | null;
};
type Snapshot = {
  project: { name: string };
  branch: string;
  commitSha: string;
  documents: SnapshotDocument[];
};
type Props = { params: Promise<{ repositoryId: string }> };

export const dynamic = "force-dynamic";

export default async function ProjectDocumentationPage({ params }: Props) {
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
    .select("snapshot, commit_sha, fetched_at")
    .eq("user_id", user.id).eq("repository_id", repositoryId)
    .eq("branch", repository.default_branch).order("fetched_at", { ascending: false })
    .limit(1).maybeSingle();
  const snapshot = record?.snapshot as Snapshot | null;
  if (!snapshot) notFound();

  const { data: selectedProjects } = await admin.from("selected_repositories")
    .select("repository_id, full_name").eq("user_id", user.id).order("full_name", { ascending: true });
  const projectSwitcherItems = (selectedProjects ?? []).map((item) => ({
    repositoryId: item.repository_id,
    name: Number(item.repository_id) === repositoryId ? snapshot.project.name : item.full_name,
    fullName: item.full_name,
  }));

  const documents = (snapshot.documents ?? []).filter((document) => document.type !== "changelog");
  const sections = Array.from(new Set(documents.map((document) => document.section?.trim() || "General")));
  const userLabel = user.user_metadata?.user_name ?? user.email ?? "Signed in";
  const searchItems = [
    ...projectSwitcherItems.map((project) => ({ label: project.name, href: "/dashboard/projects/" + project.repositoryId, group: "Projects", keywords: project.fullName })),
    { label: "Project overview", href: "/dashboard/projects/" + repositoryId, group: "Project" },
    { label: "Roadmap", href: "/dashboard/projects/" + repositoryId + "/roadmap", group: "Project" },
    { label: "Milestones", href: "/dashboard/projects/" + repositoryId + "/milestones", group: "Project" },
    { label: "Activity & snapshot", href: "/dashboard/projects/" + repositoryId + "/activity", group: "Project resources" },
    { label: "Changelog", href: "/dashboard/projects/" + repositoryId + "/changelog", group: "Project resources" },
    { label: "Connect GitHub", href: "/api/github/install", group: "Actions" },
    ...documents.map((document) => ({
    label: document.title,
    href: "#doc-" + document.id,
    group: document.section?.trim() || "Documentation",
  }))
  ];
  const loadedCount = documents.filter((document) => document.status === "loaded" && document.parsed).length;

  return (
    <SidebarProvider storageKey="project-hub-docs-sidebar">
      <main className="project-workspace">
        <Sidebar className="project-sidebar docs-sidebar" collapsible="offcanvas" label="Documentation navigation">
          <SidebarHeader>
            <WorkspaceSwitcher className="project-workspace-switcher" />
            <ProjectSidebarSearch items={searchItems} />
            <Link className="project-nav-link workspace-back-link docs-workspace-back-link" href={`/dashboard/projects/${repositoryId}`}><ArrowLeft aria-hidden="true" />Projects</Link>
          </SidebarHeader>
          <SidebarContent>
            
            <div className="project-nav-label docs-sidebar-heading"><BookOpen aria-hidden="true" /> DOCUMENTATION</div>
            {sections.length ? sections.map((section) => (
              <div className="project-document-group" key={section}>
                <div className="project-document-group-label">{section}</div>
                <nav className="project-nav document-nav" aria-label={section + " documents"}>
                  {documents.filter((document) => (document.section?.trim() || "General") === section).map((document) => (
                    <DocumentationAnchorLink key={document.id} documentId={document.id} className="project-nav-link">
                      {document.type === "architecture" ? <GitBranch className="doc-nav-icon" aria-hidden="true" /> : <FileText className="doc-nav-icon" aria-hidden="true" />}
                      <span className="doc-nav-title">{document.title}</span>
                      {document.status === "unavailable" ? <i className="doc-unavailable" /> : null}
                    </DocumentationAnchorLink>
                  ))}
                </nav>
              </div>
            )) : <p className="docs-sidebar-empty">No documents are registered in PROJECT_HUB.md.</p>}
            <div className="project-sidebar-divider" />
            <Link href={`/dashboard/projects/${repositoryId}/changelog`} className="project-nav-link"><History aria-hidden="true" />Changelog</Link>
            <Link href="/dashboard/projects" className="project-nav-link"><FolderKanban aria-hidden="true" />All projects</Link>
            <Link href="/dashboard/connections" className="project-nav-link"><Cable aria-hidden="true" />Connections</Link>
          </SidebarContent>
          <SidebarFooter>
            <div className="project-sidebar-footer project-sidebar-user">
              <span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span>
              <span className="project-sidebar-user-info"><strong>{userLabel}</strong><small>Personal account</small></span>
              <form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></Button></form>
            </div>
          </SidebarFooter>
        </Sidebar>

        <section className="project-workspace-main">
          <header className="project-workspace-topbar">
            <SidebarTrigger />
            <ProjectSwitcher projects={projectSwitcherItems} activeRepositoryId={repositoryId} />
            <div className="breadcrumbs"><Link href={`/dashboard/projects/${repositoryId}`}>{snapshot.project.name}</Link><ChevronRight aria-hidden="true" /><strong>Documentation</strong></div>
            <div className="project-top-meta"><span>{repository.default_branch}</span><span className="visibility-tag">{repository.is_private ? "Private" : "Public"}</span><a href={"https://github.com/" + repository.full_name} target="_blank" rel="noreferrer"><ExternalLink className="size-3" /> Open repository</a><ThemeToggle /></div>
          </header>

          <div className="project-workspace-content docs-workspace-content">
            <section className="docs-page-heading">
              <div className="eyebrow">PROJECT KNOWLEDGE</div>
              <h1>Documentation</h1>
              <p>Browse the documents registered in this project's <code>PROJECT_HUB.md</code> manifest.</p>
              <div className="docs-page-meta"><span>{documents.length} registered documents</span><span>{loadedCount} loaded in snapshot</span><span>Source: <code>{snapshot.commitSha.slice(0, 7)}</code></span></div>
            </section>
            {documents.length ? documents.map((document) => (
              <article id={"doc-" + document.id} className="workspace-document docs-page-document" key={document.id}>
                <div className="workspace-document-heading">
                  <div><span className="document-type">{document.type}</span><h2>{document.title}</h2><p>{document.path}{document.section ? " · " + document.section : ""}</p></div>
                  <span className={document.status === "loaded" ? "status-pill" : "status-pill status-warning"}>{document.status}</span>
                </div>
                {document.parsed ? <MarkdownContent source={document.parsed.body} /> : <div className="document-unavailable">This optional document is currently unavailable in the latest snapshot.</div>}
              </article>
            )) : <div className="workspace-empty"><h2>No documentation registered</h2><p>Add document entries to the root <code>PROJECT_HUB.md</code> manifest to make them appear here.</p></div>}
          </div>
        </section>
      </main>
    </SidebarProvider>
  );
}
