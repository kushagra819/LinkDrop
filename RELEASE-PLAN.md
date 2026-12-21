# Local release plan

No GitHub activity or deployment has been authorized for this review. The original working directory is a downloaded copy. Do not upload that directory. The standalone source candidate is under .release/studio. Use the source-only archive for review. Preserve LICENSE. Never include local environment files or real contact exports.

## Proposed PR order after authorization

1. Studio baseline. Dashboard, onboarding, CRM, simulator, owner-scoped schema and login code. Mark provider sign-in and recovery as locally mocked. Confirm the destination repository and commit identity first. Use a private repository, a feature branch, review and manual deployment approval. Do not enable auto-deploy.
2. Offline quality checks. Add CI after local validation with no secrets, read-only permissions, locked installs and pinned actions. Require unit tests, isolation tests, lint, build and smoke checks. Add mobile and accessibility coverage. Refresh the deprecated ESLint toolchain separately.
3. Data lifecycle. Add versioned CRM import with preview and duplicate checks, opt-out tracking, export and deletion tests. Replace whole-workspace snapshots with tenant-owned contacts, rules and events before concurrent production use.
4. Reliability. Implement retry classification, delivery reconciliation, per-account limits, event deduplication, retention and redacted error reporting against a fake provider. Keep actual sends off.
5. Authenticated staging requires Supabase and HTTPS. Verify two real identities, provider rate limits, password recovery, expiry, revocation, backups and deletion. Browser storage is for fictional data only. Validate provider settings independently of UI restrictions.
6. Instagram pilot requires Meta access. Review OAuth scopes, callback, token lifecycle and revocation, account mapping, replay handling, payload limits, explicit tester consent and media selection. Verify a signed probe first. Enable one controlled test only after separate approval. Keep pilot code out of the studio release.
7. Commercial readiness requires independent security review, provider approvals, operational monitoring, privacy review, billing and restore drills. No production claim follows from local tests.

## Review boundaries

The preflight checks common credential patterns and filters files. It does not prove absence of secrets. Inspect the exact diff and Git history before publishing. Check dependency advisories again when an online check is authorized. Do not use upstream reviewer assignments, funding settings or the old cron job. Rebuild the candidate after changes in a fresh output directory. Local check results apply only to the reviewed snapshot.
