# Changelog

## [Unreleased]

### Added
- Workspace-level release hub aggregating published versions and unreleased changes across connected projects.
- Latest cross-project release preview on the workspace dashboard.


All notable changes to Project Hub are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2027-01-01

### Added
- Project portfolio dashboard with project directory, cross-project overview, metrics, charts, and sortable and filterable project tables.
- PHMS-compatible project workspaces for project overview, documentation, roadmaps, milestones, and project activity snapshots.
- GitHub App authorization and repository discovery for connected projects.
- Supabase persistence for connected repositories, project snapshots, workspace notes, project notes, and whiteboards.
- Rich-text notes with native document storage and Markdown import/export.
- Excalidraw whiteboards with scene persistence and PNG, SVG, and Excalidraw exports.
- Workspace and project navigation, command palette, account settings, and theme switching.
- Placeholder screens for planned team management, billing, analytics, activity feed, and templates.

### Security
- Safe Markdown rendering with raw HTML disabled.
- Repository manifest and path validation through PHMS.
- Read-only GitHub integration for project data access.
- Owner-scoped database access policies.

### CI
- Tiered pull-request validation with fast commit checks and full validation.
- Secret scanning, typechecking, linting, package tests, production build, and PHMS documentation validation.
- Release validation for version tags.
