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

  const unreleasedSection = sections.find((section) => /^##\s+\[Unreleased\]\s*$/i.test(section.heading));
  const releases = sections.flatMap((section) => {
    const match = section.heading.match(/^##\s+\[(\d+\.\d+\.\d+)\](?:\s+-\s+(\d{4}-\d{2}-\d{2}))?\s*$/);
    return match ? [{ version: match[1], date: match[2] ?? null, body: section.body.join("\n").trim() }] : [];
  });

  return {
    releases,
    unreleased: unreleasedSection?.body.join("\n").trim() || null,
  };
}

export async function loadChangelogPreview(
  repository: Repository,
  snapshot: Pick<ProjectSnapshot, "commitSha">,
): Promise<ChangelogPreview> {
  const path = "CHANGELOG.md";

  try {
    const [owner, name] = repository.full_name.split("/");
    if (!owner || !name) throw new Error("Invalid repository identity.");
    const app = createGitHubApp();
    const token = await app.createInstallationToken(repository.installation_id, {
      repositoryIds: [repository.repository_id],
    });
    const github = createGitHubReadAdapter({ tokenProvider: async () => token.token });
    const source = await github.readFile(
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
    const parsed = parseChangelog(source);
    return { path, latest: parsed.releases[0] ?? null, unreleased: parsed.unreleased, unavailable: false };
  } catch (error) {
    if (error instanceof GitHubReadError && error.status === 404) {
      return { path, latest: null, unreleased: null, unavailable: false };
    }
    return { path, latest: null, unreleased: null, unavailable: true };
  }
}
