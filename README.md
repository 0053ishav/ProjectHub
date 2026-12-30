# Project Hub

A centralized dashboard for exploring and managing PHMS-compatible projects.

## Architecture

Project Hub is a pnpm and Turborepo monorepo.

- `apps/` � User-facing applications.
- `packages/` � Shared libraries and business logic.
- `docs/` � Architecture and technical documentation.

## Principles

- Git repositories remain the source of truth.
- PHMS defines project documentation standards.
- Applications consume shared packages.
- The web application is not the owner of business logic.

## Development

Install dependencies:

```bash
pnpm install
```

Run workspace tasks:

```bash
pnpm build
pnpm lint
pnpm typecheck
pnpm test
```