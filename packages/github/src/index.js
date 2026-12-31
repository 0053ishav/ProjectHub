const API_ROOT = "https://api.github.com";
const COMMIT_SHA_PATTERN = /^[a-f0-9]{40}$/i;
const MAX_FILE_BYTES = 2 * 1024 * 1024;

export class GitHubReadError extends Error {
  constructor(message, {
    code = "GITHUB_API_ERROR",
    status = null,
    retryAfter = null,
    rateLimitReset = null,
  } = {}) {
    super(message);
    this.name = "GitHubReadError";
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
    this.rateLimitReset = rateLimitReset;
  }
}

async function parseResponse(response, operation) {
  if (response.ok) {
    try {
      return await response.json();
    } catch {
      throw new GitHubReadError("GitHub returned invalid JSON.", {
        code: "INVALID_GITHUB_RESPONSE",
        status: response.status,
      });
    }
  }

  const remaining = response.headers?.get("x-ratelimit-remaining");
  const retryAfter = response.headers?.get("retry-after");
  const rateLimited = response.status === 429 ||
    (response.status === 403 && (remaining === "0" || retryAfter !== null));

  if (rateLimited) {
    throw new GitHubReadError("GitHub API rate limit reached.", {
      code: "RATE_LIMITED",
      status: response.status,
      retryAfter,
      rateLimitReset: response.headers?.get("x-ratelimit-reset") ?? null,
    });
  }
  if (response.status === 401) {
    throw new GitHubReadError("GitHub authorization is missing or expired.", {
      code: "UNAUTHENTICATED",
      status: 401,
    });
  }
  if (response.status === 403) {
    throw new GitHubReadError("GitHub denied access.", { code: "FORBIDDEN", status: 403 });
  }
  if (response.status === 404) {
    throw new GitHubReadError("Resource not found or inaccessible.", {
      code: "NOT_FOUND_OR_INACCESSIBLE",
      status: 404,
    });
  }
  if (response.status >= 500) {
    throw new GitHubReadError("GitHub is temporarily unavailable.", {
      code: "GITHUB_UNAVAILABLE",
      status: response.status,
    });
  }

  throw new GitHubReadError(
    "GitHub request failed during " + operation + " (HTTP " + response.status + ").",
    { status: response.status },
  );
}

export function createGitHubReadAdapter({
  tokenProvider,
  fetchImpl = globalThis.fetch,
  apiRoot = API_ROOT,
} = {}) {
  if (typeof tokenProvider !== "function" || typeof fetchImpl !== "function") {
    throw new TypeError("tokenProvider and fetchImpl are required.");
  }

  const treeCache = new Map();

  async function get(url, operation) {
    const token = await tokenProvider();
    if (typeof token !== "string" || !token) {
      throw new GitHubReadError("No GitHub installation token is available.", {
        code: "UNAUTHENTICATED",
        status: 401,
      });
    }

    let response;
    try {
      response = await fetchImpl(url, {
        method: "GET",
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: "Bearer " + token,
          "X-GitHub-Api-Version": "2022-11-28",
        },
      });
    } catch {
      throw new GitHubReadError("GitHub could not be reached.", { code: "NETWORK_ERROR" });
    }

    return parseResponse(response, operation);
  }

  async function verifyRegularFile(repository, path, commitSha) {
    const repositoryKey = repository.repositoryId ?? repository.owner + "/" + repository.name;
    const cacheKey = repositoryKey + ":" + commitSha;
    let entries = treeCache.get(cacheKey);

    if (!entries) {
      const url = apiRoot + "/repos/" + encodeURIComponent(repository.owner) + "/" +
        encodeURIComponent(repository.name) + "/git/trees/" + commitSha + "?recursive=1";
      const tree = await get(url, "checking repository paths");

      if (tree.truncated) {
        throw new GitHubReadError("Repository tree is truncated; refusing an unverifiable path.", {
          code: "TREE_TRUNCATED",
        });
      }

      entries = new Map((tree.tree ?? []).map((entry) => [entry.path, entry]));
      treeCache.set(cacheKey, entries);
    }

    const segments = path.split("/");
    let currentPath = "";

    for (let index = 0; index < segments.length; index += 1) {
      currentPath = currentPath ? currentPath + "/" + segments[index] : segments[index];
      const entry = entries.get(currentPath);

      if (!entry) {
        throw new GitHubReadError("Repository path does not exist: " + path, {
          code: "NOT_FOUND_OR_INACCESSIBLE",
          status: 404,
        });
      }
      if (entry.mode === "120000") {
        throw new GitHubReadError("Symbolic links are not allowed in PHMS document paths: " + currentPath, {
          code: "UNSAFE_SYMLINK",
        });
      }
      if (index < segments.length - 1 && (entry.type !== "tree" || entry.mode !== "040000")) {
        throw new GitHubReadError("A parent path segment is not a directory: " + currentPath, {
          code: "UNSAFE_PATH",
        });
      }
      if (index === segments.length - 1 && (entry.type !== "blob" || !["100644", "100755"].includes(entry.mode))) {
        throw new GitHubReadError("Only regular repository files can be read: " + path, {
          code: "UNSUPPORTED_CONTENT",
        });
      }
      if (index === segments.length - 1 && Number.isFinite(Number(entry.size)) && Number(entry.size) > MAX_FILE_BYTES) {
        throw new GitHubReadError("Repository file exceeds the 2 MiB limit: " + path, {
          code: "FILE_TOO_LARGE",
        });
      }
    }
  }

  return Object.freeze({
    async resolveCommit(repository, branch) {
      if (!repository?.owner || !repository?.name || typeof branch !== "string" || !branch.trim()) {
        throw new TypeError("Repository and branch are required.");
      }

      const url = apiRoot + "/repos/" + encodeURIComponent(repository.owner) + "/" +
        encodeURIComponent(repository.name) + "/commits/" + encodeURIComponent(branch);
      const result = await get(url, "resolving branch");

      if (typeof result.sha !== "string" || !COMMIT_SHA_PATTERN.test(result.sha)) {
        throw new GitHubReadError("GitHub returned an invalid commit SHA.", {
          code: "INVALID_COMMIT_SHA",
        });
      }
      return result.sha;
    },

    async readFile(repository, path, commitSha) {
      const unsafePath = typeof path !== "string" || !path || path.startsWith("/") ||
        path.includes("\\") || /%2f|%5c/i.test(path) || /[\u0000-\u001f\u007f]/.test(path) ||
        path.split("/").some((segment) => !segment || segment === "." || segment === "..");

      if (!repository?.owner || !repository?.name || unsafePath) {
        throw new TypeError("A safe repository-relative path is required.");
      }
      if (typeof commitSha !== "string" || !COMMIT_SHA_PATTERN.test(commitSha)) {
        throw new TypeError("A full commit SHA is required.");
      }

      await verifyRegularFile(repository, path, commitSha);

      const encodedPath = path.split("/").map(encodeURIComponent).join("/");
      const url = new URL(apiRoot + "/repos/" + encodeURIComponent(repository.owner) + "/" +
        encodeURIComponent(repository.name) + "/contents/" + encodedPath);
      url.searchParams.set("ref", commitSha);

      const result = await get(url.toString(), "reading " + path);
      if (result.type !== "file" || result.encoding !== "base64" || typeof result.content !== "string") {
        throw new GitHubReadError("GitHub did not return a base64 file.", {
          code: "UNSUPPORTED_CONTENT",
          status: 200,
        });
      }

      const base64 = result.content.replace(/\s/g, "");
      if (!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(base64)) {
        throw new GitHubReadError("GitHub returned invalid base64 file content.", {
          code: "INVALID_CONTENT",
        });
      }

      const bytes = Buffer.from(base64, "base64");
      if (bytes.byteLength > MAX_FILE_BYTES ||
          (Number.isFinite(Number(result.size)) && Number(result.size) > MAX_FILE_BYTES)) {
        throw new GitHubReadError("GitHub file exceeds the 2 MiB limit.", { code: "FILE_TOO_LARGE" });
      }

      try {
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      } catch {
        throw new GitHubReadError("GitHub file is not valid UTF-8.", { code: "INVALID_UTF8" });
      }
    },
  });
}

export { createGitHubAppAuthAdapter, GitHubAppAuthError } from "./app-auth.js";
