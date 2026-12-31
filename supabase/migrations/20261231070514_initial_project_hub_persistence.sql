create table public.github_installations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  installation_id bigint not null check (installation_id > 0),
  account_login text not null check (length(account_login) between 1 and 39),
  account_type text check (account_type is null or account_type in ('User', 'Organization')),
  repository_selection text not null check (repository_selection in ('all', 'selected')),
  suspended_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, installation_id),
  unique (user_id, id)
);

create table public.selected_repositories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  installation_id uuid not null,
  repository_id bigint not null check (repository_id > 0),
  owner text not null check (length(owner) between 1 and 39),
  name text not null check (length(name) between 1 and 100),
  full_name text not null check (length(full_name) between 3 and 140),
  is_private boolean not null,
  default_branch text not null check (length(default_branch) between 1 and 255),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, repository_id),
  foreign key (user_id, installation_id)
    references public.github_installations(user_id, id)
    on delete cascade
);

create table public.project_snapshots (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  repository_id bigint not null,
  branch text not null check (length(branch) between 1 and 255),
  commit_sha text not null check (commit_sha ~ '^[0-9a-fA-F]{40}$'),
  phms_version text not null check (length(phms_version) between 1 and 32),
  project_id text not null check (length(project_id) between 1 and 128),
  project_name text not null check (length(project_name) between 1 and 200),
  project_description text,
  project_status text,
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  content_hash text check (content_hash is null or content_hash ~ '^[0-9a-fA-F]{64}$'),
  fetched_at timestamptz not null default now(),
  stale_after timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, repository_id, branch),
  foreign key (user_id, repository_id)
    references public.selected_repositories(user_id, repository_id)
    on delete cascade
);

create index github_installations_user_id_idx
  on public.github_installations(user_id);
create index selected_repositories_user_installation_idx
  on public.selected_repositories(user_id, installation_id);
create index project_snapshots_user_fetched_idx
  on public.project_snapshots(user_id, fetched_at desc);

alter table public.github_installations enable row level security;
alter table public.selected_repositories enable row level security;
alter table public.project_snapshots enable row level security;

create policy "Users can read their GitHub installations"
  on public.github_installations
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their selected repositories"
  on public.selected_repositories
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can read their project snapshots"
  on public.project_snapshots
  for select to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.github_installations from anon, authenticated;
revoke all on public.selected_repositories from anon, authenticated;
revoke all on public.project_snapshots from anon, authenticated;
grant select on public.github_installations to authenticated;
grant select on public.selected_repositories to authenticated;
grant select on public.project_snapshots to authenticated;
grant all on public.github_installations to service_role;
grant all on public.selected_repositories to service_role;
grant all on public.project_snapshots to service_role;
