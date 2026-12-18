begin;
create table instagram_connections (
 owner_id uuid primary key references auth.users on delete cascade,
 instagram_id text unique not null,
 username text not null,
 ciphertext text not null,
 expires_at timestamptz not null,
 probe_id text,
 probe_media text,
 probe_time timestamptz,
 armed_at timestamptz,
 media_id text,
 tester_id text,
 rule_id text,
 revision integer
);
create table instagram_receipts (
 comment_id text primary key,
 owner_id uuid not null references auth.users on delete cascade,
 status text not null default 'Processing',
 created_at timestamptz not null default now()
);
alter table instagram_connections enable row level security;
alter table instagram_receipts enable row level security;
revoke all on instagram_connections,instagram_receipts from public,anon,authenticated;
grant all on instagram_connections,instagram_receipts to service_role;
grant select on workspaces to service_role;
commit;
