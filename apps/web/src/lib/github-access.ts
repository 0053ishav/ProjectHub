import "server-only";

import { createGitHubApp } from "@/lib/github-app";

export async function verifyInstallationAccess(installationId: number) {
  const github = createGitHubApp();
  const installation = await github.getInstallation(installationId);
  if (installation.suspendedAt) throw new Error("GitHub App installation is suspended.");

  const token = await github.createInstallationToken(installationId);
  const repositories = await github.listInstallationRepositories(token.token);
  return { installation, repositories };
}
