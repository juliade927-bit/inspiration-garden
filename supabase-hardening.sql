-- Apply after supabase-migration.sql. Dedicated additions only.
begin;
create table public.ig_media_projects (
  owner_id uuid not null default auth.uid() references auth.users(id),
  project_id text not null check (project_id ~ '^[a-zA-Z0-9_-]{1,128}$'),
  primary key(owner_id,project_id)
);
alter table public.ig_media_projects enable row level security;
revoke all on public.ig_media_projects from anon, authenticated;
grant select,insert on public.ig_media_projects to authenticated;
create policy ig_project_read on public.ig_media_projects for select to authenticated
using (owner_id = (select auth.uid()) and public.ig_access());
create policy ig_project_register on public.ig_media_projects for insert to authenticated
with check (owner_id = (select auth.uid()) and public.ig_access());
drop policy ig_media_read on storage.objects;
drop policy ig_media_upload on storage.objects;
create policy ig_media_read on storage.objects for select to authenticated
using (bucket_id = 'ig-private-media' and (storage.foldername(name))[1] = (select auth.uid())::text and public.ig_access() and exists (select 1 from public.ig_media_projects p where p.owner_id = (select auth.uid()) and p.project_id = (storage.foldername(name))[2]));
create policy ig_media_upload on storage.objects for insert to authenticated
with check (bucket_id = 'ig-private-media' and (storage.foldername(name))[1] = (select auth.uid())::text and array_length(storage.foldername(name),1) = 2 and public.ig_access() and exists (select 1 from public.ig_media_projects p where p.owner_id = (select auth.uid()) and p.project_id = (storage.foldername(name))[2]));
create function public.ig_valid_payload(w jsonb) returns boolean language plpgsql stable security invoker set search_path = '' as $$
declare p jsonb; v jsonb; id text;
begin
  if jsonb_typeof(w->'projects') is distinct from 'array' then return false; end if;
  if w ? 'deletedProjects' and jsonb_typeof(w->'deletedProjects') is distinct from 'array' then return false; end if;
  for p in select value from jsonb_array_elements((w->'projects') || coalesce(w->'deletedProjects','[]'::jsonb)) loop
    id := p->>'id';
    if id is null or id !~ '^[a-zA-Z0-9_-]{1,128}$' or jsonb_typeof(p->'board'->'nodes') is distinct from 'array' or jsonb_typeof(p->'board'->'edges') is distinct from 'array' then return false; end if;
    for v in select value from jsonb_path_query(p, '$.** ? (@.type() == "string")') as q(value) loop
      if v #>> '{}' like 'ig://%' and left(v #>> '{}',length('ig://' || auth.uid()::text || '/' || id || '/')) <> 'ig://' || auth.uid()::text || '/' || id || '/' then return false; end if;
    end loop;
  end loop;
  return true;
end;
$$;
revoke all on function public.ig_valid_payload(jsonb) from public,anon;
grant execute on function public.ig_valid_payload(jsonb) to authenticated;
alter table public.ig_workspaces add constraint ig_payload_valid check (public.ig_valid_payload(payload));
commit;
