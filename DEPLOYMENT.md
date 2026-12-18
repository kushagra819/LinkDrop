# Private pilot release

Use a clean allowlisted snapshot from node prepare-studio.cjs. The source snapshot excludes the deferred social integration, local databases, downloaded files, environment overrides and dependencies. Run npm ci with Node 22 and the lockfile in a clean checkout. Keep the fixture launcher and drill scripts out of hosted startup. Only use npm start after npm run build.

## Before staging

* Run npm run verify and npm run backup:drill on a trusted local machine with PostgreSQL 17 tools. Run the Chrome tests per README. Check dependency advisories before promotion.
* Provision a separate database, disable anonymous users and open signup, configure verified identities and provider rate limiting. Apply ordered migrations once, after a verified backup. Verify access with separate test tenants and an operator. Confirm anonymous and cross-workspace reads are denied. Never use a privileged database key for web requests.
* Inject NEXT_PUBLIC_SITE_URL and PILOT_SUPABASE_URL as HTTPS origins without trailing slashes, PILOT_SUPABASE_ANON_KEY as the project publishable key, NEXT_PUBLIC_CONTACT_EMAIL and OPERATOR_NAME before building. Run npm run preflight using those environment variables. It checks formatting offline. Keep the optional schedule worker disabled for this release.
* Use HTTPS, set trusted host and request limits at the hosting edge, keep authenticated responses out of shared caches and enable redacted error alerts. Verify sign-in, recovery, session expiry, team removal, privacy erasure, operator checks, downtime handling and sign-out in staging. Review privacy terms and set documented retention periods and deletion procedures before accepting client data.
* Preserve the prior build and migration list. On regression pause writes, roll back the app only if schema-compatible, validate the restored copy in isolation and reconcile newer writes and erasures before any cutover. Never overwrite a live database during a drill.

## Backup operations

This small-database utility requires PostgreSQL client tools. Set PGHOST, PGPORT, PGUSER and PGDATABASE explicitly and use a protected PostgreSQL password file. For remote connections require verified TLS. Provide PV_BACKUP_KEY as a separately protected random 32-byte hex key. Losing it prevents recovery. Do not put secrets in shell arguments, Git or the web environment.

Run node backup.cjs save PATH.pvdb with a unique filename in protected storage. Run node backup.cjs verify PATH.pvdb to authenticate the encrypted file and parse its archive index. For a recovery test use a separate trusted PostgreSQL cluster, PGHOST 127.0.0.1 and a new PGDATABASE beginning pv_restore_. Prepare matching roles and extensions first. Run node backup.cjs restore PATH.pvdb. It creates a new database and restores without original ownership. Review permissions and row policies before use. Restore only trusted archives.

The utility buffers up to 128 MiB of compressed pg_dump output. It covers a single accessible database, excluding cluster roles, external files and hosted identity configuration. Managed provider backups need separate verification. Schedule daily protected copies and regular restore drills before hosting. This repository installs no unattended jobs. Restrict backup access, track deletion requests and expire older copies according to the agreed policy.
