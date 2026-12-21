begin;
-- Private ledger. Workspace JSON is a display cache and cannot confer rights.
create table pv_ops.subscriptions(
 customer uuid primary key references public.workspaces(owner_id) on delete cascade,
 trial_started timestamptz, trial_account text unique,
 paid_plan text check(paid_plan in ('Studio','Agency')), paid_until timestamptz
);
create table pv_ops.meters(
 customer uuid references public.workspaces(owner_id) on delete cascade,
 bucket text not null, used integer not null default 0 check(used>=0),primary key(customer,bucket)
);
create table pv_ops.promos(
 code text primary key check(code ~ '^[A-Z0-9]{4,20}$'),
 percent integer not null check(percent between 1 and 50),
 expires timestamptz not null
);
create table pv_ops.payments(
 id uuid primary key default gen_random_uuid(),
 customer uuid not null references public.workspaces(owner_id) on delete cascade,
 plan text not null check(plan in ('Studio','Agency')),
 amount integer not null check(amount>0),
 reference text not null check(reference ~ '^[A-Z0-9]{8,32}$'),
 promo text references pv_ops.promos,
 state text not null default 'Pending' check(state in ('Pending','Verified','Rejected')),
 submitted timestamptz not null default now(), reviewed timestamptz,
 reviewer uuid, reason text, valid_until timestamptz
);
create unique index one_pending on pv_ops.payments(customer) where state='Pending';
create unique index verified_reference on pv_ops.payments(reference) where state='Verified';
create unique index promo_once on pv_ops.payments(customer,promo) where state='Verified';
create index payments_by_customer on pv_ops.payments(customer,submitted desc);
revoke all on pv_ops.subscriptions,pv_ops.payments,pv_ops.promos,pv_ops.meters from public,anon,authenticated;

create function pv_ops.entitlement(who uuid)
returns table(tier text,kind text,expires timestamptz,bucket text,cap integer)
language sql stable security definer set search_path=pg_catalog as $$
 with s as (select p.*,p.paid_until>now() paid,p.paid_until is null and p.trial_started+interval '336 hours'>now() trial
 from (values(who)) t(id) left join pv_ops.subscriptions p on p.customer=t.id)
 select case when paid then paid_plan when trial then 'Studio' else 'Free' end,
 case when paid then 'Paid' when trial then 'Trial' else 'Free' end,
 case when paid then paid_until when trial then trial_started+interval '336 hours' end,
 case when trial then 'trial' else to_char(now() at time zone 'UTC','YYYY-MM') end,
 case when paid and paid_plan='Agency' then 8000 when paid then 2000 when trial then 500 else 100 end from s
$$;
create function pv_ops.meter_match() returns trigger language plpgsql security definer set search_path=pg_catalog as $$
declare e record; counts integer[];
begin
 if new.status='Capture only' then return new; end if;
 select * into e from pv_ops.entitlement(new.owner_id);
 select public.studio_counts(studio) into counts from public.workspaces where owner_id=new.owner_id;
 if exists(select from pv_ops.holds where id=new.owner_id)
 or counts[1]>(case e.tier when 'Free' then 3 when 'Studio' then 15 else 60 end)
 or counts[4]>(case e.tier when 'Free' then 2 when 'Studio' then 5 else 15 end)
 then raise exception using errcode='LD001',message='Workspace over limit or paused'; end if;
 insert into pv_ops.meters as m(customer,bucket,used) values(new.owner_id,e.bucket,1)
 on conflict(customer,bucket) do update set used=m.used+1 where m.used<e.cap;
 if not found then raise exception using errcode='LD001',message='Match allowance reached'; end if;
 return new;
end $$;
create trigger meter_match after insert on public.instagram_receipts for each row execute function pv_ops.meter_match();

create function public.commercial(op text,args jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
 actor uuid:=auth.uid(); who uuid:=actor; e record; sub pv_ops.subscriptions%rowtype;
 payment pv_ops.payments%rowtype; price integer; discount integer:=0; account text;
 code_input text:=nullif(upper(trim(args->>'code')),''); review_note text:=trim(args->>'reason');
 selected text:=args->>'plan'; ref text:=upper(trim(args->>'reference'));
 operator boolean; result jsonb; team boolean:=false; expiration timestamptz;
begin
 if actor is null then raise insufficient_privilege; end if;
 operator:=exists(select from pv_ops.operators where id=actor);
 if op in ('review','inbox','promo') then
  if not operator then raise insufficient_privilege; end if;
  if op='promo' then
   insert into pv_ops.promos values(code_input,(args->>'percent')::integer,now()+interval '30 days');
   insert into pv_ops.events(actor,action,detail) values(actor,'Promo created',code_input);
  elsif op='review' then
   select * into payment from pv_ops.payments where id=(args->>'id')::uuid and state='Pending' for update;
   if not found or payment.customer=actor or coalesce(length(review_note),0) not between 3 and 160
    or coalesce(args->>'decision','') not in ('Verified','Rejected') then raise check_violation; end if;
   who:=payment.customer;
   perform 1 from public.workspaces where owner_id=who for update;
   select * into sub from pv_ops.subscriptions where customer=who;
   if args->>'decision'='Verified' then
    if exists(select from pv_ops.holds where id=who) or payment.amount is distinct from (args->>'amount')::int
     or (sub.paid_until>now() and sub.paid_plan<>payment.plan) then raise check_violation; end if;
    expiration:=greatest(now(),sub.paid_until)+interval '720 hours';
    insert into pv_ops.subscriptions(customer,paid_plan,paid_until) values(who,payment.plan,expiration)
     on conflict(customer) do update set paid_plan=excluded.paid_plan,paid_until=excluded.paid_until;
   end if;
   update pv_ops.payments set state=args->>'decision',reviewed=now(),reviewer=actor,reason=review_note,valid_until=expiration where id=payment.id;
   insert into pv_ops.events(actor,customer,action,detail) values(actor,who,'Payment '||(args->>'decision'),payment.id::text||' · '||review_note);
   if expiration is not null then update public.workspaces set studio=studio where owner_id=who; end if;
  end if;
  return jsonb_build_object('funnel',(select jsonb_build_object(
   'trials',count(trial_started),'converted',count(paid_until) filter(where trial_started is not null),
   'paying',count(*) filter(where paid_until>now())) from pv_ops.subscriptions),
   'payments',coalesce((select jsonb_agg(x) from (select * from pv_ops.payments order by (state='Pending') desc,submitted desc limit 200) x),'[]'),
   'codes',coalesce((select jsonb_agg(p) from pv_ops.promos p where expires>now()),'[]'));
 end if;
 if op='read' and args->>'owner' is not null then who:=(args->>'owner')::uuid;team:=who<>actor; end if;
 if not exists(select from public.workspaces where owner_id=who and (not team or public.studio_role(studio,actor) is not null)) then raise insufficient_privilege; end if;
 if op<>'read' then
  perform 1 from public.workspaces where owner_id=who for update;
  if exists(select from pv_ops.holds where id=who) then raise insufficient_privilege; end if;
 end if;
 select * into sub from pv_ops.subscriptions where customer=who;
 select instagram_id into account from public.instagram_connections where owner_id=who and expires_at>now();
 if op='trial' then
  if account is null or sub.customer is not null then raise check_violation; end if;
  insert into pv_ops.subscriptions(customer,trial_started,trial_account) values(who,now(),account);
  update public.workspaces set studio=studio where owner_id=who;
  insert into pv_ops.events(actor,customer,action,detail) values(actor,who,'Trial started','14 days');
 elsif op in ('quote','submit') then
  price:=case selected when 'Studio' then 99900 when 'Agency' then 299900 end;
  if price is null or (sub.paid_until>now() and sub.paid_plan<>selected) then raise check_violation; end if;
  if code_input is not null then
   select percent into discount from pv_ops.promos where code=code_input and expires>now();
   if not found or exists(select from pv_ops.payments where customer=who and promo=code_input and state='Verified') then raise check_violation; end if;
  end if;
  price:=price*(100-discount)/100;
  if op='quote' then return jsonb_build_object('amount',price); end if;
  if price is distinct from (args->>'amount')::int or exists(select from pv_ops.payments where reference=ref and state='Verified')
    or (select count(*) from pv_ops.payments where customer=who and submitted>now()-interval '24 hours')>=5 then raise check_violation; end if;
  insert into pv_ops.payments(customer,plan,amount,reference,promo) values(who,selected,price,ref,code_input);
  insert into pv_ops.events(actor,customer,action,detail) values(actor,who,'Payment submitted',selected);
 elsif op is distinct from 'read' then raise check_violation; end if;
 select * into e from pv_ops.entitlement(who);
 select jsonb_build_object('plan',e.tier,'kind',e.kind,'expires',e.expires,'cap',e.cap,
  'used',coalesce((select used from pv_ops.meters where customer=who and bucket=e.bucket),0),
  'reset',case when e.kind='Trial' then e.expires else (date_trunc('month',now() at time zone 'UTC')+interval '1 month') at time zone 'UTC' end,
  'eligible',not team and account is not null and not exists(select from pv_ops.subscriptions where customer=who or trial_account=account),
  'connected',account is not null,'paused',exists(select from pv_ops.holds where id=who),
  'payments',case when team then '[]'::jsonb else coalesce((select jsonb_agg(x) from
    (select id,plan,amount,right(reference,4) as reference,state,submitted,valid_until from pv_ops.payments where customer=who order by submitted desc limit 30) x),'[]') end)
 into result;
 return result;
end $$;
revoke all on function public.commercial from public,anon;
grant execute on function public.commercial to authenticated;
revoke all on all functions in schema pv_ops from public,anon,authenticated;

create or replace function public.enforce_studio() returns trigger
language plpgsql security definer set search_path=pg_catalog as $$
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
   if actor is not null and coalesce(access_level,'') not in ('Editor','Manager') and not (new.studio is not distinct from previous and exists(select from pv_ops.operators where id=actor)) then raise insufficient_privilege; end if;
   if new.studio#>'{control,members}' is distinct from previous#>'{control,members}' then raise insufficient_privilege; end if;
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
 -- Never trust plan values from a customer. A stale cached tier may be carried on a save.
 if tier not in ('Free','Studio','Agency') or (tier<>coalesce(previous#>>'{control,plan}','Free')
  and tier<>(select e.tier from pv_ops.entitlement(new.owner_id) e)) then raise insufficient_privilege; end if;
 select e.tier into tier from pv_ops.entitlement(new.owner_id) e;
 if new.studio is not null and (new.studio ? 'control' or tier<>'Free') then
  new.studio:=jsonb_set(new.studio,'{control}',jsonb_build_object('plan',tier,'members',coalesce(new.studio#>'{control,members}','[]'::jsonb)));
 end if;
 limits:=case tier when 'Free' then array[3,100,10,2] when 'Studio' then array[15,500,100,5]
  when 'Agency' then array[60,2000,500,15] end;
 if limits is null then raise exception 'Unknown tier'; end if;
 counts:=public.studio_counts(new.studio);
 before_counts:=public.studio_counts(previous);
 for i in 1..4 loop
  if counts[i]>limits[i] and counts[i]>before_counts[i]
    then raise check_violation using message='Workspace plan limit reached'; end if;
 end loop;
 return new;
end $$;

create or replace function public.platform_console(op text,target uuid,reason text,expected integer) returns jsonb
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
  select (select e.tier from pv_ops.entitlement(owner_id) e),revision into tier,rev from public.workspaces where owner_id=target for update;
  if not found or rev is distinct from expected or coalesce(length(trim(reason)),0) not between 3 and 160 then raise check_violation; end if;
  if op='Pause' then insert into pv_ops.holds values(target);
  elsif op='Resume' then
   delete from pv_ops.holds where id=target;
   if not found then raise check_violation; end if;
  elsif op='Draft' then
   price:=case tier when 'Studio' then 99900 when 'Agency' then 299900 end;
   if (select kind from pv_ops.entitlement(target))<>'Paid' or price is null or exists(select from pv_ops.holds where id=target) then raise check_violation; end if;
   insert into pv_ops.drafts values(target,month_start,tier,price);
  else raise check_violation; end if;
  insert into pv_ops.events(actor,customer,action,detail) values(actor_id,target,op,trim(reason));
 end if;
 return jsonb_build_object('checked',clock_timestamp(),'period',month_start,
 'customers',coalesce((select jsonb_agg(jsonb_build_object('id',owner_id,'name',name,'plan',(select e.tier from pv_ops.entitlement(owner_id) e),
 'revision',revision,'paused',h.id is not null,'usage',public.studio_counts(studio)) order by name) from public.workspaces left join pv_ops.holds h on owner_id=h.id),'[]'),
 'events',coalesce((select jsonb_agg(e order by seq desc) from (select * from pv_ops.events order by seq desc limit 200) e),'[]'),
 'drafts',coalesce((select jsonb_agg(d order by period desc) from pv_ops.drafts d),'[]'));
end $$;

commit;
