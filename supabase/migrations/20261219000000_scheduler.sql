begin;
create function public.studio_next_due(payload jsonb) returns bigint
language sql immutable strict set search_path = pg_catalog as $$
 select min(case when ms ~ '^[0-9]{1,16}$' then ms::bigint end)
 from (
  select j->>'at' ms from jsonb_array_elements(case when jsonb_typeof(payload->'jobs')='array' then payload->'jobs' else '[]'::jsonb end) j
    where j->>'status'='Scheduled'
  union all
  select t#>>'{pending,due}' from jsonb_array_elements(case when jsonb_typeof(payload->'threads')='array' then payload->'threads' else '[]'::jsonb end) t
    where t->>'closed'='false' and exists(
      select 1 from jsonb_array_elements(case when jsonb_typeof(payload->'rules')='array' then payload->'rules' else '[]'::jsonb end) r
      where r->>'id'=t#>>'{pending,rule}' and r->>'status'='Active')
 ) dates;
$$;
alter table public.workspaces add column next_due_ms bigint generated always as (public.studio_next_due(studio)) stored;
create index workspaces_due on public.workspaces(next_due_ms,owner_id) where next_due_ms is not null;
grant select(owner_id,studio,revision,next_due_ms),update(studio,revision) on public.workspaces to service_role;
commit;
