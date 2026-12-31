create or replace function public.list_my_auth_sessions()
returns table (
  session_id uuid,
  created_at timestamptz,
  last_active_at timestamptz,
  user_agent text,
  ip_address text,
  is_current boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select
    s.id,
    s.created_at,
    nullif(to_jsonb(s)->>'updated_at', '')::timestamptz,
    to_jsonb(s)->>'user_agent',
    to_jsonb(s)->>'ip',
    s.id = nullif((select auth.jwt())->>'session_id', '')::uuid
  from auth.sessions as s
  where s.user_id = (select auth.uid())
  order by nullif(to_jsonb(s)->>'updated_at', '')::timestamptz desc nulls last, s.created_at desc;
$$;

create or replace function public.revoke_my_auth_session(target_session_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from auth.sessions as s
  where s.id = target_session_id
    and s.user_id = (select auth.uid())
    and s.id <> nullif((select auth.jwt())->>'session_id', '')::uuid;
  return found;
end;
$$;

create or replace function public.is_my_auth_session_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.sessions as s
    where s.id = nullif((select auth.jwt())->>'session_id', '')::uuid
      and s.user_id = (select auth.uid())
  );
$$;

revoke all on function public.list_my_auth_sessions() from public, anon;
revoke all on function public.revoke_my_auth_session(uuid) from public, anon;
revoke all on function public.is_my_auth_session_active() from public, anon;
grant execute on function public.list_my_auth_sessions() to authenticated;
grant execute on function public.revoke_my_auth_session(uuid) to authenticated;
grant execute on function public.is_my_auth_session_active() to authenticated;
