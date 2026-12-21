# LinkDrop Instagram messaging

## Local verification

Keep INSTAGRAM_OUTBOX, INSTAGRAM_MESSAGING and INSTAGRAM_TOKEN_EXCHANGE off for offline work. Run `npm test`, `npm run lint`, `npm run build`, then `node pilot-smoke.cjs`. These use synthetic accounts, local Postgres-compatible storage and stubbed Meta responses. No real credentials are needed. The offline tests do not establish permission to message real customers.

## Later activation checklist

1. Back up staging and apply the migrations in order through 20261224000000_delivery.sql. The queue and reply eligibility are private to the server. Never expose the service key or worker secret to a browser.
2. Check the existing HTTPS site origin, Meta login, Instagram messaging permissions, webhook signature secret and comments and messages subscriptions. Run the existing preflight with the deployment environment. Configure a dedicated random INSTAGRAM_WORKER_SECRET of at least 32 characters. Set INSTAGRAM_TOKEN_EXCHANGE=true to attempt long-lived Facebook Login exchanges. Set INSTAGRAM_MESSAGING=true to process incoming text DMs. INSTAGRAM_PILOT_SEND=true enables actual delivery. Use a controlled test account first.
3. Run a scheduler once a minute that sends POST /api/instagram/worker with the Authorization header set to Bearer followed by a space and the worker secret. Use HTTPS outside loopback. For a local instance only, export the same worker secret in the terminal and run `npm run instagram:worker` with LinkDrop on 127.0.0.1 port 3000. The runner stays in the foreground until stopped. A scheduler pointing at live credentials can send real messages. No hosted scheduler is installed. Monitor non-200 responses and the returned counts. Each tick checks ten due connections per task and runs up to five dispatch iterations per connection. Large queues may run late.
4. Reconnect the Instagram professional account and re-enable selected posts and reels. Existing connections need this for message subscriptions and renewal scheduling. Reconnecting clears active flows and queued DMs. Check the Instagram settings page for expiry. A failed exchange leaves the original token in place. Meta can refuse extensions, revoke access or require a fresh login. Expired tokens require reconnection.
5. Verify with two independent accounts. Confirm the right owner sees each incoming text and only that owner can reply or cancel. Confirm the recipient sees exactly one message. Test a delay with the dashboard closed, cancellation, STOP, START, expiry and a paused rule. Check Instagram directly for uncertain delivery.

## Behavior

- Only a signed inbound Instagram text DM opens the 24-hour window. A public comment alone does not. The owner can send or schedule a text DM from Inbox. Schedule in the dashboard remains for internal activity. DM scheduling is bounded by the current reply window and token lifetime.
- A confirmed comment rule on an enabled post or reel sends its opening private reply first. The next customer DM starts the steps. Only one flow per sender is active at a time. A new multi-step opening replaces the previous flow. An immediate manual reply stops automated steps. Separately scheduled messages must be cancelled individually.
- STOP, CANCEL or UNSUBSCRIBE cancels pending work and blocks further messages until START. A request already submitted to Meta cannot be recalled. A timeout is marked unconfirmed and is never automatically replayed. A Meta acceptance is not a read receipt.
- Treat private queue contents as customer data. Disconnect removes connection state including opt-outs. Review retention and deletion requirements before general availability. The queue is bounded by workspace and connection storage limits. Monitor capacity and handle failed webhook responses before expanding rollout.

## Phase 10 delivery recovery

Leave INSTAGRAM_OUTBOX=false until the private worker is configured and tested. After migrations and a backup, enable INSTAGRAM_OUTBOX=true in the same release as the worker. The switch moves continuous post and reel replies into the database queue. Legacy single tester probes still use their original synchronous path. Turning off the worker while queueing is enabled delays replies. Do not enable delivery until a scheduler is available.

- The webhook transaction saves the contact, inbox record, receipt and job together. A temporary database error requests redelivery with HTTP 503. A provider that never retries can still lose an event.
- Each worker request checks up to ten due jobs, up to five per account. The oldest eligible job per account gets priority over second jobs. A local safety limit allows 30 reservations per minute per connection across queued comments and inbox sends. These are application settings, not guaranteed Meta quotas. A DM and a public reply consume separate reservations.
- Explicit provider throttles trigger bounded backoff with up to five attempts per stage. Respect Retry-After. A timeout, interrupted in-flight request or unclear response requires checking Instagram manually. A stale claim is marked unconfirmed after two minutes. The worker never automatically replays an uncertain send. A failed public reply does not cause another DM.
- Under Dashboard → Instagram check access expiry and Comment delivery queue. Pausing delivery skips new comments and holds pending sends. Already submitted requests may finish. The application drops stale comment jobs after 24 hours when processed. The separate DM window still applies.
- The private archive moves older non-comment messages and notes from long Instagram conversations on messaging writes. Above 40 it retains 20 recent items plus all comment records in the workspace. Owners can load earlier messages in pages of 25. Removing a contact deletes its archived history. Active CRM records, comment analytics and rules still share the workspace size ceiling. Session and scheduled DM state still have a per-connection storage bound. Monitor these limits.
- Local SQL tests cover 10,000 queued rows, isolation and rollback. They do not measure hosted throughput. Before rollout, verify timeouts, scheduler frequency and costs, real permissions, and signed webhook delivery with two separate accounts.

### Rollback

Stop new intake, drain and synchronize pending jobs, and review any paused accounts. Stop the worker and disable sends before changing versions. Back up the database. Use supabase/rollback/20261224000000_delivery.sql only when the queue has drained. The script refuses active, unsynced or paused work. It keeps receipts and private history but drops completed queue metadata. It does not undo the earlier messaging migration. Keep delivery disabled until the selected version has been verified.

## Phase 12 automation and inbox controls

- Exact keywords are the default. Contains and Any require explicit approval in the editor plus the existing upload confirmation. Exclusions take priority. Contains uses case-insensitive substrings, including inside words. Editing a linked rule changes its authorization fingerprint. Remove and confirm the upload again after edits.
- Enter local start and end times in the editor. The review page displays UTC. Start is inclusive, end is exclusive. End also stops remaining automated steps. Use a blank schedule for continuous delivery.
- Replies default to once per account per upload activation. To allow repeats, choose 1 to 43,200 minutes. The cooldown starts at capture. An existing pending delivery still blocks another match. Duplicate event IDs remain blocked regardless of cooldown. A random public version is selected when queued and retained for retries.
- Assign a conversation to an editor, manager or owner. Assignment organizes work and grants no additional sending permissions. Only the connected owner sends real Instagram messages. Take over suppresses automated messages for that contact. Resume permits future triggers. In-flight requests cannot be recalled and separately scheduled manual follow-ups must be cancelled individually.
- Saved replies are shared across the workspace. Insert one in a draft to personalize {{username}} and review before sending. The library supports up to 50 entries.
- With the outbox enabled, Dashboard → Instagram → Automation history shows the last 50 queued comment matches, including private and public attempts. It excludes nonmatching comments, direct inbox messages and legacy synchronous sends.
- The Phase 10 delivery migration was extended locally before its first deployment. Apply the current file once to a fresh staging database after the earlier migrations. Do not rerun it on an already migrated database.
