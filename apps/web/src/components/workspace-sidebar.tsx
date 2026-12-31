"use client";

import Link from "next/link";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from "@/components/ui/sidebar";
import { ProjectSidebarSearch } from "@/components/project-sidebar-search";
import { Cable, CircleHelp, ExternalLink, FolderKanban, LayoutDashboard, LogOut } from "lucide-react";

type WorkspaceUser = {
  email?: string | null;
  user_metadata?: { user_name?: string | null } | null;
};

export function WorkspaceSidebar({ user, active, projectContext = false }: { user: WorkspaceUser; active: "overview" | "projects" | "connections"; projectContext?: boolean }) {
  const label = user.user_metadata?.user_name ?? user.email ?? "Signed in";
  const items = [
    { label: "Overview", href: "/dashboard", group: "Workspace" },
    { label: "Projects", href: "/dashboard/projects", group: "Workspace" },
    { label: "Connections", href: "/dashboard/connections", group: "Workspace" },
    { label: "PHMS specification", href: "https://github.com/0053ishav/phms", group: "Resources" },
  ];
  return (
    <Sidebar className={projectContext ? "workspace-sidebar project-global-sidebar" : "workspace-sidebar"}>
      <SidebarHeader>
        <Link href="/" className="brand sidebar-brand"><span className="brand-name">project<span>hub</span></span><span className="brand-mark">◈</span></Link>
        <details className="workspace-switcher">
          <summary><span className="workspace-avatar">W</span><span><strong>My workspace</strong><small>Personal</small></span><span className="switcher-chevron" aria-hidden="true">⌄</span></summary>
          <div className="project-workspace-menu"><Link href="/dashboard">Personal workspace <span>✓</span></Link></div>
        </details>
        <ProjectSidebarSearch items={items} />
      </SidebarHeader>
      <SidebarContent>
        <div className="sidebar-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="Workspace navigation">
          <Link aria-current={active === "overview" ? "page" : undefined} className={active === "overview" ? "sidebar-link active" : "sidebar-link"} href="/dashboard"><LayoutDashboard className="nav-icon size-4" aria-hidden="true" />Overview</Link>
          <Link aria-current={active === "projects" ? "page" : undefined} className={active === "projects" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/projects"><FolderKanban className="nav-icon size-4" aria-hidden="true" />Projects</Link>
          <Link aria-current={active === "connections" ? "page" : undefined} className={active === "connections" ? "sidebar-link active" : "sidebar-link"} href="/dashboard/connections"><Cable className="nav-icon size-4" aria-hidden="true" />Connections</Link>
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
