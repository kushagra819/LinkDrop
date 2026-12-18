-- A workspace belongs to one verified Auth identity in this release.
begin;
alter table accounts add constraint accounts_owner_fk foreign key(user_id)
  references auth.users(id) on delete restrict not valid;
-- Existing unassigned rows remain quarantined. Require an owner on new writes.
alter table accounts add constraint owner_required check(user_id is not null) not valid;
create index accounts_owner on accounts(user_id);
create index contacts_account on contacts(account_id);
create index automations_account on automations(account_id);

do $$
declare t text;
begin
  foreach t in array array['accounts','automations','contacts','conversation_state',
    'message_log','send_queue','tracked_links','link_clicks','processed_comments'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
end $$;
drop policy processed_comments_policy on processed_comments;
drop policy "Allow public select for redirect" on tracked_links;
drop policy "Allow service role insert" on tracked_links;
drop policy "Allow public insert for clicks" on link_clicks;
drop policy message_log_policy on message_log;
create policy own_events on message_log for select to authenticated using (
  exists (select 1 from contacts c join automations a on c.account_id=a.account_id
          where c.id=message_log.contact_id and a.id=message_log.automation_id)
);
-- Original accounts, contacts, automations and click policies check auth.uid().
grant select(id,user_id,ig_username,ig_user_id,created_at) on accounts to authenticated;
grant select, update(tags) on contacts to authenticated;
grant select on automations to authenticated;
grant insert(account_id,name,trigger_type,media_scope,media_id,keywords,public_reply_variants,
  message,links,requires_follow,follow_prompt_message,is_active),
  update(name,trigger_type,media_scope,media_id,keywords,public_reply_variants,
  message,links,requires_follow,follow_prompt_message,is_active) on automations to authenticated;
grant select(automation_id,status) on message_log to authenticated;
grant select(automation_id) on link_clicks to authenticated;
create table workspaces (
  owner_id uuid primary key default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 80)
);
alter table workspaces enable row level security;
revoke all on workspaces from public, anon, authenticated;
grant select,insert(name),update(name) on workspaces to authenticated;
create policy workspace_owner on workspaces to authenticated
  using (owner_id=auth.uid()) with check (owner_id=auth.uid());
commit;
