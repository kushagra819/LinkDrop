# LinkDrop

Instagram automation, inbox and CRM for teams. This is a private pilot.

## Local preview

Use Node 22. Run `npm ci` and `npm run dev`, then open [Studio](http://localhost:3000/studio) with fictional records. Run `npm run verify` for automated checks. See [deployment and recovery](DEPLOYMENT.md) before staging.

## Workspaces

Each verified identity owns one workspace and can join others. The local studio saves data in the browser. Keep the MIT notice with distributions.

## Workspace administration

Open /studio and select Admin. Use the role preview to compare permissions. Local members are fictional and all data is editable in browser storage.

On /dashboard, apply the team_limits migration before enabling sharing. Owners add teammates by verified account UUID under Admin → Team. Check the ID independently before granting access. Everyone including viewers can read the entire workspace and export reports. Editors can change operational data. Managers can also edit the business profile. Only owners control membership and plans. Removing a member blocks future database access. Copies already loaded or exported remain with the recipient.

Plans are self-selected for pilot testing. Prices are illustrative. No invoices, payments or email invitations are sent. Before charging customers, move plan assignment to a trusted billing service. Limits count active automations, saved contacts, scheduled jobs and seats including the owner. Existing over-limit workspaces can reduce usage. Downgrades require fitting within all new limits. The existing 700 KB save limit still applies.

## Local checks without accounts

Use Node 22 and npm. Run `npm ci`, `npm test`, `npm run build`, then `node pilot-smoke.cjs`. The smoke test starts the production build on loopback port 39841 and a local synthetic Auth and REST service. Do not use real credentials for this test. The SQL test runs in memory using PostgreSQL via PGlite and a stub for auth.uid(). No external accounts, payments or domain are needed. Run `npm run dev` to use the simulator at /demo.html. Without pilot credentials the login page offers only the simulator.

## Isolated staging setup

1. Use a new empty Supabase project or local Supabase instance. Disable public signups and anonymous authentication in Auth before provisioning verified pilot users. Enable provider login rate limits. The application has no sign-up page, but provider settings control the public Auth endpoint.
2. Apply all pending files under supabase/migrations in timestamp order before adding users or data. The original upstream migration disabled row security. The local copy now keeps tables private between migrations. Never run it alone against live client data. On an existing installation back up first and review any custom grants, owners and policies. Skip migrations already applied. Audit existing non-null owner IDs too. Unassigned accounts stay hidden. Assign only after independently verifying ownership, then validate the owner_required and accounts_owner_fk constraints.
3. Copy .env.example to .env.local and supply the project URL and public anon/publishable key. The studio needs no service-role key. Use npm run dev on localhost. For a hosted preview use HTTPS and set the same variables in the host. Do not share credentials in chat.
4. Provision two test identities with distinct synthetic data. Sign in to each in separate browser profiles. Save distinct business names, reload, switch users, check contact and analytics visibility, sign out, and repeat after session expiry. Confirm the old webhook, cron and redirect paths return 404. Test provider rate limits and session refresh on the actual host.
5. Verify provider settings, account recovery, backups and deletion before using customer data.


## Phase 1B staging

Configure the Supabase recovery email template to include the one-time code using `{{ .Token }}`. The pilot accepts 6–10 digits. Set a short code expiry and provider-level throttling. Test email delivery, expiration, code reuse, global sign-out and password change on a disposable account. Revoking refresh tokens does not immediately invalidate every existing access token.

The login backstop allows eight requests per minute per normalized email per running process. Recovery allows two sends and five verification attempts. These counters reset at restart and do not cover direct provider calls. Configure provider limits and a shared gateway before allowing public traffic. Do not use a real customer list during testing.

Use a provider-issued HTTPS staging URL. Set NEXT_PUBLIC_SITE_URL and NEXT_PUBLIC_CONTACT_EMAIL at build time, and both PILOT_SUPABASE variables on the server. Keep the staging project separate from production. Test with two verified pilot users. A domain purchase is unnecessary for this test. The archived version remains under the original MIT notice.

## Phase 2 local workspace

Run `npm run build` then `npm start -- -H 127.0.0.1 -p 3212` and open http://127.0.0.1:3212/studio. No paid service or account is needed. Studio Olive is fictional. Set up a workspace to replace its sample records with a business profile and one editable draft. Use synthetic data only. This route uses localStorage in the current browser profile and origin. It is separate from protected workspaces. Clearing site data removes edits. Export contacts before resetting or switching browsers.

Under Automations, create or edit a rule, set it to Active and select Test. Recording a simulation updates activity and matched contacts. The preview itself never writes a lead. Follow status and clicks are simulated. A follow-up date marks a contact due, without sending reminders. CSV export respects current filters.

For authenticated staging apply every migration in order including 20261217010000_studio.sql. The same studio runs under /dashboard with the authenticated owner and a revision check. Pilot data is stored as one bounded JSON snapshot per owner. The older account-based tables and views are independent and not synchronized. A stale revision requires a reload. This snapshot format is for low-volume testing.


## Phase 5 release and scheduling

Analytics compares simulated trigger tests with the preceding equal-length period, using the browser calendar. Click rate counts opening replies only. The lead stage breakdown always covers all current contacts. Import UTF-8 comma-separated contacts under 500 KB, up to 1,000 rows. A handle is required. Keep the preview open to inspect skipped rows before confirming. Existing handles are skipped. The local studio contains fictional data only.

Schedule adds messages exclusively to the simulated inbox. Dates are entered in local time and saved as UTC milliseconds. While open, the workspace checks every 15 seconds and catches up on reopening. Clock advance remains available for testing flow delays. The local browser is never a background delivery service. Use one tab for local tests. In-app notifications can be acknowledged independently from thread unread status.

### Deployment checklist

- Use a private preview first. Install the lockfile with npm ci, run npm run verify, then npm start on the assigned port. Use Node 22. Do not expose development servers.
- Use a fresh isolated database and apply every migration in order. Test a backup restore before upgrading existing data. Set the URL, contact address, server-only Supabase configuration, closed registration and message templates. Require HTTPS. Confirm two-owner isolation with real staging identities. Never use real customer records in the public simulator.
- Optional authenticated scheduler: configure SCHEDULER_SECRET with at least 32 random bytes encoded as hex and SUPABASE_SERVICE_ROLE_KEY only on the server. Configure a trusted scheduler to POST /api/schedule every minute with the secret as a Bearer token. Do not pass it in the URL. Omit both variables to disable this endpoint. This worker executes only simulated inbox activity for authenticated workspaces. It handles up to ten due workspaces per call and uses revision checks. Reload stale dashboard tabs after background changes. Monitor non-200 responses, repeated failures and queue age. Stop the scheduler before rollback and restore a compatible database snapshot if needed.
- Before public release, finish desktop and mobile checks in BROWSER-CHECKS.md, rerun a current package audit, verify provider limits, tenant recovery, session revocation and deletion, and review privacy and retention. Workspace JSON is capped at 700 KB. Move to normalized storage before high volume use.

## Controlled Instagram test

Use an isolated pilot project and synthetic test accounts. The local /studio simulator never sends. The signed-in /dashboard uses separate rules. Apply the migrations including 20261218000000_instagram_pilot.sql before connecting. Never expose the service role key or app secret to a browser. Use a random 32-byte encryption key and a different random verification token. Preserve the encryption key across restarts.

1. Set INSTAGRAM_PILOT_ENABLED=true only on the isolated pilot. Configure the variables in .env.example in the HTTPS test deployment. Set META_GRAPH_VERSION to the version enabled for the app, e.g. vNN.0 with NN replaced by the actual version. Start with INSTAGRAM_PILOT_SEND=false. Use your exact HTTPS origin without a trailing slash as NEXT_PUBLIC_SITE_URL. Rebuild after changes.
2. Configure Unified Login in Facebook Login for Business. Use the Meta app ID and its secret, and store the Instagram configuration ID in META_CONFIG_ID. Check instagram_basic, instagram_manage_comments and instagram_manage_messages. Allow the exact callback /dashboard/instagram/callback and configure the comments webhook /api/instagram on that origin. Set the matching verification token. Confirm both test accounts are eligible. Select one Instagram account only. The pilot caps local authorization at 24 hours.
3. Sign in to /dashboard. Save an active keyword rule for a post or reel. Turn off the follow gate. Replace all sample URLs and review both replies. Open Instagram and authorize the professional account. Confirm the displayed username and media.
4. With sending stopped, use the second test account to comment exactly LINKDROP TEST on the selected media. Refresh the Instagram page. Confirm the time, sender ID and media independently. A probe never proves ownership by itself. Do not use an unknown sender. If missing, check the signed comments subscription and account ID mapping.
5. Within ten minutes choose that media and matching rule, enter the tester ID, check the consent box and choose Capture only. Post a new matching top-level comment. Reload CRM, Inbox and Analytics to check the saved event. One match consumes the test. Only with approval for real messages, enable INSTAGRAM_PILOT_SEND=true and restart. Repeat the probe and select the real reply option. Verify receipt on both devices and turn off the server switch.
6. No automatic retries for uncertain deliveries. Reconcile against Instagram. This pilot does not sync live contacts into simulated analytics, refresh tokens automatically, handle incoming DMs or support follow gates. Remove the connection and revoke access at Instagram when finished. Do not onboard clients until live validation, provider approvals, retention controls and production monitoring are in place.

## Phase 4 local workflows

Open /studio, then Templates. Choose Appointment requests, set the rule to Active, and choose Edit conversation flow. Drag steps or use the arrow controls. The opening reply always runs first. A Branch tests the last answer for a case-insensitive substring. Matches continue down the list. The other path ends or jumps forward. Handoff is terminal and leaves a private note. Undo and redo cover step edits until the editor closes. Bookmark any saved automation to reuse it as a template.

Save and choose Test, then record a matching booking comment. In Inbox, simulate a customer reply of yes, then a fictional phone number. Check Contacts → Pipeline for the Qualified lead. Lead scores use stage, email, phone and simulated link clicks. Follow-up dates are filters, not notifications.

Delayed steps resume when due or via the local test clock. Manual business replies and closing a conversation stop that flow. Internal notes preserve its state. Pausing a rule blocks continuation until reactivation or manual stop. Pending conversations retain their original step snapshot. Each contact has at most one pending sequence. A workspace is limited to 700 KB, including messages. Use test data only. Local records are visible to anyone sharing this browser profile. No inbox actions send Instagram messages. Multi-step rules are excluded from the provider pilot.

## Platform operations

Run npm run build then npm run platform:local in an unconfigured local checkout. Open http://127.0.0.1:3218/platform and /studio. Only run this test server on a trusted machine. It binds to loopback and grants local users access to a fictional operator session. Its in-memory PostgreSQL data resets on restart. The separate browser studio still uses local storage. Never expose the fixture runner as a hosted server.

Normal Next builds use the signed-in API. Apply the migrations and provision an independently verified operator UUID via a trusted database administrator in pv_ops.operators. Workspace roles cannot grant this privilege. Remove the row to revoke access. The dashboard displays aggregate usage and names without conversation or contact contents. Audit history retains actor IDs, timestamps and reason text. Avoid entering sensitive information. Establish retention before live use.

Pause blocks workspace writes, including team edits. It does not disable provider accounts, sign-ins or external processing. Drafts snapshot a monthly INR amount in paise once per workspace and UTC month. No collection, taxes, proration, reconciliation or provider webhooks are enabled. Health shows current foreground checks, without background alerting.

For isolated browser QA install Playwright 1.63.0 under .local-tests with npm install --prefix .local-tests playwright@1.63.0 and use installed Chrome. Run node platform.browser.cjs against a fresh local fixture server. Tests modify only sample data.
