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
| `pnpm validate:workspace` | Validate root workspace configuration and required PHMS files |
| `pnpm build` | Run package build tasks through Turborepo |
| `pnpm dev` | Run package development tasks |
| `pnpm typecheck` | Run package typecheck tasks |
| `pnpm test` | Run package test tasks |

A command may have no package tasks to execute while the workspace is still a foundation. Add a task to a package when that package is introduced; do not add fake placeholder scripts merely to make the command appear active.

## Adding a workspace package

1. Create a directory under `apps/` or `packages/`.
2. Add a valid `package.json` with a unique package name.
3. Add only the scripts and dependencies the package actually needs.
4. Add tests for behaviour and security boundaries.
5. Run the workspace validator and relevant Turborepo tasks.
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

## CI expectations

Pull requests targeting `main` and pushes to `main` run workspace validation and PHMS validation. The PHMS check uses the published reusable validator at the pinned `v0.1.0` tag.

As packages are added, CI should run their real build, typecheck, and test tasks. Required branch protection should depend on one stable aggregate check, not individual component jobs.
