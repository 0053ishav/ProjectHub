import test from "node:test";
import assert from "node:assert/strict";
import { createGitHubReadAdapter } from "@project-hub/github";
import { discoverProject, normalizeRepository } from "../src/index.js";

const repository = normalizeRepository({
  repositoryId: 99,
  owner: "example",
  name: "sample",
  defaultBranch: "main",
});
const commitSha = "b".repeat(40);

const manifest = [
  "---",
  'phms_version: "0.1"',
  "project:",
  '  id: "sample-project"',
  '  name: "Sample Project"',
  '  description: "Integration fixture."',
  '  status: "active"',
  "documents:",
  "  - id: roadmap",
  "    type: roadmap",
  '    title: "Roadmap"',
  "    path: docs/ROADMAP.md",
  "  - id: notes",
  "    type: custom",
  '    title: "Notes"',
  "    path: docs/NOTES.md",
  "    required: false",
  "---",
  "# Sample",
].join("\n");

const roadmap = [
  "---",
  'phms_version: "0.1"',
  'type: "roadmap"',
  'title: "Roadmap"',
  "---",
  "~~~yaml phms:roadmap",
  'phms_version: "0.1"',
  "phases:",
  "  - id: foundation",
  '    title: "Foundation"',
  "    status: completed",
  "~~~",
].join("\n");

test("discovers a PHMS project using the concrete GitHub and PHMS adapters", async () => {
  const requestedContentPaths = [];
  const tree = {
    truncated: false,
    tree: [
      { path: "PROJECT_HUB.md", mode: "100644", type: "blob", size: Buffer.byteLength(manifest) },
      { path: "docs", mode: "040000", type: "tree" },
      { path: "docs/ROADMAP.md", mode: "100644", type: "blob", size: Buffer.byteLength(roadmap) },
    ],
  };

  const fetchImpl = async (url) => {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith("/commits/main")) {
      return Response.json({ sha: commitSha });
    }
    if (parsed.pathname.endsWith("/git/trees/" + commitSha)) {
      return Response.json(tree);
    }
    if (parsed.pathname.endsWith("/contents/PROJECT_HUB.md")) {
      requestedContentPaths.push({ path: "PROJECT_HUB.md", ref: parsed.searchParams.get("ref") });
      return Response.json({
        type: "file",
        encoding: "base64",
        size: Buffer.byteLength(manifest),
        content: Buffer.from(manifest).toString("base64"),
      });
    }
    if (parsed.pathname.endsWith("/contents/docs/ROADMAP.md")) {
      requestedContentPaths.push({ path: "docs/ROADMAP.md", ref: parsed.searchParams.get("ref") });
      return Response.json({
        type: "file",
        encoding: "base64",
        size: Buffer.byteLength(roadmap),
        content: Buffer.from(roadmap).toString("base64"),
      });
    }
    return Response.json({ message: "Not Found" }, { status: 404 });
  };

  const github = createGitHubReadAdapter({
    tokenProvider: async () => "test-installation-token",
    fetchImpl,
  });

  const snapshot = await discoverProject({
    repository,
    branch: "main",
    github,
    now: () => "2026-12-31T00:00:00.000Z",
  });

  assert.equal(snapshot.project.id, "sample-project");
  assert.equal(snapshot.commitSha, commitSha);
  assert.equal(snapshot.documents[0].parsed.structuredBlocks[0].data.phases[0].status, "completed");
  assert.equal(snapshot.documents[1].status, "unavailable");
  assert.ok(requestedContentPaths.every((item) => item.ref === commitSha));
  assert.deepEqual(requestedContentPaths.map((item) => item.path), ["PROJECT_HUB.md", "docs/ROADMAP.md"]);
});
