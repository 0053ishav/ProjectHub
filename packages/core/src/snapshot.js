import { validateManifestShape } from "./manifest.js";

const COMMIT_SHA = /^[a-f0-9]{40}$/i;

export async function buildProjectSnapshot({
  repository,
  branch,
  resolveCommit,
  readFile,
  parseManifest,
  parseDocument,
  now = () => new Date().toISOString(),
}) {
  if (!repository || !Number.isSafeInteger(repository.repositoryId)) {
    throw new TypeError("A normalized repository identity is required.");
  }
  if (typeof branch !== "string" || !branch) throw new TypeError("A branch is required.");
  for (const [name, fn] of Object.entries({ resolveCommit, readFile, parseManifest, parseDocument })) {
    if (typeof fn !== "function") throw new TypeError(`${name} must be a function.`);
  }

  const commitSha = await resolveCommit(repository, branch);
  if (typeof commitSha !== "string" || !COMMIT_SHA.test(commitSha)) {
    throw new Error("GitHub did not return a valid commit SHA.");
  }

  const manifestContent = await readFile(repository, "PROJECT_HUB.md", commitSha);
  if (typeof manifestContent !== "string") throw new Error("Manifest content must be UTF-8 text.");
  const manifest = await parseManifest(manifestContent);
  const validation = validateManifestShape(manifest);
  if (!validation.valid) {
    const error = new Error("Project manifest failed runtime validation.");
    error.code = "INVALID_MANIFEST";
    error.details = validation.errors;
    throw error;
  }

  const documents = [];
  const warnings = [];
  for (const descriptor of manifest.documents) {
    try {
      const content = await readFile(repository, descriptor.path, commitSha);
      if (typeof content !== "string") throw new Error("Document content must be UTF-8 text.");
      const parsed = await parseDocument(content, descriptor);
      documents.push(Object.freeze({
        id: descriptor.id,
        type: descriptor.type,
        title: descriptor.title,
        path: descriptor.path,
        section: descriptor.section ?? null,
        required: descriptor.required !== false,
        content,
        parsed,
        status: "loaded",
      }));
    } catch (cause) {
      const issue = {
        documentId: descriptor.id,
        path: descriptor.path,
        required: descriptor.required !== false,
        message: cause instanceof Error ? cause.message : "Document could not be loaded.",
      };
      if (issue.required) {
        const error = new Error(`Required document could not be loaded: ${descriptor.path}`);
        error.code = "REQUIRED_DOCUMENT_FAILED";
        error.details = issue;
        throw error;
      }
      warnings.push(issue);
      documents.push(Object.freeze({
        id: descriptor.id,
        type: descriptor.type,
        title: descriptor.title,
        path: descriptor.path,
        section: descriptor.section ?? null,
        required: false,
        parsed: null,
        status: "unavailable",
      }));
    }
  }

  return Object.freeze({
    repository: Object.freeze({ ...repository }),
    branch,
    commitSha,
    project: Object.freeze({ ...manifest.project }),
    phmsVersion: manifest.phms_version,
    documents: Object.freeze(documents),
    warnings: Object.freeze(warnings),
    fetchedAt: now(),
  });
}
