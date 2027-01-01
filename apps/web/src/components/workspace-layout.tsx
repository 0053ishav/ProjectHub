"use client";

import type { ReactNode } from "react";
import { WorkspaceSidebar } from "@/components/workspace-sidebar";
import { WorkspaceTopbar } from "@/components/workspace-topbar";
import { SidebarProvider } from "@/components/ui/sidebar";
import type { ProjectSwitcherItem } from "@/components/project-switcher";

type WorkspaceUser = {
  email?: string | null;
  user_metadata?: { full_name?: string | null; name?: string | null; user_name?: string | null } | null;
};

export function WorkspaceLayout({
  user,
  active,
  projects,
  title,
  status,
  showTheme = true,
  children,
}: {
  user: WorkspaceUser;
  active: "overview" | "projects" | "repositories" | "connections" | "settings" | "team" | "billing" | "analytics" | "activity" | "templates" | "account" | "notes" | "whiteboard" | "releases";
  projects: ProjectSwitcherItem[];
  title: string;
  status?: ReactNode;
  showTheme?: boolean;
  children: ReactNode;
}) {
  const sidebarProjects = projects.map((project) => ({ ...project, repositoryId: Number(project.repositoryId) }));

  return (
    <SidebarProvider storageKey="project-hub-workspace-sidebar">
      <main className="workspace-shell">
        <WorkspaceSidebar user={user} active={active} projects={sidebarProjects} />
        <section className="workspace-main">
          <WorkspaceTopbar projects={projects} title={title} status={status} showTheme={showTheme} />
          {children}
        </section>
      </main>
    </SidebarProvider>
  );
}
