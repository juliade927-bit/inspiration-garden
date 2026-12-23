-- Dedicated namespace; apply once after confirming these objects do not exist.
-- No application user is inferred from the dashboard account.
begin;
create schema ig_private;
revoke all on schema ig_private from public;
grant usage on schema ig_private to authenticated;
create table ig_private.account (
  slot boolean primary key default true check (slot),
  user_id uuid not null unique references auth.users(id)
);
revoke all on ig_private.account from anon, authenticated;
grant select on ig_private.account to authenticated;
alter table ig_private.account enable row level security;
create policy ig_account_self on ig_private.account for select to authenticated
using (user_id = (select auth.uid()));

create table public.ig_workspaces (
  owner_id uuid primary key default auth.uid() references auth.users(id),
  revision bigint not null default 0,
  payload jsonb not null,
  updated_at timestamptz not null default now(),
  constraint ig_payload_shape check (
    jsonb_typeof(payload->'projects') = 'array' and
    jsonb_array_length(payload->'projects') between 1 and 100 and
    octet_length(payload::text) < 4000000 and
    payload::text !~ 'data:image/' and payload::text !~ 'blob:'
  )
);
alter table public.ig_workspaces enable row level security;
revoke all on public.ig_workspaces from anon, authenticated;
grant select, insert, update on public.ig_workspaces to authenticated;
create policy ig_workspace_read on public.ig_workspaces for select to authenticated
using (owner_id = (select auth.uid()) and exists (select 1 from ig_private.account where user_id = (select auth.uid())));
create policy ig_workspace_create on public.ig_workspaces for insert to authenticated
with check (owner_id = (select auth.uid()) and exists (select 1 from ig_private.account where user_id = (select auth.uid())));
create policy ig_workspace_update on public.ig_workspaces for update to authenticated
using (owner_id = (select auth.uid()) and exists (select 1 from ig_private.account where user_id = (select auth.uid())))
with check (owner_id = (select auth.uid()) and exists (select 1 from ig_private.account where user_id = (select auth.uid())));

create function public.ig_access() returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from ig_private.account where user_id = auth.uid());
$$;
revoke all on function public.ig_access() from public, anon;
grant execute on function public.ig_access() to authenticated;

create function public.ig_save(expected_revision bigint, new_payload jsonb)
returns setof public.ig_workspaces language plpgsql security invoker set search_path = '' as $$
begin
  if not public.ig_access() then raise exception 'access denied' using errcode = '42501'; end if;
  if expected_revision = -1 then
    return query insert into public.ig_workspaces(owner_id, revision, payload)
      values (auth.uid(), 0, new_payload) returning *;
  else
    return query update public.ig_workspaces set payload = new_payload,
      revision = revision + 1, updated_at = now()
      where owner_id = auth.uid() and revision = expected_revision returning *;
    if not found then raise exception 'revision conflict' using errcode = '40001'; end if;
  end if;
end;
$$;
revoke all on function public.ig_save(bigint,jsonb) from public, anon;
grant execute on function public.ig_save(bigint,jsonb) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('ig-private-media','ig-private-media',false,8388608,array['image/jpeg','image/png','image/webp','image/gif']);
create policy ig_media_read on storage.objects for select to authenticated
using (bucket_id = 'ig-private-media' and (storage.foldername(name))[1] = (select auth.uid())::text and public.ig_access());
create policy ig_media_upload on storage.objects for insert to authenticated
with check (bucket_id = 'ig-private-media' and (storage.foldername(name))[1] = (select auth.uid())::text and public.ig_access());
-- Immutable files: never overwrite originals. Orphans remain until explicit maintenance.
commit;

-- AFTER the user creates and confirms their application account, an administrator
-- may bind exactly that UUID using a separate, explicit operation. No binding here.
-- insert into ig_private.account(slot,user_id) values (true, '<confirmed-auth-user-uuid>');
