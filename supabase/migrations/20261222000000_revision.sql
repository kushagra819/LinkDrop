begin;
-- Keep the optimistic concurrency counter under database control for all clients.
create function pv_ops.version_workspace() returns trigger language plpgsql set search_path=pg_catalog as $$
begin
 if tg_op='INSERT' then new.revision:=0;
 else new.revision:=old.revision+1;
 end if;
 return new;
end $$;
create trigger version_workspace before insert or update on public.workspaces
 for each row execute function pv_ops.version_workspace();
commit;
