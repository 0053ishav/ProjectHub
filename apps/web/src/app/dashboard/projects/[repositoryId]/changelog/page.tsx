import { notFound } from "next/navigation";
import { GitHubReadError, createGitHubReadAdapter } from "@project-hub/github";
import { MarkdownContent } from "@/components/phms-views";
import { ProjectWorkspaceLayout } from "@/components/project-workspace-layout";
import { createGitHubApp } from "@/lib/github-app";
import { loadProjectWorkspace } from "@/lib/project-workspace";

type Props = { params: Promise<{ repositoryId: string }> };
export const dynamic = "force-dynamic";

export default async function ProjectChangelogPage({ params }: Props) {
  const { repositoryId: rawId } = await params;
  const repositoryId = Number(rawId);
  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) notFound();

  const { repository, snapshot, projects, userLabel, user } = await loadProjectWorkspace(repositoryId);
  let changelog: string | null = null;
  let unavailable = false;
  let changelogPath = "CHANGELOG.md";

  const registered = snapshot?.documents.find((document) => document.type === "changelog");
  if (registered) {
    changelogPath = registered.path;
    if (registered.status === "loaded" && registered.parsed) {
      changelog = registered.parsed.body;
    } else {
      unavailable = true;
    }
  } else if (snapshot) {
    try {
      const [owner, name] = repository.full_name.split("/");
      if (!owner || !name) throw new Error("Invalid repository identity.");
      const app = createGitHubApp();
      const token = await app.createInstallationToken(repository.installation_id, { repositoryIds: [repositoryId] });
      const github = createGitHubReadAdapter({ tokenProvider: async () => token.token });
      changelog = await github.readFile(
        { repositoryId, owner, name, fullName: repository.full_name, defaultBranch: repository.default_branch, url: "https://github.com/" + repository.full_name },
        changelogPath,
        snapshot.commitSha,
      );
    } catch (error) {
      if (error instanceof GitHubReadError && error.status === 404) {
        changelog = null;
      } else {
        unavailable = true;
      }
    }
  }

  return (
    <ProjectWorkspaceLayout repository={repository} snapshot={snapshot} projects={projects} userLabel={userLabel} email={user.email} activeSection="changelog">
      <section className="project-page-heading">
        <div className="eyebrow">PROJECT HISTORY</div>
        <h1>Changelog</h1>
        <p>Release history and notable changes maintained by this repository.</p>
        <div className="docs-page-meta">
          <span>Source: <code>{changelogPath}</code></span>
          <span>Branch: <code>{snapshot?.branch ?? repository.default_branch}</code></span>
          {snapshot ? <span>Commit: <code>{snapshot.commitSha.slice(0, 7)}</code></span> : null}
        </div>
      </section>
      {changelog ? (
        <article className="workspace-document docs-page-document project-changelog-document">
          <MarkdownContent source={changelog} />
        </article>
      ) : unavailable ? (
        <div className="workspace-empty compact">
          <h2>Changelog unavailable</h2>
          <p>Project Hub could not read <code>{changelogPath}</code> from the pinned repository snapshot. Check GitHub access and refresh the project snapshot.</p>
        </div>
      ) : (
        <div className="workspace-empty compact">
          <h2>No changelog yet</h2>
          <p>Add a root <code>CHANGELOG.md</code> to this repository, or register a document with type <code>changelog</code> in <code>PROJECT_HUB.md</code> to use a custom path. Project Hub will display the file from the project's pinned commit.</p>
        </div>
      )}
    </ProjectWorkspaceLayout>
  );
}
