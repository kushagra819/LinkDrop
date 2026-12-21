begin;
alter table public.workspaces drop constraint studio_size,
 add constraint studio_size check (studio is null or
 (jsonb_typeof(studio)='object' and octet_length(studio::text)<=5000000));
commit;
