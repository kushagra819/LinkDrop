begin;
-- Keep pilot records on the existing owner-protected workspace row.
alter table workspaces add column studio jsonb,
  add column revision integer not null default 0,
  add constraint studio_size check (studio is null or
    (jsonb_typeof(studio)='object' and octet_length(studio::text)<=800000));
grant insert(studio,revision),update(studio,revision) on workspaces to authenticated;
commit;
