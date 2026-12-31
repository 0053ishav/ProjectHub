"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from "@/components/ui/sidebar";
import { ProjectSidebarSearch } from "@/components/project-sidebar-search";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { ArrowLeft, Cable, CircleHelp, ExternalLink, FolderGit2, FolderKanban, LayoutDashboard, LogOut, Plus } from "lucide-react";

type WorkspaceUser = {
  email?: string | null;
  user_metadata?: { user_name?: string | null } | null;
};

export function WorkspaceSidebar({ user, active, projectContext = false, projects = [] }: { user: WorkspaceUser; active: "overview" | "projects" | "repositories" | "connections"; projectContext?: boolean; projects?: { repositoryId: number; name: string; fullName: string }[] }) {
  const pathname = usePathname();
  const label = user.user_metadata?.user_name ?? user.email ?? "Signed in";
  const items = [
    ...projects.map((project) => ({ label: project.name, href: "/dashboard/projects/" + project.repositoryId, group: "Projects", keywords: project.fullName })),
    { label: "Overview", href: "/dashboard", group: "Workspace" },
    { label: "Projects", href: "/dashboard/projects", group: "Workspace" },
    { label: "Connections", href: "/dashboard/connections", group: "Workspace" },
    { label: "PHMS specification", href: "https://github.com/0053ishav/phms", group: "Resources" },
  ];
  return (
    <Sidebar className={projectContext ? "workspace-sidebar project-global-sidebar" : "workspace-sidebar"}>
      <SidebarHeader>
        <WorkspaceSwitcher />
        <ProjectSidebarSearch items={items} />
        {projectContext ? <Link className="workspace-back-link" href="/dashboard"><ArrowLeft className="size-3.5" aria-hidden="true" />Back to workspace</Link> : null}
      </SidebarHeader>
      <SidebarContent>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <Link aria-current={active === "overview" ? "page" : undefined} className={active === "overview" ? "sidebar-link active" : "sidebar-link"} href="/dashboard"><LayoutDashboard className="nav-icon size-4" aria-hidden="true" />Overview</Link>
          <Link aria-current={active === "projects" ? "page" : undefined} className={active === "projects" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/projects"><FolderKanban className="nav-icon size-4" aria-hidden="true" />All projects</Link>
          <Link aria-current={active === "repositories" ? "page" : undefined} className={active === "repositories" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/repositories"><FolderGit2 className="nav-icon size-4" aria-hidden="true" />Repositories</Link>
          <Link aria-current={active === "connections" ? "page" : undefined} className={active === "connections" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/connections"><Cable className="nav-icon size-4" aria-hidden="true" />Connections</Link>
        </nav>
        <div className="sidebar-projects-heading"><div className="sidebar-label">YOUR PROJECTS</div><Link href="/dashboard/projects" aria-label="Browse all projects" title="Browse all projects"><Plus aria-hidden="true" /></Link></div>
        <nav className="sidebar-nav sidebar-project-nav" aria-label="Your projects">
          {projects.length ? projects.map((project) => {
            const href = "/dashboard/projects/" + project.repositoryId;
            const isActive = pathname === href || pathname.startsWith(href + "/");
            return <Link key={project.repositoryId} href={href} aria-current={isActive ? "page" : undefined} className={"sidebar-link sidebar-project-link" + (isActive ? " active" : "")} title={project.fullName}><FolderGit2 className="nav-icon size-4" aria-hidden="true" /><span className="sidebar-project-name">{project.name}</span></Link>;
          }) : <p className="sidebar-project-empty">No projects selected yet.</p>}
        </nav>
        <div className="sidebar-label sidebar-resources-label">RESOURCES</div>
        <nav className="sidebar-nav sidebar-resources-nav" aria-label="Project Hub resources">
          <a className="sidebar-link" href="https://github.com/0053ishav/phms" target="_blank" rel="noreferrer"><FolderKanban className="nav-icon size-4" aria-hidden="true" />PHMS specification<ExternalLink className="external-nav-mark size-3" aria-hidden="true" /></a>
        </nav>
      </SidebarContent>
      <SidebarFooter className="sidebar-bottom">
        <div className="sidebar-help"><span className="help-icon"><CircleHelp className="size-4" aria-hidden="true" /></span><span><strong>Built on PHMS</strong><small>Structured project docs</small></span></div>
        <div className="sidebar-user"><span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span><span className="sidebar-user-info"><strong>{label}</strong><small>Personal account</small></span><form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></Button></form></div>
      </SidebarFooter>
    </Sidebar>
  );
}
