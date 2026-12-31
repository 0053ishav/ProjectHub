export interface GitHubRepositoryIdentity {
  repositoryId: number;
  owner: string;
  name: string;
  fullName: string;
  defaultBranch: string;
  url: string;
}
export interface GitHubReadAdapter {
  resolveCommit(repository: GitHubRepositoryIdentity, branch: string): Promise<string>;
  readFile(repository: GitHubRepositoryIdentity, path: string, commitSha: string): Promise<string>;
}
export class GitHubReadError extends Error {
  code: string;
  status: number | null;
  retryAfter: string | null;
  rateLimitReset: string | null;
}
export function createGitHubReadAdapter(options: {
  tokenProvider: () => string | Promise<string>;
  fetchImpl?: typeof fetch;
  apiRoot?: string;
}): GitHubReadAdapter;
export class GitHubAppAuthError extends Error {
  code: string;
  status: number | null;
  retryAfter: string | null;
}
export interface GitHubInstallation {
  id: number;
  accountLogin: string;
  accountType: "User" | "Organization" | null;
  repositorySelection: "all" | "selected";
  suspendedAt: string | null;
}
export interface GitHubInstallationRepository {
  id: number;
  name: string;
  fullName: string;
  owner: string;
  private: boolean;
  defaultBranch: string | null;
}
export interface GitHubAppAuthAdapter {
  createAppJwt(): string;
  exchangeUserCode(input: { code: string; redirectUri: string }): Promise<{ accessToken: string; tokenType: string; scope: string }>;
  getAuthenticatedUser(userAccessToken: string): Promise<{ id: number; login: string; avatarUrl: string | null }>;
  listUserInstallations(userAccessToken: string): Promise<Array<{ id: number; accountLogin: string; accountType: "User" | "Organization" | null; repositorySelection: "all" | "selected" | null }>>;
  getInstallation(installationId: number): Promise<GitHubInstallation>;
  createInstallationToken(installationId: number, options?: { repositoryIds?: number[] }): Promise<{ token: string; expiresAt: string }>;
  listInstallationRepositories(installationToken: string): Promise<GitHubInstallationRepository[]>;
}
export function createGitHubAppAuthAdapter(options: {
  appId: string | number;
  privateKey: string;
  clientId: string;
  clientSecret: string;
  fetchImpl?: typeof fetch;
  apiRoot?: string;
  oauthRoot?: string;
  now?: () => number;
}): GitHubAppAuthAdapter;
