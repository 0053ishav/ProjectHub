"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Search, SlidersHorizontal, X } from "lucide-react";

export type WorkspacePortfolioProject = {
  id: string;
  name: string;
  fullName: string;
  status: string;
  documents: number;
  fetchedAt: string | null;
  attention: boolean;
};

type SortKey = "name" | "status" | "documents" | "snapshot" | "health";
type SortDirection = "asc" | "desc";

const dateValue = (value: string | null) => value ? new Date(value).valueOf() : 0;
const statusLabel = (value: string) => value.replaceAll("_", " ");

export function WorkspacePortfolioTable({ projects }: { projects: WorkspacePortfolioProject[] }) {
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [healthFilter, setHealthFilter] = useState("all");
  const [sortKey, setSortKey] = useState<SortKey>("name");
  const [sortDirection, setSortDirection] = useState<SortDirection>("asc");

  const statuses = useMemo(() => Array.from(new Set(projects.map((project) => project.status))).sort(), [projects]);
  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return projects
      .filter((project) => {
        const matchesQuery = !normalizedQuery || [project.name, project.fullName, project.status].some((value) => value.toLocaleLowerCase().includes(normalizedQuery));
        const matchesStatus = statusFilter === "all" || project.status === statusFilter;
        const matchesHealth = healthFilter === "all" || (healthFilter === "attention" ? project.attention : !project.attention);
        return matchesQuery && matchesStatus && matchesHealth;
      })
      .sort((a, b) => {
        let comparison = 0;
        if (sortKey === "name") comparison = a.name.localeCompare(b.name);
        if (sortKey === "status") comparison = a.status.localeCompare(b.status) || a.name.localeCompare(b.name);
        if (sortKey === "documents") comparison = a.documents - b.documents;
        if (sortKey === "snapshot") comparison = dateValue(a.fetchedAt) - dateValue(b.fetchedAt);
        if (sortKey === "health") comparison = Number(a.attention) - Number(b.attention) || a.name.localeCompare(b.name);
        return sortDirection === "asc" ? comparison : -comparison;
      });
  }, [projects, query, statusFilter, healthFilter, sortKey, sortDirection]);

  const hasFilters = query.length > 0 || statusFilter !== "all" || healthFilter !== "all";
  const updateSort = (key: SortKey) => {
    if (sortKey === key) setSortDirection((current) => current === "asc" ? "desc" : "asc");
    else {
      setSortKey(key);
      setSortDirection(key === "snapshot" || key === "documents" ? "desc" : "asc");
    }
  };
  const sortIcon = (key: SortKey) => sortKey !== key
    ? <ArrowUpDown aria-hidden="true" />
    : sortDirection === "asc" ? <ArrowUp aria-hidden="true" /> : <ArrowDown aria-hidden="true"> </ArrowDown>;

  return (
    <div className="workspace-portfolio">
      <div className="workspace-portfolio-controls">
        <label className="workspace-portfolio-search">
          <Search aria-hidden="true" />
          <span className="sr-only">Search projects</span>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search projects or repositories..." />
          {query ? <button type="button" onClick={() => setQuery("")} aria-label="Clear search"><X aria-hidden="true" /></button> : null}
        </label>
        <label className="workspace-portfolio-filter">
          <span>Status</span>
          <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by project status">
            <option value="all">All statuses</option>
            {statuses.map((status) => <option value={status} key={status}>{statusLabel(status)}</option>)}
          </select>
        </label>
        <label className="workspace-portfolio-filter">
          <span>Health</span>
          <select value={healthFilter} onChange={(event) => setHealthFilter(event.target.value)} aria-label="Filter by project health">
            <option value="all">All health</option>
            <option value="healthy">Healthy</option>
            <option value="attention">Needs attention</option>
          </select>
        </label>
        {hasFilters ? <button type="button" className="workspace-portfolio-reset" onClick={() => { setQuery(""); setStatusFilter("all"); setHealthFilter("all"); }}>Clear filters <X aria-hidden="true" /></button> : null}
      </div>
      <div className="workspace-portfolio-result-count"><span>{filteredProjects.length} of {projects.length} projects</span><span><SlidersHorizontal aria-hidden="true" /> Sort by column heading</span></div>
      {filteredProjects.length ? (
        <div className="workspace-portfolio-table-wrap">
          <table className="workspace-portfolio-table">
            <thead><tr>
              <th aria-sort={sortKey === "name" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => updateSort("name")}>PROJECT {sortIcon("name")}</button></th>
              <th aria-sort={sortKey === "status" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => updateSort("status")}>STATUS {sortIcon("status")}</button></th>
              <th aria-sort={sortKey === "documents" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => updateSort("documents")}>DOCUMENTS {sortIcon("documents")}</button></th>
              <th aria-sort={sortKey === "snapshot" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => updateSort("snapshot")}>SNAPSHOT {sortIcon("snapshot")}</button></th>
              <th aria-sort={sortKey === "health" ? (sortDirection === "asc" ? "ascending" : "descending") : "none"}><button type="button" onClick={() => updateSort("health")}>HEALTH {sortIcon("health")}</button></th>
              <th><span className="sr-only">Open project</span></th>
            </tr></thead>
            <tbody>{filteredProjects.map((project) => <tr key={project.id}>
              <td><Link href={"/dashboard/projects/" + project.id} className="workspace-portfolio-name"><strong>{project.name}</strong><small>{project.fullName}</small></Link></td>
              <td><span className="workspace-status-text">{statusLabel(project.status)}</span></td>
              <td>{project.documents}</td>
              <td><span className="workspace-snapshot-date">{project.fetchedAt ? new Date(project.fetchedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" }) : "Not synced"}</span></td>
              <td><span className={"workspace-health-pill " + (project.attention ? "attention" : "healthy")}>{project.attention ? "Review" : "Healthy"}</span></td>
              <td><Link className="workspace-row-arrow" href={"/dashboard/projects/" + project.id} aria-label={"Open " + project.name}>↗</Link></td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="workspace-portfolio-no-results"><Search aria-hidden="true" /><strong>No matching projects</strong><span>Try another search or clear the active filters.</span><button type="button" onClick={() => { setQuery(""); setStatusFilter("all"); setHealthFilter("all"); }}>Clear filters</button></div>
      )}
    </div>
  );
}
