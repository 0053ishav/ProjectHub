create table if not exists public.workspace_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled note' check (char_length(title) between 1 and 160),
  content text not null default '' check (octet_length(content) <= 1048576),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists workspace_notes_owner_updated_idx on public.workspace_notes (user_id, pinned desc, updated_at desc);

create table if not exists public.project_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_id bigint not null,
  title text not null default 'Untitled note' check (char_length(title) between 1 and 160),
  content text not null default '' check (octet_length(content) <= 1048576),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint project_notes_repository_owner_fkey foreign key (user_id, repository_id)
    references public.selected_repositories (user_id, repository_id) on delete cascade
);
create index if not exists project_notes_owner_repository_updated_idx
  on public.project_notes (user_id, repository_id, pinned desc, updated_at desc);

create table if not exists public.whiteboards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  repository_id bigint,
  title text not null default 'Untitled board' check (char_length(title) between 1 and 160),
  scene jsonb not null default '{"elements":[],"appState":{"viewBackgroundColor":"#ffffff"}}'::jsonb
    check (jsonb_typeof(scene) = 'object' and octet_length(scene::text) <= 4194304),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint whiteboards_repository_owner_fkey foreign key (user_id, repository_id)
    references public.selected_repositories (user_id, repository_id) on delete set null (repository_id)
);
create index if not exists whiteboards_owner_updated_idx on public.whiteboards (user_id, updated_at desc);
create index if not exists whiteboards_owner_repository_idx on public.whiteboards (user_id, repository_id);

alter table public.workspace_notes enable row level security;
alter table public.project_notes enable row level security;
alter table public.whiteboards enable row level security;

create policy "workspace_notes_select_own" on public.workspace_notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "project_notes_select_own" on public.project_notes
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "whiteboards_select_own" on public.whiteboards
  for select to authenticated using ((select auth.uid()) = user_id);

revoke all on public.workspace_notes, public.project_notes, public.whiteboards from anon, authenticated;
grant select on public.workspace_notes, public.project_notes, public.whiteboards to authenticated;
grant all on public.workspace_notes, public.project_notes, public.whiteboards to service_role;
