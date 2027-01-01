---
phms_version: "0.1"
type: "custom"
title: "Development Guide"
status: "draft"
updated_at: "2027-01-01"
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

## CI validation tiers

Project Hub uses separate validation tiers so routine commits get fast feedback without repeatedly running expensive production builds.

### Commit checks

`.github/workflows/commit-checks.yml` runs for every pull request update and every push to `main`. It performs:

- Biome lint checks for application and package source using a deliberately small initial rule set (debugger statements and loose equality). Expand the rule set as existing code is cleaned up; formatting is not enforced by Biome yet.
- Web application and package typechecks.
- Core, PHMS, and GitHub package tests.
- Gitleaks secret scanning.

This is the fast required PR check. Its job context remains **Project Hub validation**, preserving the existing branch-protection ruleset without requiring a settings change.

### Full PR validation

`.github/workflows/full-validation.yml` is a mandatory PR merge gate with a label-based request.

The intended PR lifecycle is **Draft → Ready for review → Full validation → Merge**. The workflow creates the `run-full-validation` label automatically the first time it is needed, so no manual label setup is required:

- While a PR is draft, only commit checks run. Full validation stays idle.
- When the PR is marked ready for review, the workflow automatically applies the one-shot `run-full-validation` label and starts full validation in that same workflow run.
- Full validation includes the Next.js production build, complete package test suites, and PHMS reusable documentation validation against the exact PR head SHA.
- The request label is automatically removed after validation, whether it succeeds or fails.
- Every subsequent commit pushed to a non-draft PR requests full validation again automatically. The previous successful result cannot authorize a newer commit.
- Applying `run-full-validation` manually to a non-draft PR also requests a run.
- Adding the `hold-full-validation` label cancels any in-progress full validation and pauses expensive validation on subsequent PR events. The aggregate gate deliberately fails while the hold label is present, so the PR cannot merge on a stale successful result.
- Removing `hold-full-validation` automatically starts a fresh full validation against the current PR head. Removing the one-shot `run-full-validation` label during normal cleanup does not trigger another run.

The required **Full validation gate** check passes only when PR-head verification, request preparation, production build, package tests, PHMS validation, and request cleanup all succeed. It fails while `hold-full-validation` is present. Draft PRs do not run this workflow; they cannot be merged while draft.

In the `Protect main` ruleset, add **Full validation gate** to required status checks alongside **Project Hub validation**. Do not require the individual build or PHMS job names; the aggregate gate is the stable merge condition.

The workflow creates both `run-full-validation` and `hold-full-validation` labels automatically if they do not already exist. The request label is applied and removed during the PR lifecycle; the hold label remains until a maintainer removes it.

### Release validation

`.github/workflows/release.yml` runs for version tags matching `v*` and can also be started manually. It repeats typechecking, linting, package tests, production build, and PHMS validation as a release safety gate.

All workflows use frozen-lockfile installation and concurrency controls where appropriate. Commit checks cancel superseded runs; release validation does not cancel a run already in progress.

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

## Web UI conventions

The web application uses Geist typography, semantic light/dark theme tokens, and shared primitives in `apps/web/src/components/ui`.

- Use the shared Button, ButtonLink, Input, Textarea, Select, Checkbox, Badge, Card, Separator, and Skeleton primitives before introducing one-off controls.
- Prefer semantic component variants over page-specific color declarations.
- Keep interactive controls accessible: use native semantics, explicit labels, visible focus states, disabled states, and reduced-motion support.
- Keep theme-aware styling tied to the CSS custom properties in `globals.css`; do not hardcode theme colors in component markup.
- Use the `data-slot` attributes as stable component styling and inspection hooks.
- Tailwind CSS 4 is compiled through `@tailwindcss/postcss`; do not add a Tailwind v3 configuration or `@tailwind` directives.
- `apps/web/components.json` is the shadcn/ui CLI configuration. Keep its aliases aligned with `tsconfig.json` and keep the global stylesheet path accurate.
- Use `cn` from `@/lib/utils` to combine utility classes safely. Use `buttonVariants` when a link should visually behave like a Button.
- Use Radix primitives for controls that need keyboard navigation, focus management, and accessible state (for example Checkbox, Select, and Separator). Keep their wrappers in `components/ui`.
- Use Lucide icons from `lucide-react`; avoid Unicode symbols for functional navigation or actions.
- Keep application-specific layout and PHMS document-rendering styles in `globals.css`; shared primitive styling should use Tailwind utilities and semantic CSS variables.
- Add UI dependencies to `apps/web/package.json`, regenerate `pnpm-lock.yaml` with pnpm 10, and verify `pnpm install --frozen-lockfile` before opening a pull request.

## Supabase persistence

The hosted Supabase project is `project-hub` in the Mumbai region. Its schema is versioned in `supabase/migrations/`; the initial migration creates the installation, selected-repository, and project-snapshot tables.

- Keep migration SQL committed with the application changes that depend on it.
- Enable RLS on every exposed application table.
- User-facing database access is read-only and scoped by `auth.uid()`.
- Perform writes only in trusted server code with a server-only Supabase secret/service-role key. Never prefix that key with `NEXT_PUBLIC_`.
- Do not persist GitHub user access tokens, installation tokens, or App private keys in these tables.
- After schema changes, inspect table definitions, verify RLS and grants, and run Supabase security advisors.

## Web application setup

The Next.js application lives in `apps/web` and uses Next.js 16 App Router, React, TypeScript, `@supabase/ssr`, and the existing GitHub/PHMS packages.

1. Copy `apps/web/.env.example` to `apps/web/.env.local`.
2. Fill in the Supabase project URL and publishable key from the Supabase Connect dialog.
3. Add the server-only Supabase service-role key. Never expose it with a `NEXT_PUBLIC_` prefix.
4. Configure the GitHub App values: App ID, slug, client ID, client secret, and PEM private key. Store the private key as a server-only environment variable; use literal `\\n` separators if the hosting UI requires a single-line value.
5. Set `NEXT_PUBLIC_SITE_URL` to the canonical origin (for local development, `http://localhost:3000`).
6. Set `GITHUB_APP_WEBHOOK_SECRET` to the webhook secret configured in your GitHub App settings.

### GitHub and Supabase Auth configuration

- In Supabase Dashboard → Authentication → Sign In / Providers → GitHub, enable GitHub and use the GitHub App's OAuth client ID and client secret.
- Set the GitHub App's **Callback URL** to the Supabase Auth callback: `https://<project-ref>.supabase.co/auth/v1/callback`.
- Add `http://localhost:3000/auth/callback` and the production `/auth/callback` URL to Supabase Auth's redirect URL allow-list.
- Set the GitHub App's **Setup URL** to `http://localhost:3000/api/github/callback` for local testing, then use the production app URL after deployment. The GitHub App slug is the `GITHUB_APP_SLUG` value.
- Request only repository **Metadata: read-only** and **Contents: read-only** permissions. Do not enable Issues, Pull Requests, or write permissions for this MVP.
- The app's install-state cookie is short-lived, HttpOnly, SameSite=Lax, and Secure in HTTPS environments. Its state is bound to the authenticated Supabase user; the installation callback rejects missing, mismatched, or cross-session state.
- The GitHub App setup callback is separate from the Supabase Auth callback. Do not point both callbacks at the same route.

### Running the web app

From the repository root:

```powershell
pnpm --filter @project-hub/web dev
```

Open `http://localhost:3000`. Sign in with GitHub, install the Project Hub GitHub App for a personal account or organization, then select repositories. Repository discovery resolves the default branch to one commit SHA and reads only the paths registered in `PROJECT_HUB.md`. The selected repository remains saved even if its manifest is invalid; it will not be counted as a valid PHMS project until discovery succeeds.

For production, configure the same variables in the hosting provider's server-side environment settings. Keep the Supabase service-role key and GitHub App private key out of browser-visible variables and preview deployments that do not need them.

### Account and access management

- The Account page supports display-name updates through Supabase Auth metadata and email changes through the configured Auth confirmation flow. Email changes require a recent sign-in.
- Account data export downloads profile details, Project Hub GitHub installation records, selected repositories, and PHMS snapshots as JSON. GitHub credentials and application secrets are excluded.
- Session listing and per-device revocation use narrowly scoped database functions in the account session migration. The current session cannot be revoked from its own device; use global sign-out to end all sessions.
- Protected requests check that the caller's Supabase Auth session still exists. This is a database lookup and should be kept on sensitive authenticated routes.
- GitHub App webhooks are received at `/api/webhooks/github`. Configure the App's webhook URL and secret, and subscribe to the `installation` event to synchronize deletion and suspension state. The webhook validates GitHub's HMAC SHA-256 signature.
- Project Activity provides a manual PHMS snapshot refresh. It resolves the tracked branch and reads the manifest and registered documents at one pinned commit SHA.
- Repository management supports individual and bulk removal from Project Hub. This never deletes GitHub repository contents.

## Notes and whiteboards

Workspace Notes and Project Notes are private to the signed-in Project Hub account. Notes are stored in Supabase and are not added to the connected GitHub repository or PHMS manifest. Project notes are tied to the selected repository and are removed when that repository is removed. Workspace notes are independent of project repositories.

The notes editor uses BlockNote (`@blocknote/core`, `@blocknote/react`, and `@blocknote/shadcn`, MPL-2.0) with native block JSON stored in the `document` JSONB column. It includes slash commands, headings, lists, checklists, formatting, tables, drag-and-drop blocks and Markdown export. Existing Markdown notes are imported into blocks when opened. Changes autosave after a short idle period. Notes are personal in this release; they are not shared with other workspace members.

Whiteboards are also stored in Supabase. A board can be linked to one selected project or remain workspace-level. The canvas embeds the official Excalidraw React component (`@excalidraw/excalidraw`, MIT), including its native drawing tools, selection, images, text, undo/redo, libraries and built-in editing experience. Native Excalidraw scene JSON (including embedded file data) is stored in Supabase. Export formats include PNG, SVG and `.excalidraw` JSON. Whiteboards are private to the signed-in account; real-time collaboration and shared cursors are intentionally out of scope until team collaboration is implemented.

The notes and whiteboard APIs use server-side ownership checks and the service-role client for writes. The database tables have RLS enabled with owner-scoped authenticated SELECT policies; browser clients do not receive direct write grants. The whiteboard scene is JSONB with a 16 MiB size cap; notes retain a Markdown compatibility field capped at 1 MiB alongside the native BlockNote JSON document capped at 1 MiB. The Excalidraw and BlockNote components are loaded client-side; Excalidraw requires its stylesheet and a parent with an explicit height.
