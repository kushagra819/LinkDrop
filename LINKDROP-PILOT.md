# LinkDrop pilot checklist

## Verified

- [x] The GitHub repository and Supabase staging project exist. Eight migrations were applied.
- [x] Meta app 1142046418824405 has basic, comment and message permissions marked ready for testing.
- [x] Chrome shows @ygbchesss as an Instagram Business profile.
- [x] The developer dashboard is accessible in Chrome. The LinkDrop-IG invitation was accepted by @ygbchesss and Meta no longer shows the Instagram Tester role as pending. OAuth connection is still required.
- [x] Local tests passed. The webhook verification token and encryption key are stored in the ignored local environment.

## Account and staging work

1. [x] Meta unlocked Unified Login after portfolio setup. External business verification and advanced permissions remain separate.
2. [ ] Verify the owner email with Supabase Auth. Set a private password, sign in, verify the user ID and assign the operator role only to that identity. Check password recovery with a numeric email code. Test another workspace and verify it cannot open the operator console or read the owner's data.
3. [ ] Review Supabase advisor warnings and public signup controls. Keep anonymous login disabled. Check rate limits and email delivery before customer onboarding. Add https://linkdrop-5nii.netlify.app/login to the Supabase redirect allowlist.
4. [ ] Private staging exists at https://linkdrop-5nii.netlify.app on Netlify Free. Test authenticated sessions. Make callbacks accessible to Meta only after approval. Keep service credentials server-only.
5. [ ] Create a Unified Login configuration with minimum permissions. Set META_CONFIG_ID, Meta app ID, server secret and supported API version. Allow https://linkdrop-5nii.netlify.app/dashboard/instagram/callback for OAuth and https://linkdrop-5nii.netlify.app/api/instagram for comments. Verify /privacy, /terms and /data-deletion.
6. [ ] With sending off, enable the pilot on isolated staging and sign in as the workspace owner. Connect @ygbchesss. Verify the comments subscription, connection identity and expiry.

## First controlled delivery

- [ ] Use one test post or reel, one consenting second account and one active comment rule. Use a simple keyword such as PRICE. Leave follow gates, multi-step flows and optional public replies off.
- [ ] With the pilot disarmed, comment exactly LINKDROP TEST from the second account. Verify the tester ID, media ID and timestamp. No message should be sent.
- [ ] Only after approval for live delivery, enable sending and arm the matching rule with a probe less than ten minutes old. Repeat the probe if it expired. The test expires after an hour and workspace edits invalidate it.
- [ ] Comment PRICE once. Confirm the private reply on the receiving account and the receipt in LinkDrop. Verify duplicate suppression and that unmatched comments do not trigger replies. Disarm and disable sending.

## Before external customers

- [ ] Verify the implemented one-comment capture in CRM, Inbox and Analytics with a signed Meta event. Choose Capture only within ten minutes of the probe. Refresh the dashboard after commenting. Check one lead, one inbound message and one matched comment. Re-arm for each new test.
- [ ] Add token renewal, revocation, cleanup and failure monitoring. Enforce workspace suspension on live delivery. Verify data export and erasure cover connected account records.
- [ ] Complete applicable Meta review and business verification. Validate production backups, access controls and provider terms. Replace self-selected paid plans with trusted entitlements before charging.
