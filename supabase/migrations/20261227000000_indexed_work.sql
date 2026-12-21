begin;
-- Keep editing compatible with the revision-checked snapshot. Project only changed
-- records inside the same transaction. No client can write these tables directly.
create table pv_ops.campaign_config(
 owner_id uuid primary key references public.workspaces(owner_id) on delete cascade,
 payload jsonb not null
);
create table pv_ops.contacts(
 owner_id uuid references public.workspaces(owner_id) on delete cascade,
 contact text, payload jsonb not null,primary key(owner_id,contact)
);
create table pv_ops.threads(
 owner_id uuid,contact text,payload jsonb not null,primary key(owner_id,contact),
 foreign key(owner_id,contact) references pv_ops.contacts on delete cascade
);
create table pv_ops.messages(
 owner_id uuid,contact text,position integer,payload jsonb not null,primary key(owner_id,contact,position),
 foreign key(owner_id,contact) references pv_ops.threads on delete cascade
);
create index by_comment on pv_ops.messages(owner_id,contact,(payload#>>'{instagram,comment}'))
 where payload ? 'instagram';
create table pv_ops.campaign_records(
 owner_id uuid references public.workspaces(owner_id) on delete cascade,
 kind text, item_id text,payload jsonb not null,primary key(owner_id,kind,item_id)
);
create index due_reminders on pv_ops.campaign_records((payload->>'at'),owner_id)
 where kind='jobs' and payload->>'status'='Scheduled';
revoke all on pv_ops.campaign_config,pv_ops.contacts,pv_ops.threads,pv_ops.messages,pv_ops.campaign_records from public,anon,authenticated;
create function pv_ops.project_workspace(w uuid,s jsonb,previous jsonb)
returns void language plpgsql security definer set search_path=pg_catalog as $$
declare kind_name text; item record;
begin
 if s is not distinct from previous then return; end if;
 if s is null then
  delete from pv_ops.campaign_config where owner_id=w;
  delete from pv_ops.contacts where owner_id=w;
  delete from pv_ops.campaign_records where owner_id=w;
  return;
 end if;
 insert into pv_ops.campaign_config values(w,jsonb_build_object('profile',s->'profile','sample',s->'sample','runs','[]'::jsonb))
 on conflict(owner_id) do update set payload=excluded.payload where campaign_config.payload is distinct from excluded.payload;
 foreach kind_name in array array['rules','jobs'] loop
  if s->kind_name is not distinct from previous->kind_name then continue; end if;
  delete from pv_ops.campaign_records where owner_id=w and kind=kind_name and item_id not in
   (select v->>'id' from jsonb_array_elements(s->kind_name) v where v->>'id' is not null);
  insert into pv_ops.campaign_records select w,kind_name,v->>'id',v from jsonb_array_elements(s->kind_name) v where v->>'id' is not null
  on conflict(owner_id,kind,item_id) do update set payload=excluded.payload where campaign_records.payload is distinct from excluded.payload;
 end loop;
 if s->'people' is distinct from previous->'people' then
  delete from pv_ops.contacts where owner_id=w and contact not in
   (select v->>'id' from jsonb_array_elements(s->'people') v where v->>'id' is not null);
  insert into pv_ops.contacts select w,v->>'id',v from jsonb_array_elements(s->'people') v where v->>'id' is not null
  on conflict(owner_id,contact) do update set payload=excluded.payload where contacts.payload is distinct from excluded.payload;
 end if;
 if s->'threads' is distinct from previous->'threads' then
  delete from pv_ops.threads where owner_id=w and contact not in
   (select v->>'id' from jsonb_array_elements(s->'threads') v where v->>'id' is not null);
  for item in
   select curr.v->>'id' as id,curr.v as body from jsonb_array_elements(s->'threads') curr(v)
   left join jsonb_array_elements(previous->'threads') prior(v) on prior.v->>'id'=curr.v->>'id'
   where curr.v is distinct from prior.v and jsonb_typeof(curr.v->'messages')='array'
    and exists(select from pv_ops.contacts p where p.owner_id=w and p.contact=curr.v->>'id')
  loop
   insert into pv_ops.threads values(w,item.id,item.body-'messages')
   on conflict(owner_id,contact) do update set payload=excluded.payload where threads.payload is distinct from excluded.payload;
   delete from pv_ops.messages where owner_id=w and contact=item.id and position>jsonb_array_length(item.body->'messages');
   insert into pv_ops.messages select w,item.id,n,v from jsonb_array_elements(item.body->'messages') with ordinality x(v,n)
   on conflict(owner_id,contact,position) do update set payload=excluded.payload where messages.payload is distinct from excluded.payload;
  end loop;
 end if;
end $$;
create function pv_ops.project_changes() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 perform pv_ops.project_workspace(new.owner_id,new.studio,old.studio);
 return new;
end $$;
revoke all on function pv_ops.project_changes,pv_ops.project_workspace from public,anon,authenticated;
create trigger project_changes after insert or update of studio on public.workspaces for each row execute function pv_ops.project_changes();
select pv_ops.project_workspace(owner_id,studio,null) from public.workspaces where studio is not null;

create function public.delivery_context(p_owner uuid,p_contact text,p_comment text)
returns jsonb language sql stable security definer set search_path=pg_catalog as $$
 select c.payload||jsonb_build_object(
 'rules',coalesce((select jsonb_agg(r.payload order by r.item_id) from pv_ops.campaign_records r where r.owner_id=c.owner_id and r.kind='rules'),'[]'),
 'people',jsonb_build_array(p.payload),
 'threads',jsonb_build_array(t.payload||jsonb_build_object('messages',jsonb_build_array(m.payload))))
 from pv_ops.campaign_config c join pv_ops.contacts p using(owner_id)
 join pv_ops.threads t using(owner_id,contact) join pv_ops.messages m using(owner_id,contact)
 where c.owner_id=p_owner and p.contact=p_contact and m.payload ? 'instagram' and m.payload#>>'{instagram,comment}'=p_comment limit 1
$$;
-- Short leases rotate due accounts even when one workspace repeatedly fails.
create table pv_ops.worker_leases(
 kind text,owner_id uuid references public.workspaces(owner_id) on delete cascade,
 until_at timestamptz not null,primary key(kind,owner_id)
);
revoke all on pv_ops.worker_leases from public,anon,authenticated;
create function public.claim_due_work(p_kind text,p_paused_filter boolean default true)
returns table(owner_id uuid) language plpgsql security definer set search_path=pg_catalog as $$
begin
 if p_kind not in ('wake_at','renew_after','reminders') then raise check_violation; end if;
 return query
 with candidates as (
  select c.owner_id id,c.wake_at due from public.instagram_connections c
  where p_kind='wake_at' and c.wake_at<=now() and (not p_paused_filter or not c.delivery_paused)
  union all
  select c.owner_id,c.renew_after from public.instagram_connections c where p_kind='renew_after' and c.renew_after<=now()
  union all
  select w.owner_id,to_timestamp(w.next_due_ms/1000.0) from public.workspaces w
  where p_kind='reminders' and w.next_due_ms<=extract(epoch from now())*1000
 ), batch as (
  select d.id from candidates d left join pv_ops.worker_leases l on l.kind=p_kind and l.owner_id=d.id
  where (l.until_at is null or l.until_at<=now()) and not exists(select from pv_ops.holds h where h.id=d.id)
  order by l.until_at nulls first,d.due,d.id limit 10
 )
 insert into pv_ops.worker_leases as lease select p_kind,id,now()+interval '60 seconds' from batch
 on conflict on constraint worker_leases_pkey do update set until_at=excluded.until_at where lease.until_at<=now()
 returning lease.owner_id;
end $$;
revoke all on function public.delivery_context,public.claim_due_work from public,anon,authenticated;
grant execute on function public.delivery_context,public.claim_due_work to service_role;
commit;
