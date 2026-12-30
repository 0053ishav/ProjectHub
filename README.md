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
| `apps/` | User-facing applications (for example, the future web app) |
| `packages/` | Reusable libraries shared by applications |
| `docs/` | Architecture, decisions, and development guidance |
| `.github/workflows/` | Continuous integration |

The first shared package, `@project-hub/core`, contains UI-independent repository identity, manifest safety checks, and immutable project snapshot orchestration. GitHub transport and PHMS parsing are injected through explicit adapters.\n\nOnly create a workspace package when it has a defined responsibility and a real consumer. Empty placeholder packages are intentionally not committed.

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

Build, development, typecheck, and test tasks are orchestrated by Turborepo. Individual workspace packages will define the tasks they support as they are introduced.

See [Development](docs/DEVELOPMENT.md) and [Architecture](docs/ARCHITECTURE.md).
