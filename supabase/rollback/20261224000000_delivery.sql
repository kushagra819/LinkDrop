-- Stop new writes and drain the queue first. Preserve delivery receipts.
begin;
lock table public.instagram_outbox in access exclusive mode;
do $$ begin
 if exists(select from public.instagram_connections where delivery_paused) then
  raise exception 'Review paused accounts before removing pause controls';
 end if;
 if exists(select from public.instagram_outbox where state in ('waiting','sending') or not synced) then
  raise exception 'Resolve active or unsynced deliveries before rollback';
 end if;
end $$;
-- Preserve archived customer history and its deletion trigger. Remove the
-- writer only. Re-application uses the retained table and index.
drop function public.commit_instagram_history;
drop function public.due_instagram_deliveries;
drop function public.reserve_instagram_send;
drop function public.queue_instagram_comment;
drop table public.instagram_outbox;
drop function pv_ops.delivery_status;
drop index public.ig_receipts_recent;
alter table public.instagram_connections drop column delivery_paused,drop column rate_start,drop column rate_count,drop column rate_until;
commit;
