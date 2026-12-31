---
phms_version: "0.1"
type: "custom"
title: "Project Hub Overview"
status: "active"
updated_at: "2026-12-31"
---

# Project Hub

A centralized dashboard for exploring and managing PHMS-compatible projects.

Project Hub is designed as a monorepo so that user-facing applications can share project discovery, PHMS integration, and domain logic without making the web application the owner of those capabilities.

## Repository layout

| Path | Responsibility |
| --- | --- |
| `apps/web/` | Next.js App Router web application |
| `packages/` | Reusable libraries shared by applications |
| `docs/` | Architecture, decisions, and development guidance |
| `.github/workflows/` | Continuous integration |

The initial Next.js application lives in `apps/web`. It provides Supabase-backed GitHub sign-in, GitHub App installation verification, repository selection, PHMS snapshot discovery, and a project dashboard. The shared packages provide the underlying discovery capabilities:

- `@project-hub/core`: repository identity and immutable project snapshot orchestration.
- `@project-hub/phms`: PHMS 0.1 YAML/frontmatter and structured-block parsing and validation.
- `@project-hub/github`: commit-pinned, read-only GitHub Contents API adapter.

The packages remain UI-independent. Add further packages only when a real responsibility and consumer exist.

## Principles

- PHMS 0.1 is mandatory for project documentation in this repository.
- The root `PROJECT_HUB.md` manifest is the authoritative registry of project documents.
- Git repositories remain the source of truth for project documentation and project state.
- Applications depend on shared packages, not the other way around.
- Project content is untrusted input: render Markdown safely, sanitize or disable raw HTML, and never execute repository-provided scripts or MDX.
- Unknown PHMS document types must remain safely viewable as generic Markdown where possible.
- Do not duplicate GitHub Issues or Projects as a competing task database.

## Requirements

- Node.js 22 or newer
- pnpm 10.0.0 (pinned through the root `packageManager` field)

## Getting started

```powershell
corepack enable
pnpm install --frozen-lockfile
```

## Workspace commands

```powershell
pnpm build
pnpm dev
pnpm typecheck
pnpm test
```

Build, development, typecheck, and test tasks are orchestrated by Turborepo. The core, PHMS, and GitHub packages define their own tests and typecheck tasks; the web app defines build and typecheck tasks.

See [Development](docs/DEVELOPMENT.md) and [Architecture](docs/ARCHITECTURE.md).
