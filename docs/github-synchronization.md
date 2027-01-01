# GitHub synchronization

Project Hub keeps GitHub as the source of truth. A selected repository is synchronized from its configured default branch; snapshots are derived, read-only data pinned to a full commit SHA.

## Runtime flow

1. GitHub sends signed webhook deliveries to `/api/webhooks/github`.
2. The route verifies `X-Hub-Signature-256` against the raw request body and validates the delivery headers.
3. A Supabase transaction records the delivery ID and creates jobs for affected selected repositories. Duplicate delivery IDs are acknowledged without enqueuing duplicate work.
4. The scheduled worker at `/api/cron/github-sync` reconciles stale snapshots, claims a small batch with `FOR UPDATE SKIP LOCKED`, and synchronizes each repository.
5. Synchronization resolves the configured branch to a commit SHA, reads the manifest and registered documents from that exact SHA, validates and parses them, then atomically upserts the snapshot.
6. Failures retry with exponential backoff. Jobs are capped at eight attempts; stale reconciliation can enqueue a later recovery attempt.

The worker uses a five-minute lease so abandoned jobs can be reclaimed. Completed/failed jobs are retained for 30 days and webhook delivery records for 90 days.

## GitHub App configuration

Set the App webhook URL to:

```text
https://YOUR_PROJECT_HUB_DOMAIN/api/webhooks/github
```

Set a strong webhook secret and copy the exact same value into `GITHUB_APP_WEBHOOK_SECRET` in the Vercel production environment.

Subscribe the GitHub App to:
- **Push** — queues synchronization when the configured default branch receives a push.
- **Repository** — tracks rename, transfer, edit and deletion events.

GitHub Apps receive the **installation** and **installation_repositories** events automatically; these cannot be manually subscribed to. The handler uses installation suspension/deletion and repository access removal to update local connection state and clean up inaccessible selections.

The App needs at least **Contents: read-only** permission for push events and for reading PHMS files. Keep all other permissions at the minimum required by the rest of Project Hub.

## Vercel configuration

The web application root is `apps/web`; the schedule is therefore defined in `apps/web/vercel.json`.

Add `CRON_SECRET` to Vercel Production Environment Variables. Use a long, random value and keep it server-only. The worker rejects requests without the matching bearer token. Do not prefix this variable with `NEXT_PUBLIC_`.

The Vercel Schedule runs every ten minutes. This stays within the current Hobby allowance of 5,000 scheduled runs per month while allowing a five-minute freshness reconciliation window to be processed on the next run. The database reconciliation bucket is 15 minutes, so repeated worker invocations do not create duplicate reconciliation jobs.

## Supabase migration

Apply `supabase/migrations/20270101090000_github_event_driven_sync.sql` to the existing Project Hub Supabase project before deploying this branch. It adds:
- Delivery de-duplication and durable synchronization job tables.
- Snapshot sync state and last-attempt/error metadata.
- Transactional webhook processing.
- Atomic job claiming and retry completion functions.
- Periodic stale-snapshot reconciliation and bounded retention.

All new tables have RLS enabled and deny client-role access. Only the server-side service role can access the queue and execute its RPC functions.

## Supported synchronization events

| Event | Behavior |
| --- | --- |
| Push to configured default branch | Queue snapshot refresh for each Project Hub user who selected the repository through that installation. |
| Push to another branch or tag | Ignore; snapshots follow the configured default branch only. |
| Installation suspended / unsuspended | Mark the connection unavailable / available. |
| Installation deleted | Remove the connection and cascade its selected repositories and snapshots. |
| Repository access removed from installation | Remove affected selected repositories and cached snapshots. |
| Repository renamed / transferred / edited | Update stored repository metadata and queue a refresh. |
| Repository deleted | Remove selected repository records and cached snapshots. |
| Missed webhook / stale snapshot | Periodic reconciliation queues a refresh. |

A failed refresh does not overwrite the last good snapshot. The project UI reports queued, syncing, stale and failed states while retaining the last successful data.

## Operational checks

- GitHub App webhook delivery history should show HTTP 202 for accepted and duplicate deliveries.
- Vercel Schedules run history should show successful calls to `/api/cron/github-sync`.
- Supabase `project_sync_jobs` shows pending, processing, completed and failed work.
- `project_snapshots.sync_status` and `last_sync_error` expose the latest synchronization state.
- Manual **Refresh snapshot** uses the same synchronization service as the worker.
