-- Durable, idempotent GitHub synchronization queue and periodic reconciliation.
alter table public.project_snapshots
  add column if not exists sync_status text not null default 'current'
    check (sync_status in ('current', 'queued', 'syncing', 'failed')),
  add column if not exists last_sync_attempt_at timestamptz,
  add column if not exists last_sync_error text;

create table public.github_webhook_deliveries (
  delivery_id text primary key check (length(delivery_id) between 1 and 128),
  event_name text not null check (length(event_name) between 1 and 64),
  action text,
  installation_id bigint,
  received_at timestamptz not null default now()
);

create table public.project_sync_jobs (
  id bigint generated always as identity primary key,
  dedupe_key text not null unique,
  delivery_id text,
  user_id uuid not null,
  repository_id bigint not null,
  installation_row_id uuid not null,
  branch text not null,
  status text not null default 'pending'
    check (status in ('pending', 'processing', 'completed', 'failed')),
  attempts integer not null default 0 check (attempts >= 0),
  next_attempt_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (user_id, repository_id)
    references public.selected_repositories(user_id, repository_id)
    on delete cascade,
  foreign key (user_id, installation_row_id)
    references public.github_installations(user_id, id)
    on delete cascade
);

create index project_sync_jobs_ready_idx
  on public.project_sync_jobs(next_attempt_at, id)
  where status in ('pending', 'processing');
create index project_sync_jobs_repository_idx
  on public.project_sync_jobs(user_id, repository_id, created_at desc);
create index github_webhook_deliveries_received_idx
  on public.github_webhook_deliveries(received_at);

alter table public.github_webhook_deliveries enable row level security;
alter table public.project_sync_jobs enable row level security;
revoke all on public.github_webhook_deliveries from anon, authenticated;
revoke all on public.project_sync_jobs from anon, authenticated;
grant all on public.github_webhook_deliveries to service_role;
grant all on public.project_sync_jobs to service_role;

-- One transaction handles delivery de-duplication and its side effects. GitHub retries
-- therefore cannot enqueue duplicate work or lose a delivery between recording and enqueue.
create or replace function public.process_github_webhook_delivery(
  p_delivery_id text,
  p_event text,
  p_action text,
  p_installation_id bigint default null,
  p_repository_id bigint default null,
  p_ref text default null,
  p_repository_ids bigint[] default '{}',
  p_owner text default null,
  p_name text default null,
  p_full_name text default null,
  p_default_branch text default null
) returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inserted integer;
begin
  insert into public.github_webhook_deliveries(delivery_id, event_name, action, installation_id)
  values (p_delivery_id, p_event, p_action, p_installation_id)
  on conflict (delivery_id) do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return false;
  end if;

  if p_event = 'installation' then
    if p_action = 'deleted' then
      delete from public.github_installations where installation_id = p_installation_id;
    elsif p_action = 'suspend' then
      update public.github_installations
      set suspended_at = now(), updated_at = now()
      where installation_id = p_installation_id;
      update public.project_sync_jobs
      set status = 'failed', completed_at = now(), locked_until = null,
          last_error = 'GitHub App installation suspended.', updated_at = now()
      where installation_row_id in (
        select id from public.github_installations where installation_id = p_installation_id
      ) and status in ('pending', 'processing');
      update public.project_snapshots ps
      set sync_status = 'failed', last_sync_error = 'GitHub App installation suspended.'
      where exists (
        select 1 from public.github_installations gi
        join public.selected_repositories sr on sr.installation_id = gi.id and sr.user_id = gi.user_id
        where gi.installation_id = p_installation_id
          and sr.user_id = ps.user_id and sr.repository_id = ps.repository_id
      );
    elsif p_action = 'unsuspend' then
      update public.github_installations
      set suspended_at = null, updated_at = now()
      where installation_id = p_installation_id;
      insert into public.project_sync_jobs(
        dedupe_key, delivery_id, user_id, repository_id, installation_row_id, branch
      )
      select p_delivery_id || ':' || sr.user_id::text || ':' || sr.repository_id::text,
             p_delivery_id, sr.user_id, sr.repository_id, sr.installation_id, sr.default_branch
      from public.selected_repositories sr
      join public.github_installations gi
        on gi.id = sr.installation_id and gi.user_id = sr.user_id
      where gi.installation_id = p_installation_id
      on conflict (dedupe_key) do nothing;
    end if;

  elsif p_event = 'installation_repositories' then
    if p_action = 'removed' and cardinality(p_repository_ids) > 0 then
      delete from public.selected_repositories
      where installation_id in (
        select id from public.github_installations where installation_id = p_installation_id
      ) and repository_id = any(p_repository_ids);
    end if;

  elsif p_event = 'repository' and p_action = 'deleted' then
    delete from public.selected_repositories where repository_id = p_repository_id;

  elsif p_event = 'repository' and p_action in ('renamed', 'transferred', 'edited') then
    update public.selected_repositories
    set owner = coalesce(p_owner, owner),
        name = coalesce(p_name, name),
        full_name = coalesce(p_full_name, full_name),
        default_branch = coalesce(p_default_branch, default_branch),
        updated_at = now()
    where repository_id = p_repository_id;
    insert into public.project_sync_jobs(
      dedupe_key, delivery_id, user_id, repository_id, installation_row_id, branch
    )
    select p_delivery_id || ':' || sr.user_id::text || ':' || sr.repository_id::text,
           p_delivery_id, sr.user_id, sr.repository_id, sr.installation_id, sr.default_branch
    from public.selected_repositories sr
    where sr.repository_id = p_repository_id
    on conflict (dedupe_key) do nothing;

  elsif p_event = 'push' then
    insert into public.project_sync_jobs(
      dedupe_key, delivery_id, user_id, repository_id, installation_row_id, branch
    )
    select p_delivery_id || ':' || sr.user_id::text || ':' || sr.repository_id::text,
           p_delivery_id, sr.user_id, sr.repository_id, sr.installation_id, sr.default_branch
    from public.selected_repositories sr
    join public.github_installations gi
      on gi.id = sr.installation_id and gi.user_id = sr.user_id
    where sr.repository_id = p_repository_id
      and gi.installation_id = p_installation_id
      and p_ref = 'refs/heads/' || sr.default_branch
    on conflict (dedupe_key) do nothing;
  end if;

  update public.project_snapshots ps
  set sync_status = 'queued', last_sync_error = null
  where exists (
    select 1 from public.project_sync_jobs j
    where j.delivery_id = p_delivery_id
      and j.user_id = ps.user_id
      and j.repository_id = ps.repository_id
      and j.status = 'pending'
  );

  return true;
end;
$$;

create or replace function public.enqueue_stale_project_sync_jobs()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bucket bigint := floor(extract(epoch from now()) / 900)::bigint;
  v_count integer;
begin
  delete from public.project_sync_jobs
  where status in ('completed', 'failed') and coalesce(completed_at, updated_at) < now() - interval '30 days';
  delete from public.github_webhook_deliveries
  where received_at < now() - interval '90 days';

  insert into public.project_sync_jobs(
    dedupe_key, user_id, repository_id, installation_row_id, branch
  )
  select 'reconcile:' || sr.user_id::text || ':' || sr.repository_id::text || ':' || v_bucket::text,
         sr.user_id, sr.repository_id, sr.installation_id, sr.default_branch
  from public.selected_repositories sr
  join public.github_installations gi
    on gi.id = sr.installation_id and gi.user_id = sr.user_id
  left join public.project_snapshots ps
    on ps.user_id = sr.user_id and ps.repository_id = sr.repository_id
   and ps.branch = sr.default_branch
  where gi.suspended_at is null
    and (ps.id is null or ps.stale_after is null or ps.stale_after <= now())
    and not exists (
      select 1 from public.project_sync_jobs active_job
      where active_job.user_id = sr.user_id
        and active_job.repository_id = sr.repository_id
        and active_job.status in ('pending', 'processing')
    )
  on conflict (dedupe_key) do nothing;
  get diagnostics v_count = row_count;

  update public.project_snapshots ps
  set sync_status = 'queued', last_sync_error = null
  where ps.stale_after <= now()
    and exists (
      select 1 from public.project_sync_jobs j
      where j.user_id = ps.user_id and j.repository_id = ps.repository_id
        and j.status in ('pending', 'processing')
    );

  return v_count;
end;
$$;

create or replace function public.claim_project_sync_jobs(p_limit integer default 10)
returns table (
  id bigint,
  user_id uuid,
  repository_id bigint,
  installation_row_id uuid,
  branch text,
  attempts integer
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  with candidates as (
    select j.id
    from public.project_sync_jobs j
    where (
      (j.status = 'pending' and j.next_attempt_at <= now())
      or (j.status = 'processing' and j.locked_until <= now())
    )
    order by j.next_attempt_at, j.id
    for update skip locked
    limit greatest(1, least(coalesce(p_limit, 10), 25))
  ), claimed as (
    update public.project_sync_jobs j
    set status = 'processing',
        attempts = j.attempts + 1,
        locked_until = now() + interval '5 minutes',
        updated_at = now()
    from candidates c
    where j.id = c.id
    returning j.id, j.user_id, j.repository_id, j.installation_row_id, j.branch, j.attempts
  )
  select * from claimed;

  update public.project_snapshots ps
  set sync_status = 'syncing', last_sync_attempt_at = now(), last_sync_error = null
  where exists (
    select 1 from public.project_sync_jobs j
    where j.user_id = ps.user_id and j.repository_id = ps.repository_id
      and j.status = 'processing'
  );
end;
$$;

create or replace function public.finish_project_sync_job(
  p_job_id bigint,
  p_success boolean,
  p_error text default null
) returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_job public.project_sync_jobs%rowtype;
begin
  select * into v_job from public.project_sync_jobs where id = p_job_id for update;
  if not found or v_job.status <> 'processing' then return; end if;

  if p_success then
    update public.project_sync_jobs
    set status = 'completed', completed_at = now(), locked_until = null,
        last_error = null, updated_at = now()
    where id = p_job_id;
    update public.project_snapshots
    set sync_status = 'current', last_sync_error = null,
        last_sync_attempt_at = now()
    where user_id = v_job.user_id and repository_id = v_job.repository_id
      and branch = v_job.branch;
  else
    update public.project_sync_jobs
    set status = case when attempts >= 8 then 'failed' else 'pending' end,
        next_attempt_at = now() + make_interval(secs => least(3600, (30 * power(2, greatest(attempts - 1, 0)))::integer)),
        locked_until = null,
        last_error = left(coalesce(p_error, 'Synchronization failed.'), 1000),
        updated_at = now()
    where id = p_job_id;
    update public.project_snapshots
    set sync_status = case when v_job.attempts >= 8 then 'failed' else 'queued' end,
        last_sync_error = left(coalesce(p_error, 'Synchronization failed.'), 1000),
        last_sync_attempt_at = now()
    where user_id = v_job.user_id and repository_id = v_job.repository_id
      and branch = v_job.branch;
  end if;
end;
$$;

revoke all on function public.process_github_webhook_delivery(text, text, text, bigint, bigint, text, bigint[], text, text, text, text) from public, anon, authenticated;
revoke all on function public.enqueue_stale_project_sync_jobs() from public, anon, authenticated;
revoke all on function public.claim_project_sync_jobs(integer) from public, anon, authenticated;
revoke all on function public.finish_project_sync_job(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.process_github_webhook_delivery(text, text, text, bigint, bigint, text, bigint[], text, text, text, text) to service_role;
grant execute on function public.enqueue_stale_project_sync_jobs() to service_role;
grant execute on function public.claim_project_sync_jobs(integer) to service_role;
grant execute on function public.finish_project_sync_job(bigint, boolean, text) to service_role;
