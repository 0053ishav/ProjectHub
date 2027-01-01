import "./releases.css";
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyInstallationAccess } from "@/lib/github-access";
import { createGitHubApp } from "@/lib/github-app";
import { GitHubReadError, createGitHubReadAdapter } from "@project-hub/github";
import { parseChangelog, type ChangelogRelease } from "@/lib/project-changelog";
import type { ProjectSnapshot } from "@/lib/project-workspace";
import { WorkspaceLayout } from "@/components/workspace-layout";

export const dynamic = "force-dynamic";

type Repository = {
  repository_id: number;
  full_name: string;
  default_branch: string;
  installation_id: string;
};
type SnapshotRecord = {
  repository_id: number;
  branch: string;
  commit_sha: string;
  fetched_at: string;
  snapshot: ProjectSnapshot | null;
};
type ReleaseProject = {
  repositoryId: number;
  name: string;
  fullName: string;
  branch: string;
  commitSha: string;
  latest: ChangelogRelease | null;
  releases: ChangelogRelease[];
  unreleased: string | null;
  unavailable: boolean;
};

function releaseDate(value: string | null) {
  if (!value) return "Date not specified";
  const date = new Date(value + "T00:00:00");
  return Number.isNaN(date.valueOf()) ? value : date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
}

function changeCount(markdown: string | null) {
  if (!markdown) return 0;
  return markdown.split("\n").filter((line) => /^\s*[-*+]\s+/.test(line)).length;
}

type Props = { searchParams: Promise<{ project?: string; type?: string }> };

function releaseKind(releases: ChangelogRelease[], version: string) {
  const index = releases.findIndex((release) => release.version === version);
  const current = releases[index]?.version.split(".").map(Number);
  const previous = releases[index + 1]?.version.split(".").map(Number);
  if (!current || !previous) return "initial";
  if (current[0] !== previous[0]) return "major";
  if (current[1] !== previous[1]) return "minor";
  return "patch";
}

export default async function WorkspaceReleasesPage({ searchParams }: Props) {
  const filters = await searchParams;
  const projectFilter = filters.project ?? "all";
  const typeFilter = filters.type ?? "all";
  const user = await requireUser();
  const admin = createAdminClient();
  const [{ data: installations }, { data: selected }] = await Promise.all([
    admin.from("github_installations").select("id, installation_id, suspended_at").eq("user_id", user.id),
    admin.from("selected_repositories").select("repository_id, full_name, default_branch, installation_id").eq("user_id", user.id).order("full_name", { ascending: true }),
  ]);
  const repos = (selected ?? []) as Repository[];
  const installationRows = installations ?? [];
  const access = await Promise.all(installationRows.map(async (installation) => {
    try {
      const verified = await verifyInstallationAccess(installation.installation_id);
      return { id: installation.id, valid: !installation.suspended_at, ids: new Set(verified.repositories.map((item) => item.id)) };
    } catch {
      return { id: installation.id, valid: false, ids: new Set<number>() };
    }
  }));
  const accessByInstallation = new Map(access.map((item) => [item.id, item] as const));
  const visible = repos.filter((repo) => accessByInstallation.get(repo.installation_id)?.valid && accessByInstallation.get(repo.installation_id)?.ids.has(Number(repo.repository_id)));
  const { data: records } = visible.length
    ? await admin.from("project_snapshots").select("repository_id, branch, commit_sha, fetched_at, snapshot").eq("user_id", user.id).in("repository_id", visible.map((repo) => Number(repo.repository_id)))
    : { data: [] as SnapshotRecord[] };
  const snapshots = (records ?? []) as SnapshotRecord[];
  const snapshotById = new Map<number, SnapshotRecord>();
  for (const record of snapshots) {
    const repo = visible.find((item) => Number(item.repository_id) === Number(record.repository_id));
    if (!repo || record.branch !== repo.default_branch) continue;
    const previous = snapshotById.get(Number(record.repository_id));
    if (!previous || new Date(record.fetched_at).valueOf() > new Date(previous.fetched_at).valueOf()) snapshotById.set(Number(record.repository_id), record);
  }

  const projects = await Promise.all(visible.map(async (repository): Promise<ReleaseProject> => {
    const record = snapshotById.get(Number(repository.repository_id));
    const snapshot = record?.snapshot;
    const base = {
      repositoryId: Number(repository.repository_id),
      name: snapshot?.project?.name ?? repository.full_name.split("/").at(-1) ?? repository.full_name,
      fullName: repository.full_name,
      branch: repository.default_branch,
      commitSha: record?.commit_sha ?? "",
      latest: null,
      releases: [] as ChangelogRelease[],
      unreleased: null,
      unavailable: false,
    };
    if (!record || !snapshot) return base;
    try {
      const [owner, name] = repository.full_name.split("/");
      if (!owner || !name) throw new Error("Invalid repository identity.");
      const installation = installationRows.find((item) => item.id === repository.installation_id);
      if (!installation) throw new Error("GitHub installation is unavailable.");
      const app = createGitHubApp();
      const token = await app.createInstallationToken(installation.installation_id, { repositoryIds: [Number(repository.repository_id)] });
      const github = createGitHubReadAdapter({ tokenProvider: async () => token.token });
      const source = await github.readFile(
        { repositoryId: Number(repository.repository_id), owner, name, fullName: repository.full_name, defaultBranch: repository.default_branch, url: "https://github.com/" + repository.full_name },
        "CHANGELOG.md",
        snapshot.commitSha,
      );
      const parsed = parseChangelog(source);
      return { ...base, releases: parsed.releases, latest: parsed.releases[0] ?? null, unreleased: parsed.unreleased };
    } catch (error) {
      if (error instanceof GitHubReadError && error.status === 404) return base;
      return { ...base, unavailable: true };
    }
  }));

  const releaseEntries = projects.flatMap((project) => project.releases.map((release) => ({ project, release })))
    .sort((a, b) => (b.release.date ?? "").localeCompare(a.release.date ?? "") || b.release.version.localeCompare(a.release.version));
  const unreleasedProjects = projects.filter((project) => project.unreleased);
  const tracked = projects.filter((project) => project.releases.length || project.unreleased);
  const noRelease = projects.filter((project) => !project.latest && !project.unavailable);
  const filteredReleaseEntries = releaseEntries.filter(({ project, release }) =>
    (projectFilter === "all" || String(project.repositoryId) === projectFilter) &&
    (typeFilter === "all" || releaseKind(project.releases, release.version) === typeFilter),
  );
  const filteredUnreleasedProjects = unreleasedProjects.filter((project) => projectFilter === "all" || String(project.repositoryId) === projectFilter);
  const latestProjects = projects.filter((project) => project.latest && (projectFilter === "all" || String(project.repositoryId) === projectFilter));
  const switcher = visible.map((repository) => ({
    repositoryId: Number(repository.repository_id),
    name: snapshotById.get(Number(repository.repository_id))?.snapshot?.project?.name ?? repository.full_name,
    fullName: repository.full_name,
  }));

  return (
    <WorkspaceLayout user={user} active="releases" projects={switcher} title="Releases" status="Cross-project changelog">
      <div className="workspace-content workspace-releases">
        <header className="dashboard-intro">
          <div><div className="eyebrow">WORKSPACE RELEASES</div><h1>Release history.</h1><p>Published versions and upcoming changes across your connected projects.</p></div>
          <span className="releases-source-note">SOURCE · ROOT CHANGELOG.MD</span>
        </header>

        <section className="releases-metrics" aria-label="Release overview">
          <article className="releases-metric"><span>PROJECTS TRACKED</span><strong>{tracked.length}</strong><small>With a readable changelog</small></article>
          <article className="releases-metric"><span>PUBLISHED RELEASES</span><strong>{releaseEntries.length}</strong><small>Version sections found</small></article>
          <article className="releases-metric"><span>UNRELEASED CHANGES</span><strong>{unreleasedProjects.length}</strong><small>Projects with pending notes</small></article>
          <article className="releases-metric"><span>WITHOUT RELEASES</span><strong>{noRelease.length}</strong><small>No published version recorded</small></article>
        </section>

        <section className="releases-section">
          <div className="dashboard-section-heading"><div><div className="section-kicker">CURRENT VERSIONS</div><h2>Latest version changelog</h2><p>The newest published version and its notes for each connected project.</p></div><span className="section-counter">{latestProjects.length} PROJECTS</span></div>
          {latestProjects.length ? <div className="latest-release-grid">{latestProjects.map((project) => (
            <article className="latest-release-card" key={project.repositoryId}>
              <div className="latest-release-heading"><div><Link href={"/dashboard/projects/" + project.repositoryId}>{project.name}</Link><small>{project.fullName}</small></div><strong>v{project.latest!.version}</strong></div>
              <div className="latest-release-date">{project.latest!.date ? "Released " + releaseDate(project.latest!.date) : "Release date not recorded"}</div>
              {project.latest!.body ? <pre>{project.latest!.body}</pre> : <p className="release-no-notes">No notes recorded for this version.</p>}
              <Link className="release-card-link" href={"/dashboard/projects/" + project.repositoryId + "/changelog"}>Full changelog ↗</Link>
            </article>
          ))}</div> : <div className="releases-empty compact"><strong>No latest versions to show</strong><span>Published version sections from connected project changelogs will appear here.</span></div>}
        </section>

        <section className="releases-section">
          <form className="release-filters" method="get">
            <label>Project<select name="project" defaultValue={projectFilter}><option value="all">All projects</option>{projects.map((project) => <option key={project.repositoryId} value={project.repositoryId}>{project.name}</option>)}</select></label>
            <label>Version type<select name="type" defaultValue={typeFilter}><option value="all">All versions</option><option value="major">Major</option><option value="minor">Minor</option><option value="patch">Patch</option><option value="initial">Initial release</option></select></label>
            <button type="submit">Apply filters</button>
            <Link href="/dashboard/releases">Reset</Link>
          </form>
          <div className="dashboard-section-heading"><div><div className="section-kicker">LATEST ACTIVITY</div><h2>Release timeline</h2><p>Version history sorted by the date recorded in each changelog.</p></div><span className="section-counter">{filteredReleaseEntries.length} RELEASES</span></div>
          {filteredReleaseEntries.length ? <div className="release-timeline">{filteredReleaseEntries.map(({ project, release }) => (
            <article className="release-entry" key={project.repositoryId + ":" + release.version}>
              <div className="release-entry-marker"><span /></div>
              <div className="release-entry-main">
                <div className="release-entry-top"><div><Link href={"/dashboard/projects/" + project.repositoryId} className="release-project-name">{project.name}</Link><span className="release-repository-name">{project.fullName}</span></div><time>{releaseDate(release.date)}</time></div>
                <div className="release-version-row"><strong>v{release.version}</strong><span>{release.date ? "Published " + releaseDate(release.date) : "Release date not recorded"}</span><Link href={"/dashboard/projects/" + project.repositoryId + "/changelog"}>Full changelog ↗</Link><a href={"https://github.com/" + project.fullName + "/releases"} target="_blank" rel="noreferrer">GitHub releases ↗</a></div>
                {release.body ? <div className="release-entry-body"><pre>{release.body}</pre></div> : <p className="release-no-notes">No notes recorded for this version.</p>}
              </div>
            </article>
          ))}</div> : <div className="releases-empty"><strong>No published releases found</strong><span>Add versioned sections to the root CHANGELOG.md files of connected projects.</span></div>}
        </section>

        <section className="releases-section">
          <div className="dashboard-section-heading"><div><div className="section-kicker">IN DEVELOPMENT</div><h2>Unreleased changes</h2><p>These changes are documented but have not been published as releases.</p></div><span className="section-counter">{filteredUnreleasedProjects.length} PROJECTS</span></div>
          {filteredUnreleasedProjects.length ? <div className="unreleased-project-grid">{filteredUnreleasedProjects.map((project) => (
            <article className="unreleased-project-card" key={project.repositoryId}>
              <div className="unreleased-card-heading"><div><Link href={"/dashboard/projects/" + project.repositoryId}>{project.name}</Link><small>{project.fullName}</small></div><span>{changeCount(project.unreleased)} CHANGES</span></div>
              <pre>{project.unreleased}</pre>
              <Link className="release-card-link" href={"/dashboard/projects/" + project.repositoryId + "/changelog"}>Open project changelog ↗</Link>
            </article>
          ))}</div> : <div className="releases-empty compact"><strong>No unreleased changes recorded</strong><span>Projects with a non-empty [Unreleased] section will appear here.</span></div>}
        </section>

        <section className="releases-section">
          <div className="dashboard-section-heading"><div><div className="section-kicker">COVERAGE</div><h2>Project changelog status</h2><p>Projects without a published version or with an unavailable changelog.</p></div></div>
          <div className="release-coverage-list">{projects.filter((project) => !project.latest || project.unavailable).length ? projects.filter((project) => !project.latest || project.unavailable).map((project) => (
            <Link href={"/dashboard/projects/" + project.repositoryId + "/changelog"} key={project.repositoryId} className="release-coverage-row">
              <span className={project.unavailable ? "release-coverage-indicator unavailable" : "release-coverage-indicator"} />
              <span><strong>{project.name}</strong><small>{project.fullName}</small></span>
              <em>{project.unavailable ? "Changelog unavailable" : "No published release"}</em>
              <span className="release-coverage-arrow">↗</span>
            </Link>
          )) : <div className="releases-empty compact"><strong>All projects have a published release</strong><span>No missing or unavailable changelogs were detected.</span></div>}</div>
        </section>
        <footer className="workspace-footer"><span>PROJECT HUB <b>·</b> WORKSPACE RELEASES</span><span>Each repository owns its release history.</span></footer>
      </div>
    </WorkspaceLayout>
  );
}
