begin;
create schema pv_ops;
revoke all on schema pv_ops from public,anon,authenticated;
create table pv_ops.operators(id uuid primary key references auth.users on delete cascade);
create table pv_ops.holds(id uuid primary key references public.workspaces on delete cascade);
create table pv_ops.events(seq bigint generated always as identity primary key, at timestamptz default now(), actor uuid, customer uuid, action text, detail text);
create table pv_ops.drafts(customer uuid, period date, plan text, amount integer, primary key(customer,period));
revoke all on all tables in schema pv_ops from public,anon,authenticated;

create function pv_ops.track() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare
 tier text:=coalesce(new.studio#>>'{control,plan}','Free');
begin
 if tg_op='UPDATE' and exists(select from pv_ops.holds where id=new.owner_id) then
  raise insufficient_privilege using message='Workspace paused';
 end if;
 insert into pv_ops.events(actor,customer,action,detail) values(auth.uid(),new.owner_id,
 case when tg_op='INSERT' then 'Workspace created'
 when tier<>coalesce(old.studio#>>'{control,plan}','Free') then 'Plan changed'
 when new.studio#>'{control,members}' is distinct from old.studio#>'{control,members}' then 'Team updated'
 else 'Workspace saved' end,tier);
 return new;
end $$;
create trigger platform_track after insert or update on public.workspaces for each row execute function pv_ops.track();

create function public.platform_console(op text,target uuid,reason text,expected integer) returns jsonb
language plpgsql security definer set search_path=pg_catalog as $$
declare
 actor_id uuid:=auth.uid();
 tier text;
 rev integer;
 price integer;
 month_start date:=date_trunc('month',now() at time zone 'UTC')::date;
begin
 if not exists(select from pv_ops.operators where id=actor_id) then raise insufficient_privilege; end if;
 if op is distinct from 'read' then
  select coalesce(studio#>>'{control,plan}','Free'),revision into tier,rev from public.workspaces where owner_id=target for update;
  if not found or rev is distinct from expected or coalesce(length(trim(reason)),0) not between 3 and 160 then raise check_violation; end if;
  if op='Pause' then insert into pv_ops.holds values(target);
  elsif op='Resume' then
   delete from pv_ops.holds where id=target;
   if not found then raise check_violation; end if;
  elsif op='Draft' then
   price:=case tier when 'Studio' then 99900 when 'Agency' then 299900 end;
   if price is null or exists(select from pv_ops.holds where id=target) then raise check_violation; end if;
   insert into pv_ops.drafts values(target,month_start,tier,price);
  else raise check_violation; end if;
  insert into pv_ops.events(actor,customer,action,detail) values(actor_id,target,op,trim(reason));
 end if;
 return jsonb_build_object('checked',clock_timestamp(),'period',month_start,
 'customers',coalesce((select jsonb_agg(jsonb_build_object('id',owner_id,'name',name,'plan',coalesce(studio#>>'{control,plan}','Free'),
 'revision',revision,'paused',h.id is not null,'usage',public.studio_counts(studio)) order by name) from public.workspaces left join pv_ops.holds h on owner_id=h.id),'[]'),
 'events',coalesce((select jsonb_agg(e order by seq desc) from (select * from pv_ops.events order by seq desc limit 200) e),'[]'),
 'drafts',coalesce((select jsonb_agg(d order by period desc) from pv_ops.drafts d),'[]'));
end $$;
revoke all on function public.platform_console(text,uuid,text,integer) from public,anon;
grant execute on function public.platform_console(text,uuid,text,integer) to authenticated;
commit;
