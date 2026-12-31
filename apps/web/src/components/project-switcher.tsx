"use client";

import Link from "next/link";
import { ChevronsUpDown, FolderKanban } from "lucide-react";

export type ProjectSwitcherItem = {
  repositoryId: number | string;
  name: string;
  fullName: string;
};

export function ProjectSwitcher({ projects, activeRepositoryId }: {
  projects: ProjectSwitcherItem[];
  activeRepositoryId?: number | string;
}) {
  const active = projects.find((project) => String(project.repositoryId) === String(activeRepositoryId));
  return (
    <details className="topbar-project-switcher">
      <summary aria-label="Switch project">
        <FolderKanban className="topbar-project-icon" aria-hidden="true" />
        <span className="topbar-project-copy">
          <strong>{active?.name ?? "Projects"}</strong>
          {active ? <small>{active.fullName}</small> : <small>Switch project</small>}
        </span>
        <ChevronsUpDown className="topbar-project-chevron" aria-hidden="true" />
      </summary>
      <div className="topbar-project-menu">
        <div className="topbar-project-menu-label">YOUR PROJECTS</div>
        {projects.length ? projects.map((project) => (
          <Link key={project.repositoryId} href={"/dashboard/projects/" + project.repositoryId} aria-current={String(project.repositoryId) === String(activeRepositoryId) ? "page" : undefined}>
            <span className="topbar-project-menu-copy"><strong>{project.name}</strong><small>{project.fullName}</small></span>
            {String(project.repositoryId) === String(activeRepositoryId) ? <span className="topbar-project-current">Current</span> : null}
          </Link>
        )) : <p className="topbar-project-empty">No projects selected yet.</p>}
        <Link className="topbar-project-manage" href="/dashboard/projects">Manage all projects <span>↗</span></Link>
      </div>
    </details>
  );
}
