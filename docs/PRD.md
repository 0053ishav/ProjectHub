---
phms_version: "0.1"
type: "prd"
title: "Project Hub Product Requirements"
status: "draft"
updated_at: "2027-01-01"
---

# Product Requirements

## Product vision

Project Hub is a single place to explore multiple projects whose repositories follow the Project Hub Metadata Standard (PHMS). It turns repository-owned project documentation into a consistent, navigable dashboard without replacing GitHub or creating a second source of truth.

## Problem

Project information is spread across separate repositories and Markdown files. Reading each project requires opening repositories, locating the right documents, and manually understanding their structure. Generic Markdown viewers do not expose common project structures such as roadmaps and milestones consistently.

Project Hub should make multiple projects discoverable and their registered documentation easy to navigate while preserving repository ownership and GitHub permissions.

## Target users

- A developer or maintainer managing multiple GitHub repositories.
- A project owner who wants a consolidated view of project documentation and progress.
- A collaborator who needs to inspect project documentation without learning each repository's file layout.

## Product principles

1. GitHub repositories remain the source of truth.
2. PHMS defines project metadata and document structure.
3. Users only see repositories they are authorized to access.
4. Project Hub is read-only in the MVP.
5. Structured state comes from PHMS-defined data, never inferred from prose.
6. Unknown document types remain readable through a safe generic Markdown view.
7. Security and traceability are baseline requirements, not later polish.

## MVP goals

- Connect a GitHub account and authorize repository access.
- Discover public and private repositories available through the Project Hub GitHub App.
- Let users select and save repositories as projects in their Project Hub workspace.
- Read and validate each selected repository's root `PROJECT_HUB.md`.
- Load only the documents registered by that manifest.
- Present a consolidated project list, project overview, and document navigation.
- Render generic Markdown safely.
- Present supported PHMS roadmap and milestone blocks as structured views.
- Show validation errors, missing documents, access changes, and data freshness clearly.

## User journeys

### Connect GitHub

1. User opens Project Hub and chooses to sign in with GitHub.
2. Project Hub completes GitHub user authorization and creates a secure session.
3. User installs or authorizes the Project Hub GitHub App for a personal account or organization.
4. User selects repositories that the App may access.
5. Project Hub displays the repositories the current user can access through the installation.

### Add a project

1. User selects a repository from the accessible repository list.
2. Project Hub reads the root `PROJECT_HUB.md` at the repository's default branch.
3. Project Hub validates the manifest and displays project identity and validation state.
4. Project Hub saves the repository selection and source revision metadata.
5. If the manifest is missing or invalid, Project Hub explains the issue and does not add an invalid project as a successful PHMS project.

### Explore a project

1. User opens a project from the project list.
2. Project Hub displays project metadata and registered documents grouped by manifest section.
3. User opens a document.
4. Project Hub renders supported structured blocks where available and safe generic Markdown for the remaining content.
5. The view exposes source repository, branch, and commit information.

### Refresh a project

1. User requests a refresh or the freshness policy triggers a refresh.
2. Project Hub resolves the branch to a commit and loads the manifest and registered files from that same commit.
3. Project Hub replaces the cached snapshot only after a complete successful read and validation.
4. If refresh fails, Project Hub retains the previous snapshot with a visible stale/error state and does not present it as current.

## Functional requirements

### Authentication and repository access

- FR-01: Users can authenticate with GitHub.
- FR-02: Project Hub uses a GitHub App for repository authorization; it does not require users to paste personal access tokens.
- FR-03: The MVP supports public and private repositories accessible through an authorized personal or organization installation.
- FR-04: Users can view and select repositories available to the installation.
- FR-05: Project Hub enforces current user and installation authorization on every private repository read.
- FR-06: Users can disconnect an installation or remove a selected repository.

### Project discovery and documents

- FR-07: A project is discoverable only when its root `PROJECT_HUB.md` exists and passes PHMS manifest validation.
- FR-08: The manifest is the authoritative registry of project documents.
- FR-09: Project Hub reads only registered document paths; it does not scan and infer documents.
- FR-10: Manifest and registered documents in one project snapshot are read from the same commit.
- FR-11: Required missing or invalid documents produce visible validation states. Optional missing documents are reported without silently changing the manifest.
- FR-12: Document navigation uses manifest IDs, titles, types, and sections.
- FR-13: Unknown document types can be opened in a safe generic Markdown viewer.

### Structured project views

- FR-14: Project Hub recognizes PHMS-supported roadmap blocks and displays phases and their explicit statuses.
- FR-15: Project Hub recognizes PHMS-supported milestone blocks and displays milestones and exit criteria.
- FR-16: Project Hub does not infer progress from headings, prose, checkboxes, or GitHub issue counts.

### Refresh and traceability

- FR-17: Project Hub stores cache metadata for repository identity, ref, commit SHA, content hash, PHMS version, and fetch time.
- FR-18: Users can request a refresh.
- FR-19: A failed refresh does not replace the last known good snapshot.
- FR-20: Project views show their source branch and commit and indicate stale data.

### Security

- FR-21: GitHub credentials and App private keys remain server-side.
- FR-22: Repository content is treated as untrusted data and is never executed.
- FR-23: Raw HTML is disabled or strictly sanitized in Markdown.
- FR-24: Unsafe URL schemes and unsafe path references are rejected.
- FR-25: Access revocation and permission changes prevent further private content access and invalidate relevant cache authorization.

## Non-functional requirements

- Security: least-privilege GitHub App permissions, secure sessions, CSRF protection, server-side authorization, and no secret leakage.
- Reliability: partial fetches do not produce a falsely complete snapshot.
- Performance: use caching, conditional requests, and bounded document sizes.
- Observability: expose actionable errors without logging secrets or private document content.
- Maintainability: keep GitHub, PHMS, domain, and rendering responsibilities separated and testable.
- Accessibility: core navigation and document views must be keyboard-accessible and use semantic structure.

## MVP acceptance criteria

The MVP is ready when:

1. A user can sign in with GitHub and authorize a personal or organization GitHub App installation.
2. Both public and private repositories available through that installation can be discovered and selected.
3. A valid PHMS repository is added using only its root manifest and registered document paths.
4. A missing or invalid manifest produces a clear failure state.
5. A manifest and its documents are loaded from one consistent commit.
6. A selected project shows its identity, registered document navigation, and source revision.
7. Generic Markdown is rendered without executing raw HTML, MDX, or scripts.
8. Supported roadmap and milestone blocks display their declared structured state.
9. A user who loses repository access cannot retrieve private content from the cache.
10. Automated tests cover authorization boundaries, path validation, PHMS parsing, malformed content, and refresh failures.

## Out of scope for MVP

- Creating, editing, or deleting repository files.
- Creating or managing GitHub Issues, pull requests, or GitHub Projects.
- Automatic real-time synchronization and webhooks.
- Repository providers other than GitHub.
- Project Hub-managed teams, roles, and invitations.
- Running code or plugins supplied by project repositories.

## Future release candidates

The following capabilities are intentionally deferred until the product has the underlying workflows, data, and business model to support them. They are product direction, not committed release dates.

- **Team management:** multi-user workspaces, invitations, membership, and role-based access. Defer until collaboration and workspace ownership semantics are designed.
- **Billing:** plans, subscriptions, usage limits, and payment management. Defer until a paid product model and measurable value tiers exist.
- **Analytics:** meaningful project and workspace insights based on trustworthy, well-defined data. Do not present snapshot counts or refresh metadata as product analytics.
- **Activity:** a genuine event feed for relevant GitHub and Project Hub events. Snapshot refresh timestamps are provenance metadata, not an activity feed.
- **Templates:** reusable project/document templates with a defined creation and application workflow. Defer until that workflow exists.

These capabilities may appear as clearly labeled planned destinations that explain intended scope and prerequisites, but must not expose non-functional controls or imply that the capabilities are available.

## Success measures

- Time from GitHub connection to first valid project displayed.
- Percentage of selected repositories that produce a valid project view.
- Time to open a previously cached project.
- Rate of failed refreshes and permission-related errors.
- User-reported usefulness of consolidated project navigation.

Do not treat number of repositories connected as a proxy for project value; successful, trustworthy project views matter more than raw connection count.
