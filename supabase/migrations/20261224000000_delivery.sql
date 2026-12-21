begin;
alter table public.instagram_connections
 add column delivery_paused boolean not null default false,
 add column rate_start timestamptz,
 add column rate_count integer not null default 0,
 add column rate_until timestamptz;
create index ig_receipts_recent on public.instagram_receipts(owner_id,created_at desc);
create table public.instagram_outbox(
 comment_id text primary key references public.instagram_receipts(comment_id) on delete cascade,
 owner_id uuid not null references public.instagram_connections(owner_id) on delete cascade,
 account text not null, sender text not null, media text not null, activation timestamptz not null,
 rule_key text not null, private_text text, public_text text,
 stage text not null default 'private' check(stage in ('private','public')),
 state text not null default 'waiting' check(state in ('waiting','sending','accepted','failed','uncertain','cancelled')),
 attempts integer not null default 0,
 due timestamptz not null default now(), created_at timestamptz not null default now(),
 status text not null default 'Queued', synced boolean not null default false,
 cooldown integer check(cooldown between 1 and 43200),
 events jsonb not null default '[]'::jsonb
);
alter table public.instagram_outbox enable row level security;
revoke all on public.instagram_outbox from public,anon,authenticated;
grant select,insert,update,delete on public.instagram_outbox to service_role;
create index ig_repeat on public.instagram_outbox(owner_id,account,sender,media,activation,rule_key,created_at desc);
create index ig_due on public.instagram_outbox(due,owner_id) where state in ('waiting','sending');
create index ig_unsynced on public.instagram_outbox(due) where not synced;
create index ig_owner_history on public.instagram_outbox(owner_id,created_at desc);
create index ig_owner_status on public.instagram_outbox(owner_id,state,due);
create function public.queue_instagram_comment(p_owner uuid,p_account text,p_version bigint,p_stamp timestamptz,p_revision bigint,p_studio jsonb,p_id text,p_sender text,p_media text,p_start timestamptz,p_rule text,p_dm text,p_reply text,p_cooldown integer default null)
returns text language plpgsql security invoker set search_path=pg_catalog as $$
declare link public.instagram_connections%rowtype;
begin
 select * into link from public.instagram_connections where owner_id=p_owner and instagram_id=p_account for update;
 if not found or link.delivery_paused or link.expires_at<=now() or link.armed_at is distinct from p_stamp
 or link.messaging->p_sender->>'blocked'='true' then return 'stopped'; end if;
 if p_version>link.message_version then return 'reload'; end if;
 perform 1 from public.workspaces where owner_id=p_owner and revision=p_revision for update;
 if not found then return 'conflict'; end if;
 -- Account row is locked above, so concurrent commenters cannot race this check.
 if exists(select from public.instagram_outbox where owner_id=p_owner and account=p_account and sender=p_sender
   and media=p_media and activation=p_start and rule_key=p_rule and
   (p_cooldown is null or created_at>now()-make_interval(mins=>p_cooldown) or state in ('waiting','sending'))) then return 'duplicate'; end if;
 insert into public.instagram_receipts(comment_id,owner_id,status) values(p_id,p_owner,'Queued');
 insert into public.instagram_outbox(comment_id,owner_id,account,sender,media,activation,rule_key,private_text,public_text,synced,cooldown)
 values(p_id,p_owner,p_account,p_sender,p_media,p_start,p_rule,p_dm,nullif(p_reply,''),true,p_cooldown);
 update public.workspaces set studio=p_studio where owner_id=p_owner;
 return 'queued';
exception when unique_violation then return 'duplicate';
end $$;
create function public.reserve_instagram_send(p_owner uuid,p_account text,p_sender text,p_version bigint,p_stamp timestamptz,p_automated boolean default true)
returns integer language plpgsql security definer set search_path=pg_catalog as $$
declare link public.instagram_connections%rowtype;
begin
 select * into link from public.instagram_connections where owner_id=p_owner and instagram_id=p_account for update;
 if not found or link.expires_at<=now() or link.messaging->p_sender->>'blocked'='true' then return -1; end if;
 if p_automated and exists(
  select from public.workspaces w cross join lateral jsonb_array_elements(w.studio->'threads') t
  where w.owner_id=p_owner and t->>'id'='ig-'||p_account||'-'||p_sender and (t->>'manual'='true' or t->>'closed'='true')
 ) then return -1; end if;
 if link.delivery_paused or exists(select from pv_ops.holds where id=p_owner) then return 300; end if;
 if link.message_version<>p_version or link.armed_at is distinct from p_stamp then return 2; end if;
 if link.rate_until>now() then return ceil(extract(epoch from link.rate_until-now()))::integer; end if;
 if link.rate_start is null or link.rate_start<=now()-interval '1 minute' then
  link.rate_start:=now();link.rate_count:=0;
 end if;
 if link.rate_count>=30 then return 60; end if;
 update public.instagram_connections set rate_start=link.rate_start,rate_count=link.rate_count+1 where owner_id=p_owner;
 return 0;
end $$;
create function pv_ops.delivery_status() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.status is distinct from old.status or new.state<>old.state then
  new.events:=old.events||jsonb_build_array(jsonb_build_object('at',now(),'stage',old.stage,'attempt',greatest(old.attempts,new.attempts),'state',new.state,'status',new.status));
 end if;
 if new.status is distinct from old.status then
  update public.instagram_receipts set status=new.status where owner_id=new.owner_id and comment_id=new.comment_id;
  new.synced:=false;
 end if;
 if new.state in ('accepted','failed','uncertain','cancelled') then
  new.private_text:=null;new.public_text:=null;
 end if;
 return new;
end $$;
create trigger delivery_status before update on public.instagram_outbox for each row execute function pv_ops.delivery_status();
revoke all on function public.queue_instagram_comment,public.reserve_instagram_send from public,anon,authenticated;
grant execute on function public.queue_instagram_comment,public.reserve_instagram_send to service_role;
create function public.due_instagram_deliveries() returns setof public.instagram_outbox
 language sql stable security invoker set search_path=pg_catalog as $$
 select q.* from public.instagram_connections c cross join lateral (
  select j.* from public.instagram_outbox j where j.owner_id=c.owner_id and j.state in ('waiting','sending') and j.due<=now()
  and (j.state='sending' or (not c.delivery_paused and (c.rate_until is null or c.rate_until<=now())))
  order by j.due,j.comment_id limit 5
 ) q order by row_number() over(partition by q.owner_id order by q.due,q.comment_id),q.due,q.comment_id limit 10
$$;
revoke all on function public.due_instagram_deliveries from public,anon,authenticated;
grant execute on function public.due_instagram_deliveries to service_role;
create table if not exists public.instagram_history(
 seq bigint generated always as identity primary key,
 owner_id uuid not null references public.workspaces(owner_id) on delete cascade,
 contact text not null,
 message jsonb not null
);
alter table public.instagram_history enable row level security;
revoke all on public.instagram_history from public,anon,authenticated;
grant select,insert on public.instagram_history to service_role;
create index if not exists ig_history_page on public.instagram_history(owner_id,contact,seq desc);
create function public.commit_instagram_history(p_owner uuid,p_account text,p_version bigint,p_revision bigint,p_state jsonb,p_studio jsonb,p_wake timestamptz,p_activation timestamptz,p_archive jsonb)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if not public.commit_instagram_state(p_owner,p_account,p_version,p_revision,p_state,p_studio,p_wake,p_activation) then return false; end if;
 insert into public.instagram_history(owner_id,contact,message)
 select p_owner,item->>'contact',item->'message' from jsonb_array_elements(p_archive) with ordinality as x(item,n) order by n;
 return true;
end $$;
revoke all on function public.commit_instagram_history from public,anon,authenticated;
grant execute on function public.commit_instagram_history to service_role;
create or replace function pv_ops.clean_ig_history() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
begin
 if old.studio->'people' is distinct from new.studio->'people' then
  delete from public.instagram_history h where h.owner_id=new.owner_id and h.contact in (
   select p->>'id' from jsonb_array_elements(old.studio->'people') p
   except select p->>'id' from jsonb_array_elements(new.studio->'people') p
  );
 end if;
 return new;
end $$;
create or replace trigger clean_ig_history after update on public.workspaces for each row execute function pv_ops.clean_ig_history();
commit;
