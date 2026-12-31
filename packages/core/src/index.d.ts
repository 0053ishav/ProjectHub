import type { GitHubReadAdapter } from "@project-hub/github";
export interface NormalizedRepository {
  repositoryId: number; owner: string; name: string; fullName: string; defaultBranch: string; url: string;
}
export interface ProjectSnapshot {
  repository: NormalizedRepository;
  branch: string;
  commitSha: string;
  project: { id: string; name: string; description?: string; status?: string; [key: string]: unknown };
  phmsVersion: string;
  documents: Array<{
    id: string; type: string; title: string; path: string; section: string | null; required: boolean;
    content?: string;
    parsed: { frontmatter: Record<string, unknown> | null; body: string; structuredBlocks: Array<{type:string;data:Record<string,unknown>}>; warnings: Array<{code:string;message:string}> } | null;
    status: "loaded" | "unavailable";
  }>;
  warnings: Array<Record<string, unknown>>;
  fetchedAt: string;
}
export function normalizeRepository(input: {repositoryId:number;owner:string;name:string;defaultBranch:string}): Readonly<NormalizedRepository>;
export function parseGitHubRepositoryUrl(value: string): Readonly<{owner:string;name:string}> | null;
export function validateDocumentPath(path: string): {valid:boolean;path?:string;reason?:string};
export function validateManifestShape(manifest: unknown): {valid:boolean;errors:string[]};
export function buildProjectSnapshot(input: {
  repository: NormalizedRepository; branch: string;
  resolveCommit(repository: NormalizedRepository, branch: string): Promise<string>;
  readFile(repository: NormalizedRepository, path: string, commitSha: string): Promise<string>;
  parseManifest(markdown: string): unknown;
  parseDocument(markdown: string, descriptor: Record<string, unknown>): unknown;
  now?: () => string;
}): Promise<ProjectSnapshot>;
export function discoverProject(input: {repository:NormalizedRepository;branch:string;github:GitHubReadAdapter;now?:()=>string}): Promise<ProjectSnapshot>;
