"use client";

import Link from "next/link";
import { signOut } from "@/app/actions";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarFooter, SidebarHeader } from "@/components/ui/sidebar";
import { ProjectSidebarSearch } from "@/components/project-sidebar-search";
import { WorkspaceSwitcher } from "@/components/workspace-switcher";
import { Activity, ArrowLeft, BarChart3, Cable, CircleHelp, CreditCard, ExternalLink, FileText, FolderGit2, FolderKanban, History, LayoutDashboard, LayoutTemplate, LogOut, Settings, Shapes, Users } from "lucide-react";

type WorkspaceUser = {
  email?: string | null;
  user_metadata?: { full_name?: string | null; name?: string | null; user_name?: string | null } | null;
};

type WorkspaceSection = "overview" | "projects" | "repositories" | "connections" | "settings" | "team" | "billing" | "analytics" | "activity" | "templates" | "account" | "notes" | "whiteboard" | "releases";

export function WorkspaceSidebar({ user, active, projectContext = false, projects = [] }: { user: WorkspaceUser; active: WorkspaceSection; projectContext?: boolean; projects?: { repositoryId: number; name: string; fullName: string }[] }) {
  const label = user.user_metadata?.full_name ?? user.user_metadata?.name ?? user.user_metadata?.user_name ?? user.email ?? "Signed in";
  const items = [
    ...projects.map((project) => ({ label: project.name, href: "/dashboard/projects/" + project.repositoryId, group: "Projects", keywords: project.fullName })),
    { label: "Overview", href: "/dashboard", group: "Workspace" },
    { label: "Projects", href: "/dashboard/projects", group: "Workspace" },
    { label: "Releases", href: "/dashboard/releases", group: "Workspace" },
    { label: "Workspace Notes", href: "/dashboard/notes", group: "Workspace" },
    { label: "Whiteboard", href: "/dashboard/whiteboard", group: "Workspace" },
    { label: "GitHub Connections", href: "/dashboard/connections", group: "Integrations" },
    { label: "Repositories", href: "/dashboard/repositories", group: "Integrations" },
    { label: "Workspace Settings", href: "/dashboard/settings", group: "Preferences" },
    { label: "Team management", href: "/dashboard/team", group: "Future releases" },
    { label: "Billing", href: "/dashboard/billing", group: "Future releases" },
    { label: "Analytics", href: "/dashboard/analytics", group: "Future releases" },
    { label: "Activity feed", href: "/dashboard/activity", group: "Future releases" },
    { label: "Templates", href: "/dashboard/templates", group: "Future releases" },
    { label: "Account", href: "/dashboard/account", group: "Personal" },
    { label: "PHMS Documentation", href: "https://github.com/0053ishav/phms", group: "Resources" },
  ];
  const navLink = (key: WorkspaceSection, href: string, label: string, Icon: typeof LayoutDashboard, planned = false) => (
    <Link aria-current={active === key ? "page" : undefined} className={active === key ? "sidebar-link active" : "sidebar-link"} href={href}>
      <Icon className="nav-icon size-4" aria-hidden="true" />
      <span className="sidebar-link-label">{label}</span>
      {planned ? <span className="sidebar-planned-indicator">PLANNED</span> : null}
    </Link>
  );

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
          {navLink("overview", "/dashboard", "Overview", LayoutDashboard)}
          {navLink("projects", "/dashboard/projects", "Projects", FolderKanban)}
          {navLink("releases", "/dashboard/releases", "Releases", History)}
          {navLink("notes", "/dashboard/notes", "Workspace Notes", FileText)}
          {navLink("whiteboard", "/dashboard/whiteboard", "Whiteboard", Shapes)}
        </nav>
        <div className="sidebar-label sidebar-resources-label">INTEGRATIONS</div>
        <nav className="sidebar-nav" aria-label="Workspace integrations">
          {navLink("connections", "/dashboard/connections", "GitHub Connections", Cable)}
          {navLink("repositories", "/dashboard/repositories", "Repositories", FolderGit2)}
        </nav>
        <div className="sidebar-label sidebar-resources-label">PREFERENCES</div>
        <nav className="sidebar-nav" aria-label="Workspace preferences">
          {navLink("settings", "/dashboard/settings", "Workspace Settings", Settings)}
        </nav>
        <div className="sidebar-label sidebar-resources-label sidebar-future-label">FUTURE RELEASES</div>
        <nav className="sidebar-nav sidebar-future-nav" aria-label="Planned workspace features">
          {navLink("team", "/dashboard/team", "Team management", Users, true)}
          {navLink("billing", "/dashboard/billing", "Billing", CreditCard, true)}
          {navLink("analytics", "/dashboard/analytics", "Analytics", BarChart3, true)}
          {navLink("activity", "/dashboard/activity", "Activity feed", Activity, true)}
          {navLink("templates", "/dashboard/templates", "Templates", LayoutTemplate, true)}
        </nav>
      </SidebarContent>
      <SidebarFooter className="sidebar-bottom">
        <a className="sidebar-link sidebar-documentation-link" href="https://github.com/0053ishav/phms" target="_blank" rel="noreferrer">
          <FolderKanban className="nav-icon size-4" aria-hidden="true" />
          <span>PHMS Documentation</span>
          <ExternalLink className="external-nav-mark size-3" aria-hidden="true" />
        </a>
        <div className="sidebar-help"><span className="help-icon"><CircleHelp className="size-4" aria-hidden="true" /></span><span><strong>Built on PHMS</strong><small>Structured project docs</small></span></div>
        <div className="sidebar-user">
          <Link className={active === "account" ? "sidebar-user-link active" : "sidebar-user-link"} href="/dashboard/account" aria-current={active === "account" ? "page" : undefined}>
            <span className="user-avatar">{(user.email?.[0] ?? "U").toUpperCase()}</span>
            <span className="sidebar-user-info"><strong>{label}</strong><small>Personal account</small></span>
          </Link>
          <form action={signOut}><Button type="submit" variant="ghost" size="icon" className="signout-icon" aria-label="Sign out" title="Sign out"><LogOut className="size-4" /></Button></form>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
