"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { ProjectSwitcher, type ProjectSwitcherItem } from "@/components/project-switcher";
import { ThemeToggle } from "@/components/theme-toggle";
import { SidebarTrigger } from "@/components/ui/sidebar";

export function WorkspaceTopbar({
  projects,
  title,
  status,
  showTheme = true,
}: {
  projects: ProjectSwitcherItem[];
  title: string;
  status?: ReactNode;
  showTheme?: boolean;
}) {
  return (
    <header className="workspace-topbar">
      <SidebarTrigger />
      <ProjectSwitcher projects={projects} />
      <div className="breadcrumbs">
        <Link href="/dashboard">Workspace</Link>
        <ChevronRight className="breadcrumb-separator" aria-hidden="true" />
        <strong>{title}</strong>
      </div>
      <div className="workspace-top-actions">
        {status ? <span className="live-indicator"><i />{status}</span> : null}
        {showTheme ? <ThemeToggle /> : null}
      </div>
    </header>
  );
}
