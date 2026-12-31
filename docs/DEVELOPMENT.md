---
phms_version: "0.1"
type: "custom"
title: "Development Guide"
status: "draft"
updated_at: "2026-12-31"
---

# Development

## Requirements

- Node.js 22 or newer
- pnpm 10.0.0, as declared in the root `package.json`
- Git

## Windows PowerShell setup

From the repository root:

```powershell
corepack enable
pnpm install --frozen-lockfile
```

If Corepack is unavailable, install the pinned pnpm release using npm:

```powershell
npm install --global pnpm@10.0.0
```

Check tool versions:

```powershell
node --version
pnpm --version
```

## Commands

| Command | Purpose |
| --- | --- |
| `pnpm install --frozen-lockfile` | Install exactly from the committed lockfile |
| `pnpm build` | Run package build tasks through Turborepo |
| `pnpm dev` | Run package development tasks |
| `pnpm typecheck` | Run package typecheck tasks |
| `pnpm test` | Run package test tasks |

Workspace checks currently cover `@project-hub/core`, `@project-hub/phms`, and `@project-hub/github`. Run an individual package with `pnpm --filter @project-hub/<name> test` or `pnpm --filter @project-hub/<name> typecheck`.

## Adding a workspace package

1. Create a directory under `apps/` or `packages/`.
2. Add a valid `package.json` with a unique package name.
3. Add only the scripts and dependencies the package actually needs.
4. Add tests for behaviour and security boundaries.
5. Run the relevant Turborepo tasks.
6. Commit the updated `pnpm-lock.yaml`.

Use workspace protocol dependencies (for example, `workspace:*`) for internal package references.

## Documentation requirements

PHMS 0.1 is mandatory for maintained project documentation:

1. Keep the root `PROJECT_HUB.md` manifest present and valid.
2. Register every maintained Markdown document in the manifest with a unique ID, type, title, and repository-relative path.
3. Add PHMS document frontmatter to every registered document.
4. Keep the document frontmatter `type` aligned with the manifest entry.
5. Use PHMS structured blocks for roadmap and milestone data; never make the application infer state from prose or checklists.
6. Update `updated_at` when a document is substantively changed.
7. Run PHMS validation before opening or updating a pull request.

Do not invent a new metadata format or bypass PHMS for convenience.

## Core adapter boundaries

- Keep the PHMS schema snapshots aligned with the pinned PHMS 0.1.0 release. The PHMS package tests against the published sample-project fixtures.
- `createGitHubAppAuthAdapter` exchanges GitHub user authorization codes, reads the authenticated user, lists authorized App installations and installation repositories, and creates short-lived installation tokens using an App JWT.
- Installation tokens request only `contents: read` and `metadata: read`; pass explicit repository IDs when a narrower token is needed.
- The adapter never persists credentials. Keep App credentials, user access tokens, and installation tokens server-side. OAuth state verification, secure session storage, and user-to-installation authorization belong to the web application.
- Resolve a branch once, then read the manifest and every registered document at that immutable commit SHA.
- Verify Git tree entries before reading file contents. Reject symbolic links, non-regular files, truncated trees, unsafe paths, oversized files, and invalid UTF-8.
- Keep GitHub transport separate from PHMS parsing. Compose the two through `discoverProject` in `@project-hub/core`.

## CI expectations

Pull requests targeting `main` and pushes to `main` run a frozen-lockfile dependency installation and PHMS validation. The PHMS check uses the published reusable validator at the pinned `v0.1.0` tag.

CI runs tests and syntax checks for the core, PHMS, and GitHub packages, including GitHub App JWT signing, OAuth code exchange, installation token scoping, pagination, and API error classification, plus the published PHMS documentation validator. Required branch protection should depend on one stable aggregate check, not individual component jobs.


## Supabase persistence

The hosted Supabase project is `project-hub` in the Mumbai region. Its schema is versioned in `supabase/migrations/`; the initial migration creates the installation, selected-repository, and project-snapshot tables.

- Keep migration SQL committed with the application changes that depend on it.
- Enable RLS on every exposed application table.
- User-facing database access is read-only and scoped by `auth.uid()`.
- Perform writes only in trusted server code with a server-only Supabase secret/service-role key. Never prefix that key with `NEXT_PUBLIC_`.
- Do not persist GitHub user access tokens, installation tokens, or App private keys in these tables.
- After schema changes, inspect table definitions, verify RLS and grants, and run Supabase security advisors.
