import test from "node:test";
import assert from "node:assert/strict";
import { createGitHubReadAdapter, GitHubReadError } from "../src/index.js";

const repository = { repositoryId: 7, owner: "owner", name: "repo" };
const commitSha = "a".repeat(40);
const response = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers });

const regularTree = {
  truncated: false,
  tree: [
    { path: "docs", mode: "040000", type: "tree" },
    { path: "docs/PRD.md", mode: "100644", type: "blob", size: 5 },
  ],
};

test("resolves a branch to an immutable commit SHA", async () => {
  let requestedUrl;
  const adapter = createGitHubReadAdapter({
    tokenProvider: async () => "token",
    fetchImpl: async (url) => {
      requestedUrl = url;
      return response({ sha: commitSha });
    },
  });

  assert.equal(await adapter.resolveCommit(repository, "feature/test"), commitSha);
  assert.match(requestedUrl, /commits\/feature%2Ftest$/);
});

test("reads file content pinned to the commit after checking Git tree modes", async () => {
  let requestCount = 0;
  const adapter = createGitHubReadAdapter({
    tokenProvider: async () => "token",
    fetchImpl: async (url) => {
      requestCount += 1;
      if (url.includes("/git/trees/")) return response(regularTree);
      return response({
        type: "file",
        encoding: "base64",
        content: Buffer.from("# hi\n").toString("base64"),
        size: 5,
      });
    },
  });

  assert.equal(await adapter.readFile(repository, "docs/PRD.md", commitSha), "# hi\n");
  assert.equal(requestCount, 2);
});

test("rejects symlinks before requesting their content", async () => {
  let contentWasRequested = false;
  const symlinkTree = {
    truncated: false,
    tree: [
      { path: "docs", mode: "040000", type: "tree" },
      { path: "docs/secret.md", mode: "120000", type: "blob", size: 12 },
    ],
  };
  const adapter = createGitHubReadAdapter({
    tokenProvider: async () => "token",
    fetchImpl: async (url) => {
      if (url.includes("/git/trees/")) return response(symlinkTree);
      contentWasRequested = true;
      return response({});
    },
  });

  await assert.rejects(adapter.readFile(repository, "docs/secret.md", commitSha), (error) => error.code === "UNSAFE_SYMLINK");
  assert.equal(contentWasRequested, false);
});

test("classifies authentication, permission, missing and rate-limit errors", async () => {
  const failures = [
    [401, {}, "UNAUTHENTICATED"],
    [403, {}, "FORBIDDEN"],
    [404, {}, "NOT_FOUND_OR_INACCESSIBLE"],
    [403, { "x-ratelimit-remaining": "0" }, "RATE_LIMITED"],
    [403, { "retry-after": "60" }, "RATE_LIMITED"],
  ];

  for (const [status, headers, code] of failures) {
    const adapter = createGitHubReadAdapter({
      tokenProvider: async () => "token",
      fetchImpl: async () => response({}, status, headers),
    });
    await assert.rejects(
      adapter.resolveCommit(repository, "main"),
      (error) => error instanceof GitHubReadError && error.code === code,
    );
  }
});

test("rejects unsafe paths and non-SHA refs before making requests", async () => {
  let requestCount = 0;
  const adapter = createGitHubReadAdapter({
    tokenProvider: async () => "token",
    fetchImpl: async () => {
      requestCount += 1;
      return response({});
    },
  });

  await assert.rejects(adapter.readFile(repository, "../secret", commitSha), TypeError);
  await assert.rejects(adapter.readFile(repository, "docs/file.md", "main"), TypeError);
  assert.equal(requestCount, 0);
});
