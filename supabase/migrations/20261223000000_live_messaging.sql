begin;
-- Only the server can write eligibility, pending steps and dispatch state.
alter table public.instagram_connections
 add column messaging jsonb not null default '{}'::jsonb,
 add column message_version bigint not null default 0,
 add column wake_at timestamptz,
 add column renew_after timestamptz;
create index instagram_wake on public.instagram_connections(wake_at) where wake_at is not null;
create index instagram_renew on public.instagram_connections(renew_after) where renew_after is not null;
create function public.commit_instagram_state(p_owner uuid,p_account text,p_version bigint,p_revision bigint,p_state jsonb,p_studio jsonb,p_wake timestamptz,p_activation timestamptz)
returns boolean language plpgsql security invoker set search_path=pg_catalog as $$
begin
 if octet_length(p_state::text)>1500000 then raise exception 'queue full'; end if;
 perform 1 from public.instagram_connections where owner_id=p_owner and instagram_id=p_account
 and message_version=p_version and armed_at is not distinct from p_activation for update;
 if not found then return false; end if;
 update public.workspaces set studio=p_studio where owner_id=p_owner and revision=p_revision;
 if not found then return false; end if;
 update public.instagram_connections set messaging=p_state,message_version=message_version+1,wake_at=p_wake where owner_id=p_owner;
 return true;
end $$;
revoke all on function public.commit_instagram_state from public,anon,authenticated;
grant execute on function public.commit_instagram_state to service_role;
create function pv_ops.reset_ig_messages() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if new.instagram_id<>old.instagram_id or (new.ciphertext<>old.ciphertext and new.armed_at is null and new.rule_id is null and new.messaging='{}'::jsonb) then
  new.messaging:='{}';
  if new.instagram_id=old.instagram_id then
   select coalesce(jsonb_object_agg(key,'{"blocked":true,"seen":[],"jobs":[]}'::jsonb),'{}'::jsonb)
   into new.messaging from jsonb_each(old.messaging) where value->>'blocked'='true';
  end if;
  new.wake_at:=null;new.message_version:=old.message_version+1;
 end if;
 return new;
end $$;
create trigger reset_ig_messages before update on public.instagram_connections for each row execute function pv_ops.reset_ig_messages();
commit;
