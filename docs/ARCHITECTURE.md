---
phms_version: "0.1"
type: "architecture"
title: "Project Hub Architecture"
status: "draft"
updated_at: "2026-12-31"
---

# Architecture

## Purpose

Project Hub provides a visual interface for exploring multiple PHMS-compatible project repositories. It is a consumer of project data, not the canonical store for that data.

## System boundaries

### Project repositories

Each participating repository owns its own project documentation and project-specific information. A PHMS-compatible repository exposes a root `PROJECT_HUB.md` manifest that identifies the project and registers its documents.

The manifest is the registry. Project Hub must not guess document paths or infer structured state from prose, headings, or unchecked/checked Markdown lists.

### PHMS

PHMS defines the document contract, schemas, supported structured blocks, and validation behaviour. Project Hub should track a published PHMS version and consume the specification. It must not silently fork the validator or redefine PHMS semantics.

A future `packages/phms` package should contain only Project Hub-specific integration code that is justified by a concrete use case. It must not be a copied PHMS repository.

### Project Hub

Project Hub discovers repositories, reads their registered manifests and documents, parses supported structures, and presents the results. It does not become a second source of truth for project documentation or task execution.

## Monorepo boundaries

The intended layout is:

- `apps/`: deployable user-facing applications.
- `packages/`: reusable domain logic, adapters, and UI-independent capabilities.
- `docs/`: architecture, decisions, and operating guidance.
- `scripts/`: repository maintenance and validation.

Potential future packages such as a PHMS integration layer or shared domain core are not created until their APIs and consumers are understood.

## Dependency direction

The intended dependency direction is:

```text
Applications  ->  Shared packages  ->  External contracts/adapters
```

Shared packages must not import from applications. Domain logic should not depend on a particular UI framework. Keep GitHub API access behind a narrow adapter so that parsing and domain logic can be tested without live network calls.

## Data and security principles

1. Treat every repository manifest, Markdown document, YAML block, and remote API response as untrusted input.
2. Validate manifest fields, registered paths, document sizes, and supported structured blocks before use.
3. Reject path traversal, unsafe URL schemes, duplicate identifiers, and malformed structured data.
4. Never execute JavaScript, MDX, shell commands, or scripts supplied by project repositories.
5. Sanitize or disable raw HTML in Markdown.
6. Do not place GitHub credentials or other secrets in project manifests, browser bundles, or logs.
7. Use least-privilege GitHub permissions and keep server-side credentials server-side.
8. Unknown document types should degrade to safe generic Markdown rendering rather than crashing the project view.

## Source-of-truth policy

| Information | Source of truth |
| --- | --- |
| Project identity and registered documents | Project repository's `PROJECT_HUB.md` |
| PRD, strategy, roadmap narrative, architecture | Project repository documentation |
| Structured roadmap and milestone state | PHMS-defined blocks in project documentation |
| Issues, pull requests, execution tasks | GitHub |
| PHMS document contract | Published PHMS specification |
| Presentation and derived views | Project Hub (derived, not canonical) |

Project Hub may cache remote content for performance, but cached data must be traceable to its source and must not silently become authoritative.

## Architectural decisions

- Use pnpm workspaces and Turborepo for the monorepo.
- Keep the web application optional until shared contracts and core responsibilities are clear.
- Avoid placeholder packages with no implementation or consumer.
- Prefer small, testable modules and explicit interfaces over a large application-owned service layer.
- Require PHMS 0.1 metadata and manifest registration for every maintained project document.
