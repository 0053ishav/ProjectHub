import "server-only";

import { GitHubReadError, createGitHubReadAdapter } from "@project-hub/github";
import { createGitHubApp } from "@/lib/github-app";
import type { ProjectSnapshot } from "@/lib/project-workspace";

type Repository = {
  repository_id: number;
  full_name: string;
  default_branch: string;
  installation_id: number;
};

export type ChangelogSection = {
  version: string;
  date: string | null;
  body: string;
};

export type ChangelogPreview = {
  path: string;
  latest: ChangelogSection | null;
  unreleased: string | null;
  unavailable: boolean;
};

export type ChangelogRelease = ChangelogSection;
export type ParsedChangelog = { releases: ChangelogRelease[]; unreleased: string | null };

export function parseChangelog(source: string): ParsedChangelog {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const sections: { heading: string; body: string[] }[] = [];
  let current: { heading: string; body: string[] } | null = null;

  for (const line of lines) {
    if (/^##\s+/.test(line)) {
      if (current) sections.push(current);
      current = { heading: line.trim(), body: [] };
    } else if (current) {
      current.body.push(line);
    }
  }
  if (current) sections.push(current);

  const unreleasedSection = sections.find((section) => /^##\s+\[Unreleased\]/i.test(section.heading));
  const releaseSection = sections.find((section) => {
    const match = section.heading.match(/^##\s+\[(\d+\.\d+\.\d+)\](?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/);
    return Boolean(match);
  });
  const releaseMatch = releaseSection?.heading.match(/^##\s+\[(\d+\.\d+\.\d+)\](?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/);

  return {
    latest: releaseSection && releaseMatch
      ? { version: releaseMatch[1], date: releaseMatch[2] ?? null, body: releaseSection.body.join("\n").trim() }
      : null,
    unreleased: unreleasedSection?.body.join("\n").trim() || null,
  };
}

export async function loadChangelogPreview(
  repository: Repository,
  snapshot: ProjectSnapshot,
): Promise<ChangelogPreview> {
  const registered = snapshot.documents.find((document) => document.type === "changelog");
  const path = registered?.path ?? "CHANGELOG.md";

  try {
    let source: string;
    if (registered) {
      if (registered.status !== "loaded" || !registered.parsed) {
        return { path, latest: null, unreleased: null, unavailable: true };
      }
      source = registered.parsed.body;
    } else {
      const [owner, name] = repository.full_name.split("/");
      if (!owner || !name) throw new Error("Invalid repository identity.");
      const app = createGitHubApp();
      const token = await app.createInstallationToken(repository.installation_id, {
        repositoryIds: [repository.repository_id],
      });
      const github = createGitHubReadAdapter({ tokenProvider: async () => token.token });
      source = await github.readFile(
        {
          repositoryId: repository.repository_id,
          owner,
          name,
          fullName: repository.full_name,
          defaultBranch: repository.default_branch,
          url: "https://github.com/" + repository.full_name,
        },
        path,
        snapshot.commitSha,
      );
    }

    const parsed = parseChangelog(source);
    return { path, latest: parsed.releases[0] ?? null, unreleased: parsed.unreleased, unavailable: false };
  } catch (error) {
    if (error instanceof GitHubReadError && error.status === 404) {
      return { path, latest: null, unreleased: null, unavailable: false };
    }
    return { path, latest: null, unreleased: null, unavailable: true };
  }
}
