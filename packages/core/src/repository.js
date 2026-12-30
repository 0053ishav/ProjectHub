const GITHUB_REPOSITORY_URL = /^https:\/\/github\.com\/([^/]+)\/([^/]+)\/?$/i;

export function normalizeRepository(input) {
  if (!input || typeof input !== "object") {
    throw new TypeError("Repository must be an object.");
  }

  const repositoryId = input.repositoryId;
  const owner = input.owner;
  const name = input.name;
  const defaultBranch = input.defaultBranch;

  if (!Number.isSafeInteger(repositoryId) || repositoryId <= 0) {
    throw new TypeError("Repository ID must be a positive safe integer.");
  }
  if (typeof owner !== "string" || !/^[A-Za-z0-9-]+$/.test(owner)) {
    throw new TypeError("Repository owner is invalid.");
  }
  if (typeof name !== "string" || !/^[A-Za-z0-9._-]+$/.test(name) || name === "." || name === "..") {
    throw new TypeError("Repository name is invalid.");
  }
  if (typeof defaultBranch !== "string" || defaultBranch.length === 0 || defaultBranch.length > 255) {
    throw new TypeError("Default branch is invalid.");
  }
  if (/[\u0000-\u001f\u007f]/.test(defaultBranch) || defaultBranch.startsWith("-")) {
    throw new TypeError("Default branch contains unsafe characters.");
  }

  return Object.freeze({
    repositoryId,
    owner,
    name,
    fullName: `${owner}/${name}`,
    defaultBranch,
    url: `https://github.com/${owner}/${name}`,
  });
}

export function parseGitHubRepositoryUrl(value) {
  if (typeof value !== "string") return null;
  const match = GITHUB_REPOSITORY_URL.exec(value.trim());
  if (!match) return null;
  const [, owner, name] = match;
  if (name.endsWith(".git")) return null;
  return Object.freeze({ owner, name });
}
