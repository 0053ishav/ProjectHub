import type { ReactNode } from "react";
import Link from "next/link";
import { signOut } from "@/app/actions";
import { ProjectSidebarSearch } from "@/components/project-sidebar-search";
import { ProjectSwitcher, type ProjectSwitcherItem } from "@/components/project-switcher";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import type { ProjectSnapshot, SnapshotDocument } from "@/lib/project-workspace";
import { Activity, ArrowLeft, Cable, ChevronRight, ExternalLink, FileText, Flag, FolderKanban, History, LayoutDashboard, LogOut, NotebookPen, Route } from "lucide-react";

type Section = "overview" | "roadmap" | "milestones" | "activity" | "notes" | "changelog";
type Props = {
  repository: { repository_id: number; full_name: string; default_branch: string; is_private: boolean };
  snapshot: ProjectSnapshot | null;
  projects: ProjectSwitcherItem[];
  userLabel: string;
  email?: string;
  activeSection: Section;
  children: ReactNode;
};

const sectionLinks = [
  { id: "overview", label: "Overview", href: "", Icon: LayoutDashboard },
  { id: "notes", label: "Notes", href: "/notes", Icon: NotebookPen },
  { id: "roadmap", label: "Roadmap", href: "/roadmap", Icon: Route },
  { id: "milestones", label: "Milestones", href: "/milestones", Icon: Flag },
] as const;

export function ProjectWorkspaceLayout({ repository, snapshot, projects, userLabel, email, activeSection, children }: Props) {
  const id = repository.repository_id;
  const base = `/dashboard/projects/${id}`;
  const documents: SnapshotDocument[] = snapshot?.documents ?? [];
  const documentation = documents.filter((document) => document.type !== "changelog");
  const loaded = documents.filter((document) => document.status === "loaded" && document.parsed);
  const roadmapCount = loaded.reduce((sum, document) => sum + document.parsed!.structuredBlocks.filter((block) => block.type === "roadmap").length, 0);
  const milestoneCount = loaded.reduce((sum, document) => sum + document.parsed!.structuredBlocks.filter((block) => block.type === "milestones").length, 0);
  const searchItems = [
    ...projects.map((project) => ({ label: project.name, href: "/dashboard/projects/" + project.repositoryId, group: "Projects", keywords: project.fullName })),
    { label: "Connect GitHub", href: "/api/github/install", group: "Actions" },
    ...sectionLinks.map((item) => ({ label: item.label, href: base + item.href, group: "Project" })),
    { label: "Activity & snapshot", href: base + "/activity", group: "Project resources" },
    { label: "Changelog", href: base + "/changelog", group: "Project resources" },
    ...documentation.map((document) => ({ label: document.title, href: base + "/docs#doc-" + document.id, group: document.section?.trim() || "Documentation" })),
  ];
  const activeLabel = activeSection === "activity" ? "Activity & snapshot" : activeSection === "changelog" ? "Changelog" : sectionLinks.find((item) => item.id === activeSection)?.label ?? "Project";

  return (
    <SidebarProvider storageKey="project-hub-project-sidebar">
      <main className="project-workspace">
        <Sidebar className="project-sidebar" collapsible="offcanvas">
          <SidebarHeader>
            <WorkspaceSwitcher className="project-workspace-switcher" />
            <ProjectSidebarSearch items={searchItems} />
            <Link className="project-nav-link workspace-back-link project-back-link" href="/dashboard"><ArrowLeft aria-hidden="true" />Workspace</Link>
          </SidebarHeader>
          <SidebarContent>
            <div className="project-sidebar-scroll-area">
            <div className="project-nav-label">PROJECT</div>
            <nav className="project-nav" aria-label="Project navigation">
              {sectionLinks.map(({ id: section, label, href, Icon }) => (
                <Link key={section} href={base + href} className={"project-nav-link" + (activeSection === section ? " active" : "")} aria-current={activeSection === section ? "page" : undefined}>
                  <Icon aria-hidden="true" />{label}
                  {section === "roadmap" ? <small>{roadmapCount}</small> : section === "milestones" ? <small>{milestoneCount}</small> : null}
                </Link>
              ))}
            </nav>
            <Link href={base + "/docs"} className="project-nav-link project-document-entry">
              <FileText aria-hidden="true" /><span>Documentation</span><span className="project-document-count">{documentation.length}</span><ChevronRight className="project-document-arrow" aria-hidden="true" />
            </Link>
            <div className="project-nav-label project-activity-label">PROJECT RESOURCES</div>
            <nav className="project-nav" aria-label="Project resources">
              <Link href={base + "/activity"} className={"project-nav-link" + (activeSection === "activity" ? " active" : "")} aria-current={activeSection === "activity" ? "page" : undefined}><Activity aria-hidden="true" />Activity & snapshot</Link>
              <Link href={base + "/changelog"} className={"project-nav-link" + (activeSection === "changelog" ? " active" : "")} aria-current={activeSection === "changelog" ? "page" : undefined}><History aria-hidden="true" />Changelog</Link>
              <a href={"https://github.com/" + repository.full_name} target="_blank" rel="noreferrer" className="project-nav-link"><ExternalLink aria-hidden="true" />GitHub repository <small>↗</small></a>
            </nav>
            <div className="project-sidebar-workspace-links">
              <div className="project-sidebar-divider" />
              <Link href="/dashboard/projects" className="project-nav-link"><FolderKanban aria-hidden="true" />All projects</Link>
              <Link href="/dashboard/connections" className="project-nav-link"><Cable aria-hidden="true" />Connections</Link>
            </div>
            </div>
          </SidebarContent>
          <SidebarFooter>
            <div className="project-sidebar-footer project-sidebar-user">
              <span className="user-avatar">{(email?.[0] ?? "U").toUpperCase()}</span>
              <span className="project-sidebar-user-info"><strong>{userLabel}</strong><small>Personal account</small></span>
              <form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></Button></form>
            </div>
          </SidebarFooter>
        </Sidebar>
        <section className="project-workspace-main">
          <header className="project-workspace-topbar">
            <SidebarTrigger />
            <ProjectSwitcher projects={projects} activeRepositoryId={id} />
            <div className="breadcrumbs"><Link href="/dashboard">Workspace</Link><ChevronRight aria-hidden="true" /><Link href={base}>{snapshot?.project.name ?? repository.full_name}</Link>{activeSection !== "overview" ? <><ChevronRight aria-hidden="true" /><strong>{activeLabel}</strong></> : null}</div>
            <div className="project-top-meta"><span>{repository.default_branch}</span><span className="visibility-tag">{repository.is_private ? "Private" : "Public"}</span><a href={"https://github.com/" + repository.full_name} target="_blank" rel="noreferrer"><ExternalLink className="size-3" /> Open repository</a><ThemeToggle /></div>
          </header>
          <div className="project-workspace-content">{children}</div>
        </section>
      </main>
    </SidebarProvider>
  );
}
