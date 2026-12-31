---
phms_version: "0.1"
type: "architecture"
title: "Project Hub Architecture"
status: "draft"
updated_at: "2026-12-31"
---

# Architecture

## Purpose

Project Hub is a multi-repository dashboard for discovering and exploring PHMS-compatible projects. It provides a safe, derived view of project documentation and selected GitHub activity. Project repositories remain the source of truth.

The first release supports both public and private GitHub repositories through an explicit GitHub App installation and read-only access.

## Product shape

The first deployable application is a web application. The monorepo keeps deployable applications separate from reusable domain capabilities.

Current and planned workspace responsibilities:

- `apps/web` (initial implementation): Next.js 16 App Router application, Supabase cookie sessions, GitHub App installation flow, repository selection, PHMS snapshot discovery, and the dashboard.
- `packages/core` (implemented): framework-independent repository identity and commit-pinned project snapshot use cases. It composes the PHMS parser and GitHub read adapter.
- `packages/github` (GitHub adapters implemented): GitHub App authorization primitives, installation-token creation, installation/repository discovery, commit resolution, and read-only repository file access. It verifies Git tree modes before reading files so symlinks and non-regular paths are rejected.
- `packages/phms` (initial PHMS 0.1 parser implemented): YAML/frontmatter parsing, manifest and typed-block validation, and roadmap/milestone extraction.
- `packages/markdown`: safe Markdown processing and rendering policy.

Create these packages when the first vertical slice needs them; do not create empty placeholders. UI components may initially live in the web app until a second consumer justifies extraction.

## System context and request flow

```text
Browser
  |
  | HTTPS, authenticated session
  v
Next.js web application (server)
  |
  +---- Session and authorization
  |
  +---- Application use cases
           |
           +---- GitHub adapter
           |       |
           |       +---- GitHub App installation
           |       +---- GitHub REST / GraphQL APIs
           |
           +---- PHMS integration
           |       |
           |       +---- Manifest validation
           |       +---- Registered document loading
           |       +---- Structured block parsing
           |
           +---- Cache / persistence
  |
  v
Safe, derived view returned to browser
```

Repository discovery flow:

1. A user signs in using GitHub.
2. The user installs or authorizes the Project Hub GitHub App for a personal account or organization and selects the repositories the App may access.
3. Project Hub obtains the user's authorized installations and repositories from GitHub. It does not accept arbitrary repository URLs as proof of access.
4. The user selects one or more repositories from the accessible repository list.
5. The server reads the repository's root `PROJECT_HUB.md` at a specific branch/ref and commit.
6. The PHMS integration parses and validates the manifest, then reads only the document paths registered in that manifest.
7. Each registered document is size-limited, decoded as UTF-8, parsed according to its declared type, and transformed into a normalized domain model.
8. The UI renders the normalized result. Unsupported document types fall back to safe generic Markdown.

A repository without a valid manifest is not treated as a PHMS project. Show a useful discovery/validation error instead of guessing paths.

## GitHub authentication and authorization

Use a GitHub App rather than collecting personal access tokens.

- Use Supabase Auth with GitHub as the identity provider to establish the user's Project Hub session. The GitHub App's OAuth client ID/secret are configured in Supabase Auth; the OAuth callback returns to Supabase, which redirects to the web app's `/auth/callback` route. Separately, users install the GitHub App through its installation URL. The web app validates a one-time state cookie on the App setup callback, verifies the installation using an App JWT, and stores the installation-to-user relationship. Do not persist the temporary installation token.
- Use GitHub App installations to grant repository access. Support personal and organization installations.
- Request the minimum permissions needed for the MVP: repository metadata read and repository contents read. Add read-only Issues and Pull Requests permissions only when the corresponding views are implemented.
- Ask the user to select repositories explicitly. Installation access is not equivalent to user selection inside Project Hub.
- Check the current user's authorization and the installation's repository access on every server-side operation. The dashboard and project detail routes re-verify installation access with GitHub before reading cached snapshots, so revoked private access cannot continue through the cache. Never trust repository IDs, owner/name pairs, refs, or cached permissions supplied by the browser.
- Keep App private keys, authorization tokens, and installation tokens on the server. Never expose them to client bundles, HTML, logs, or analytics.
- Use short-lived installation access tokens and request only the repository scope needed for each operation. The adapter requests only `contents: read` and `metadata: read`, and can scope a token to explicit repository IDs.
- Handle revoked installations, removed repositories, expired sessions, and permission changes by invalidating access and prompting the user to reconnect.
- Do not use a shared broad-scope token as a fallback.

Public repositories use the same connection and authorization model in v1. This keeps discovery and access rules consistent and avoids a separate unauthenticated code path.

## Repository and document model

The domain model should distinguish:

- User: authenticated GitHub identity.
- Installation: GitHub App installation authorized by a user or organization.
- Repository: GitHub repository identity, visibility, default branch, and installation relationship.
- Project: PHMS project metadata read from a repository manifest.
- Document registration: manifest-defined ID, type, title, path, section, and required flag.
- Document snapshot: content and parsed result tied to repository, ref, commit SHA, and content hash.
- Validation issue: structured error or warning with a safe display message and source location when available.

GitHub repository identity is the stable repository ID, not only owner/name. Owner/name can change after a rename or transfer. Persist the current full name for display and API calls.

The manifest is the only source of the registered document list. Never scan a repository for Markdown files and silently add them to a project.

## PHMS integration

PHMS is the contract owner. Project Hub consumes a pinned PHMS version and must not invent alternate semantics.

- Parse YAML with a safe parser. Reject duplicate keys, unsupported YAML features, excessive nesting, oversized input, and malformed frontmatter.
- Validate the manifest and registered document metadata against the schemas for the pinned PHMS version.
- Resolve paths as normalized repository-relative paths. Reject absolute paths, traversal segments, backslashes, symlink escapes, and paths outside the repository tree.
- Fetch only registered paths, using the same commit/ref as the manifest to avoid mixed-revision snapshots.
- Validate typed frontmatter and supported structured roadmap/milestone blocks according to PHMS.
- Preserve unknown document types as generic documents; do not fail the entire project because a type is not yet visualized.
- Keep validation separate from presentation. A document can be valid even when the UI has only a generic renderer for its type.
- Include the PHMS version and source commit in parsed snapshots so the result is reproducible.

The PHMS TypeScript integration consumes versioned schema rules sourced from PHMS v0.1.0 and keeps the Python validator as the reference implementation in CI. Keep the schema snapshot aligned with the pinned PHMS release and add conformance fixtures whenever that contract changes.

## Markdown and untrusted content

All repository content is untrusted, including manifests, YAML, Markdown, links, images, and GitHub API responses.

- Never execute repository-provided JavaScript, MDX, scripts, or commands.
- Disable raw HTML in Markdown, or sanitize it with a strict allowlist before rendering.
- Do not render arbitrary iframe, object, embed, or script elements.
- Validate URL schemes. Allow only explicitly supported safe schemes such as HTTPS and mailto; reject javascript, data, and unknown schemes for links.
- Treat external images as untrusted remote content. Do not proxy them through privileged internal services without a separate security review.
- Escape code and text content. Avoid unsafe HTML insertion APIs.
- Apply input size, nesting, and rendering limits to prevent resource exhaustion.
- Never let document content influence server-side tool execution, authorization, or application configuration.

## Persistence, caching, and consistency

Supabase PostgreSQL is the persistence layer for GitHub installation references, selected repositories, and normalized project snapshots. The initial schema lives in `supabase/migrations/20261231070514_initial_project_hub_persistence.sql`.

The schema has three user-owned tables:

- `github_installations`: the GitHub App installation ID, account identity/type, repository-selection mode, and suspension timestamp. It is scoped to the owning Supabase Auth user.
- `selected_repositories`: the immutable GitHub repository ID plus current owner/name, visibility, default branch, and the installation through which it is accessible.
- `project_snapshots`: a normalized snapshot tied to a selected repository, branch, full commit SHA, PHMS version, content hash, and fetch/staleness timestamps.

All three tables have Row Level Security enabled. Authenticated users receive SELECT access only, with policies requiring `auth.uid() = user_id`. Mutations are server-only and use a server-held Supabase secret/service-role credential; never expose it through a `NEXT_PUBLIC_` variable. No GitHub user token, installation token, App private key, or Supabase secret is stored in these application tables. GitHub access tokens remain short-lived server-side values.

Cache repository metadata, manifests, and document snapshots by repository ID, commit SHA, and path. A cache entry must record its source ref, commit SHA, content hash, PHMS version, and fetch time.

- Resolve a branch to a commit SHA before building a project snapshot.
- Fetch the manifest and all registered documents from that same commit.
- Use conditional requests and GitHub ETags where available.
- Refresh on user request and on a configurable freshness policy; do not poll every repository continuously in the MVP.
- Invalidate or re-check access when installation/repository permissions change.
- Never serve cached private content to a user who no longer has access.
- Display the source branch and commit for traceability.
- Treat a failed refresh as stale data, not as proof that the cached data is current. Make staleness visible.

The first release does not require real-time synchronization or webhook-driven refresh. Add GitHub webhooks when usage demonstrates the need.

## Application boundaries

The web app owns routing, UI composition, and HTTP/session concerns. Domain and parsing packages must not depend on Next.js or React.

The GitHub adapter owns GitHub API details and returns typed responses. It must not parse PHMS documents or make UI decisions.

The PHMS integration owns manifest and document contract parsing. It must not call GitHub directly; it receives content through an interface.

The core package owns use cases and domain types, and depends on interfaces rather than concrete storage or GitHub clients.

Dependency direction:

```text
apps/web
  -> packages/core
  -> packages/github (adapter)
  -> packages/phms
  -> packages/markdown

packages/core
  -> domain interfaces and types

Adapters implement interfaces; domain logic does not import application code.
```

## Deployment and operations

- Deploy the web application to a server-capable hosting platform. GitHub App credentials and session secrets must be configured as server-side environment secrets.
- Use a managed PostgreSQL-compatible database for durable user, installation, repository-selection, and cache metadata.
- Use HTTPS only, Supabase SSR cookie-based sessions, CSRF protection for state-changing requests, one-time state validation for the GitHub App setup callback, and strict redirect URI validation. Follow Supabase SSR's cookie requirements rather than forcing HttpOnly on cookies that the browser client must refresh.
- Apply per-user and per-installation rate limits in addition to GitHub's own API limits.
- Record operational errors and request correlation IDs, but never log tokens, private keys, or private document contents.
- Separate development, preview, and production GitHub App credentials and callback URLs.

## MVP scope

The MVP includes:

1. GitHub sign-in and GitHub App installation/authorization.
2. Public and private repository discovery for repositories the installation can access.
3. Explicit repository selection and a saved project list.
4. PHMS manifest validation and registered document loading at a consistent commit.
5. A project overview and safe generic Markdown document viewer.
6. Visual views for PHMS roadmap and milestones blocks when present.
7. Clear validation, permission, missing-file, and refresh states.

The MVP is read-only. It does not create, edit, or delete repository content, issues, pull requests, or GitHub Projects.

## Deferred capabilities

- GitHub Issues, pull requests, and Projects dashboards.
- Editing or committing documents from Project Hub.
- Real-time webhook synchronization.
- Multi-provider repository support.
- Team roles and fine-grained sharing inside Project Hub beyond GitHub's authorization model.
- Offline access and background synchronization.
- Plugin or user-supplied code execution.

## Architecture decisions

- GitHub is the only repository provider in the MVP.
- Public and private repositories are supported through GitHub App installations.
- GitHub App permissions are read-only for the MVP.
- The web app uses Next.js and TypeScript; domain logic stays framework-independent.
- PostgreSQL-compatible persistence stores application metadata and cache metadata, not credentials.
- Project Hub reads only manifest-registered documents at one immutable commit.
- PHMS semantics are version-pinned and conformance-tested.
- Repository content is always treated as untrusted input.
