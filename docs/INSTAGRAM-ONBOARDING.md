# Instagram onboarding

The workspace owner verifies their LinkDrop email, names the workspace, selects Connect Instagram and authorizes one professional profile through Meta. The client supplies no developer credentials. External profiles still need the appropriate LinkDrop app permissions and provider approval. This flow uses the existing Meta configuration ID.

The owner can prepare a reply before authorization. A connected owner who saves a quick reply continues to the selected rule and media picker. Confirmation is mandatory. After enabling, use a second account to comment the exact keyword and confirm the public response and DM separately. Never infer receipt from API acceptance alone.

## Troubleshooting

- If authorization was cancelled or expired, restart it in the same tab. Select just one eligible account.
- Check Meta access lists profile, comment and messaging grants, account assignment, subscription and inbox read access. Unconfirmed permissions require review. A saved token doesn't prove delivery.
- Restore event access reissues the subscription for the owner's saved profile without clearing rules. Full reconnection clears the existing upload selections and queued conversation state.
- Paused delivery and disabled sending are separate from expired authorization. Resume only after reviewing pending work.

## Direct Instagram Login feasibility

[Meta's Instagram Login guide](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login) describes professional accounts without a linked Facebook Page. A second provider is feasible. Keep the current Meta path for existing connections. Before adding another button, verify the option in LinkDrop's Meta dashboard and register a separate allowed callback. Request only instagram_business_basic, instagram_business_manage_comments and instagram_business_manage_messages.

Use a provider identifier on each connection, bind it to the OAuth state and route identity lookup, token exchange, refresh, media, messaging, subscription and revocation through that provider. Keep the existing Facebook exchange worker away from Instagram tokens. Verify account ID mapping and event signatures before migrating existing connections. Test both login paths with separate profiles and obtain required access for external users before advertising this option.
