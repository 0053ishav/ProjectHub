import test from "node:test";
import assert from "node:assert/strict";
import { buildProjectSnapshot, normalizeRepository, parseGitHubRepositoryUrl, validateDocumentPath, validateManifestShape } from "../src/index.js";

const repository = normalizeRepository({
  repositoryId: 42,
  owner: "example",
  name: "project",
  defaultBranch: "main",
});
const sha = "a".repeat(40);
const manifest = {
  phms_version: "0.1",
  project: { id: "demo", name: "Demo" },
  documents: [
    { id: "readme", type: "custom", title: "Readme", path: "docs/README.md", required: true },
    { id: "notes", type: "custom", title: "Notes", path: "docs/NOTES.md", required: false },
  ],
};

test("normalizes repository identity using immutable numeric ID", () => {
  assert.deepEqual(repository, {
    repositoryId: 42,
    owner: "example",
    name: "project",
    fullName: "example/project",
    defaultBranch: "main",
    url: "https://github.com/example/project",
  });
  assert.throws(() => normalizeRepository({ ...repository, repositoryId: -1 }));
});

test("parses only canonical HTTPS GitHub repository URLs", () => {
  assert.deepEqual(parseGitHubRepositoryUrl("https://github.com/example/project"), {
    owner: "example",
    name: "project",
  });
  assert.equal(parseGitHubRepositoryUrl("http://github.com/example/project"), null);
  assert.equal(parseGitHubRepositoryUrl("https://github.com/example/project/issues"), null);
  assert.equal(parseGitHubRepositoryUrl("https://github.com/example/project.git"), null);
});

test("rejects unsafe manifest paths", () => {
  for (const path of ["../secret.md", "docs/../../secret.md", "/etc/passwd", "docs\\secret.md", "docs//file.md", "docs/%2fsecret.md"]) {
    assert.equal(validateDocumentPath(path).valid, false, path);
  }
  assert.equal(validateDocumentPath("docs/PRD.md").valid, true);
});

test("validates manifest shape and duplicate document IDs", () => {
  assert.equal(validateManifestShape(manifest).valid, true);
  const invalid = { ...manifest, documents: [...manifest.documents, { ...manifest.documents[0] }] };
  assert.equal(validateManifestShape(invalid).valid, false);
});

test("reads the manifest and all registered documents from one commit", async () => {
  const reads = [];
  const snapshot = await buildProjectSnapshot({
    repository,
    branch: "main",
    resolveCommit: async () => sha,
    readFile: async (_repo, path, ref) => {
      reads.push({ path, ref });
      if (path === "PROJECT_HUB.md") return "manifest";
      if (path === "docs/README.md") return "# Readme";
      throw new Error("not found");
    },
    parseManifest: async () => manifest,
    parseDocument: async (content) => ({ content }),
    now: () => "2026-12-31T00:00:00.000Z",
  });
  assert.ok(reads.every((read) => read.ref === sha));
  assert.equal(snapshot.commitSha, sha);
  assert.equal(snapshot.documents[0].status, "loaded");
  assert.equal(snapshot.documents[1].status, "unavailable");
  assert.equal(snapshot.warnings.length, 1);
});

test("does not return a partial snapshot when a required document fails", async () => {
  await assert.rejects(
    buildProjectSnapshot({
      repository,
      branch: "main",
      resolveCommit: async () => sha,
      readFile: async (_repo, path) => path === "PROJECT_HUB.md" ? "manifest" : Promise.reject(new Error("missing")),
      parseManifest: async () => ({ ...manifest, documents: [manifest.documents[0]] }),
      parseDocument: async () => null,
    }),
    (error) => error.code === "REQUIRED_DOCUMENT_FAILED",
  );
});

test("rejects invalid commit references before reading repository content", async () => {
  let readCalled = false;
  await assert.rejects(
    buildProjectSnapshot({
      repository,
      branch: "main",
      resolveCommit: async () => "main",
      readFile: async () => { readCalled = true; return ""; },
      parseManifest: async () => manifest,
      parseDocument: async () => null,
    }),
    /valid commit SHA/,
  );
  assert.equal(readCalled, false);
});
