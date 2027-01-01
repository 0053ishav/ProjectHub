-- Native editor storage for BlockNote and Excalidraw.
-- Legacy Markdown remains in content for backwards-compatible migration.
alter table public.workspace_notes add column if not exists document jsonb;
alter table public.project_notes add column if not exists document jsonb;

alter table public.whiteboards
  alter column scene set default '{"type":"excalidraw","version":2,"source":"project-hub","elements":[],"appState":{"viewBackgroundColor":"#ffffff"},"files":{}}'::jsonb;
alter table public.whiteboards drop constraint if exists whiteboards_scene_check;
alter table public.whiteboards add constraint whiteboards_scene_check
  check (jsonb_typeof(scene) = 'object' and octet_length(scene::text) <= 16777216);
