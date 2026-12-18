begin;
-- Existing user-authored JSON must not silently create privileges.
update public.workspaces set studio=studio-'control',revision=revision+1 where studio ? 'control';

create function public.studio_role(payload jsonb,actor uuid) returns text
language sql immutable set search_path=pg_catalog as $$
 select m->>'role' from jsonb_array_elements(coalesce(payload#>'{control,members}','[]')) m
 where m->>'id'=actor::text limit 1
$$;
create policy team_read on public.workspaces for select to authenticated
 using (public.studio_role(studio,auth.uid()) in ('Manager','Editor','Viewer'));
create policy team_update on public.workspaces for update to authenticated
 using (public.studio_role(studio,auth.uid()) in ('Manager','Editor'))
 with check (public.studio_role(studio,auth.uid()) in ('Manager','Editor'));

create function public.studio_counts(payload jsonb) returns integer[]
language sql immutable set search_path=pg_catalog as $$
 select array[
  (select count(*)::integer from jsonb_array_elements(payload->'rules') r where r->>'status'='Active'),
  coalesce(jsonb_array_length(payload->'people'),0),
  (select count(*)::integer from jsonb_array_elements(payload->'jobs') j where j->>'status'='Scheduled'),
  1+coalesce(jsonb_array_length(payload#>'{control,members}'),0)
 ]
$$;

create function public.enforce_studio() returns trigger
language plpgsql set search_path=pg_catalog as $$
declare
 actor uuid:=auth.uid();
 previous jsonb;
 access_level text;
 tier text:=coalesce(new.studio#>>'{control,plan}','Free');
 limits integer[];
 counts integer[];
 before_counts integer[];
 member jsonb;
 ids text[]:='{}';
begin
 if tg_op='UPDATE' then
  previous:=old.studio;
  if new.owner_id<>old.owner_id then raise insufficient_privilege; end if;
  if actor is distinct from old.owner_id then
   access_level:=public.studio_role(previous,actor);
   if actor is not null and coalesce(access_level,'') not in ('Editor','Manager') then raise insufficient_privilege; end if;
   if new.studio->'control' is distinct from previous->'control' then raise insufficient_privilege; end if;
   if access_level is distinct from 'Manager' and
      (new.name is distinct from old.name or new.studio->'profile' is distinct from previous->'profile')
     then raise insufficient_privilege; end if;
  end if;
 end if;
 if new.studio ? 'control' then
  if jsonb_typeof(new.studio#>'{control,members}') is distinct from 'array'
   or jsonb_typeof(new.studio#>'{control,plan}') is distinct from 'string' then raise exception 'Invalid controls'; end if;
  for member in select value from jsonb_array_elements(new.studio#>'{control,members}') loop
   if coalesce(member->>'role','') not in ('Manager','Editor','Viewer')
    or coalesce(member->>'id','') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
    or member->>'id'=new.owner_id::text or member->>'id'=any(ids)
    or jsonb_typeof(member->'name') is distinct from 'string' or length(trim(member->>'name')) not between 1 and 80
    then raise exception 'Invalid member'; end if;
   ids:=array_append(ids,member->>'id');
  end loop;
 end if;
 -- Sandbox entitlements only. No billing or external delivery rights.
 limits:=case tier when 'Free' then array[3,100,10,2] when 'Studio' then array[15,500,100,5]
  when 'Agency' then array[60,2000,500,15] end;
 if limits is null then raise exception 'Unknown tier'; end if;
 counts:=public.studio_counts(new.studio);
 before_counts:=public.studio_counts(previous);
 for i in 1..4 loop
  if counts[i]>limits[i] and (tier<>coalesce(previous#>>'{control,plan}','Free') or counts[i]>before_counts[i])
    then raise check_violation using message='Workspace plan limit reached'; end if;
 end loop;
 return new;
end $$;
create trigger workspace_limits before insert or update on public.workspaces
for each row execute function public.enforce_studio();
commit;
