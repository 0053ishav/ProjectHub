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

## Repository connection and discovery

### Supported repositories

The first release should support both public and private GitHub repositories. Public repositories can be read without a user connection. Private repositories require an authenticated GitHub user and access granted by that user. A repository must never become visible merely because another Project Hub user connected it.

GitHub is the initial and only source provider. Keep provider-specific API calls behind an adapter so another provider can be added later without changing PHMS parsing or the domain model.

### Authentication model

Use GitHub's user-authorized GitHub App flow for authenticated access rather than collecting personal access tokens. The GitHub App should request the minimum permissions needed for the initial read-only experience:

- Repository metadata: read.
- Contents: read.
- Issues and pull requests: read only when the user enables the GitHub activity view.

Do not request write permissions for the initial release. Do not persist long-lived user access tokens in browser storage. Store credentials server-side using the deployment platform's supported secret storage, encrypt persisted tokens, and use short-lived installation or user access tokens where the GitHub App flow supports them. Never log tokens or return them to client components.

The app must respect GitHub's authorization boundary on every request. A connected account is not a blanket grant to every repository the account can access: the user selects which repositories Project Hub may use, and the server verifies access before reading each one. Disconnecting GitHub revokes or deletes stored credentials and makes private repository data inaccessible.

### Adding a project

The user chooses **Add project**, authorizes GitHub if necessary, and selects a repository from the repositories available to that authenticated account. Public repository URLs may also be added directly.

Project Hub then:

1. Resolves the selected repository and its default branch through GitHub.
2. Reads `PROJECT_HUB.md` from the default branch.
3. Validates the manifest against the supported PHMS contract and security limits.
4. Reads only documents registered by that manifest.
5. Validates document metadata and supported structured blocks.
6. Stores a project connection record containing the provider, repository identity, selected ref policy, and last successfully processed commit.
7. Displays the project only after the manifest and required registered documents have been processed successfully.

A repository without a valid root manifest is not a PHMS project and must not be silently added as one. Show a useful validation error and allow the user to retry after fixing the repository.

### Repository identity and branch policy

Identify a GitHub repository by its immutable numeric repository ID, not only by owner/name, because repositories can be renamed or transferred. Keep owner/name as display and URL fields. The default branch is the initial tracking ref. The user may later choose a different branch, but a connection tracks one explicit branch at a time.

Resolve the branch to a commit SHA before reading content. Read the manifest and all registered files from the same commit SHA, not from a moving branch name, so one project view cannot combine files from different revisions. Record the commit SHA and retrieval timestamp with the processed snapshot.

### Read pipeline

Keep the pipeline deterministic and split into independently testable stages:

```text
GitHub repository selection
        |
        v
Repository access check
        |
        v
Resolve branch -> commit SHA
        |
        v
Read PROJECT_HUB.md at that SHA
        |
        v
Validate manifest and registered paths
        |
        v
Read registered documents at the same SHA
        |
        v
Validate metadata and PHMS structured blocks
        |
        v
Normalize project snapshot
        |
        v
Render safe document and project views
```

The GitHub adapter owns authentication, API pagination, rate-limit handling, and fetching immutable repository content. The PHMS integration owns manifest and document validation, parsing, and normalization. The application owns user sessions, project selection, and presentation. Keep these responsibilities separate.

Only paths explicitly registered in the manifest may be fetched. Apply PHMS path-safety rules before making content requests. Enforce file-size, encoding, and structured-data limits before parsing. A required document failure makes the snapshot invalid; an optional document failure should be surfaced as a warning and must not be silently represented as successfully loaded.

### Normalized project snapshot

The normalized snapshot is a derived, read-only representation. It should include:

- Immutable repository ID, owner/name, selected branch, and resolved commit SHA.
- Parsed project identity and manifest metadata.
- Registered document descriptors and their processing outcomes.
- Validated document metadata and parsed supported PHMS blocks.
- Warnings and errors associated with specific paths.
- Snapshot creation time and source commit.

Do not store a second editable copy of Markdown as canonical project data. Raw content may be cached for rendering, but every cached item must be associated with its repository, commit SHA, path, and content hash. A new snapshot replaces the previous successful snapshot only after the complete required read and validation pipeline succeeds. Failed refreshes must preserve the last successful snapshot while clearly marking it stale and showing the refresh error.

## Caching and refresh

Use commit SHA as the primary cache version. If the selected branch still resolves to the cached SHA, the existing snapshot is current and no document refetch is needed. If the SHA changes, build a new snapshot from that SHA. Never merge files fetched from different SHAs into one snapshot.

Refresh should be triggered by:

- An explicit user refresh.
- A scheduled background check with a conservative interval.
- A verified GitHub webhook notification, when webhook support is implemented.

Webhooks are an optimization, not the only refresh mechanism. Verify webhook signatures and treat payloads as untrusted hints; resolve the branch and commit through GitHub before fetching content. Coalesce duplicate refresh requests per repository and branch. Respect GitHub rate limits and retry transient failures with bounded backoff. Do not retry authorization failures indefinitely.

For private repositories, cache access is conditional on the user's current authorization. On disconnect, access revocation, or failed authorization, stop serving private content to that user and remove or invalidate cached private data according to the retention policy. Shared caches must not leak private repository content across users or authorization contexts.

## GitHub activity integration

GitHub Issues and pull requests remain the source of truth for execution work. Project Hub may display read-only activity and link users to GitHub. It must not create a parallel task database or infer task status from project documentation. Request the additional read permission only when the user enables this view.

## Rendering and untrusted content

Treat every repository manifest, Markdown document, YAML block, and remote API response as untrusted input.

1. Validate manifest fields, registered paths, document sizes, and supported structured blocks before use.
2. Reject path traversal, unsafe URL schemes, duplicate identifiers, and malformed structured data.
3. Never execute JavaScript, MDX, shell commands, or scripts supplied by project repositories.
4. Sanitize or disable raw HTML in Markdown.
5. Render links with safe URL schemes and external-link protections.
6. Unknown document types should degrade to safe generic Markdown rendering rather than crashing the project view.
7. Render structured PHMS blocks only after validation; invalid blocks should produce a visible diagnostic and must not be partially trusted.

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
- Support public and private GitHub repositories in the first release.
- Use a GitHub App with user authorization and read-only permissions for the initial experience.
- Track one explicit branch per project connection and read all content from one resolved commit SHA.
- Treat normalized project snapshots as derived, read-only data; GitHub remains authoritative.
- Do not introduce write access to GitHub in the initial release.
