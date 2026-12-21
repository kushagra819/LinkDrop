# LinkDrop pilot launch checklist

## Local changes and rollout

The application checks compact UTF-8 JSON at 4,000,000 bytes. PostgreSQL permits 5,000,000 bytes for its expanded JSONB text. Next server actions allow 5 MB including framing. Keep the webhook input limit separate. Never truncate messages to meet the limit. Before rollout, back up, apply migrations through 20261226000000_workspace_capacity.sql, then deploy the app. Rolling back to the older size check requires verifying every workspace fits first.

Run npm run verify and npm run backup:drill on a local test machine. The browser fixture uses synthetic authentication with an in-memory database. For interactive checks use LOCAL_CHROME_TEST=1 when running node pilot-smoke.cjs. The temporary server listens only on loopback. No Instagram deliveries or bank transfers are made.

Before inviting clients, verify with two independent accounts on staging, including signup, email confirmation, OAuth reconnect, webhook signatures, trial activation, payment review, role changes and a backup restore. Test concurrent webhook bursts, worker retries, token renewal, provider request ceilings and cold starts. Do not promise throughput from a sequential test.

## Capacity for the first ten customers

The database and deployed Next handlers already provide server facilities. A reliable scheduled worker is also required. Monitor function credits, worker lag, delivery failures, storage and database egress per workspace. Ten 4 MB snapshots represent 40 MB of compact state before indexes, logs, queues, backups and usage records. Repeated full snapshot reads and writes can cost more than storage. At 80% capacity, review retained history and plan an expansion.

Next architecture step is indexed per-workspace tables for contacts, messages and delivery events. Backfill in batches, compare counts and owner permissions, verify read parity, then switch over with pagination. Keep a recoverable snapshot. A bigger server alone cannot remove the current per-workspace cap.

## Hosting options to evaluate later

1. Keep the existing full-stack deployment for the pilot if credits allow. Inspect the public page signed out. Check provider badge settings separately from the host name. A domain you own can hide the hosting suffix. Recheck the privacy disclosure whenever the provider changes.
2. For a separate public marketing site, test a static build on a free host with links to the authenticated application. Estimate half a day to one day. This leaves the dashboard on the original host.
3. For a full move, test [Cloudflare Workers with OpenNext](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/). Budget two to five engineering days for a compatibility spike, OAuth and webhook URL changes, secret provisioning, proxy, server actions, scheduled jobs and rollback. Check [runtime limits](https://developers.cloudflare.com/workers/platform/limits/) with real builds and payloads before selecting a plan. Retain Supabase. Do not change live URLs until the trial environment passes.

## Google login proposal

Use [Supabase Google sign-in](https://supabase.com/docs/guides/auth/social-sign-in/auth-google). Configure one Google OAuth web client for LinkDrop with the Supabase provider callback. Keep the secret in Supabase. Add login and registration buttons only when configured. Use a server-side code exchange with a fixed dashboard destination, preserve existing recovery and email login, and test sign-in cancellation, existing verified email, first workspace creation, duplicate prevention and sign-out. Google authentication does not replace Instagram authorization.
