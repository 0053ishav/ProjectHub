import { buildProjectSnapshot } from "./snapshot.js";
import { parsePhmsManifest, parsePhmsDocument } from "@project-hub/phms";

export async function discoverProject({
  repository,
  branch,
  github,
  now = () => new Date().toISOString(),
}) {
  if (!github || typeof github.resolveCommit !== "function" || typeof github.readFile !== "function") {
    throw new TypeError("A GitHub read adapter is required.");
  }

  return buildProjectSnapshot({
    repository,
    branch,
    resolveCommit: github.resolveCommit,
    readFile: github.readFile,
    parseManifest: parsePhmsManifest,
    parseDocument: parsePhmsDocument,
    now,
  });
}
