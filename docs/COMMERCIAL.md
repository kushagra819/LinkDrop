# LinkDrop commercial pilot

## Offer to test

One Instagram profile per workspace. Free includes 100 monthly comment matches and three active rules. Let creators connect and prepare a reel before using their one 14-day Studio trial. Its 500 matches have a separate allowance. The goal is to see repeat use on a second campaign before asking for money. Show usage at 80% and explain the reset date. Use the lowest fitting tier for the next campaign. Do not promise delivery from match counts.

[Manychat](https://manychat.com/pricing) measures active contacts and uses a 14-day trial for Essential. [SuperProfile](https://superprofile.bio/pricing) offers unlimited free comment DMs with keyword restrictions. These are different units. Lead with control over the start date, multiple rules and predictable pricing. Test ₹999 for Studio and ₹2,999 for Scale per 30 days. Scale is called Agency internally.

Track trial starts, trials with a verified payment and current paid subscriptions in the operator view. These are cumulative counts for retained workspaces, including recent trials still in progress. For the first pilot, ask creators where they got stuck before trying a discount. Compare first renewal and support time alongside conversion. Avoid treating a discount redemption as proof that customers will renew.

## Before taking money

- Back up the database. Apply pending migrations in order through 20261226000000_workspace_capacity.sql before enabling plans. Check existing plans first. A plan in workspace JSON alone grants no paid access. Reconcile existing agreements before rollout.
- Confirm the app origin, support mailbox, operator role and verified recipient details. Test with separate customer and operator identities. Confirm Meta approval and messaging access separately.
- Validate storage with real campaigns before offering Scale. The 4 MB workspace ceiling and saved contact limits may stop capture before match limits. Check logs for capacity issues. Comments skipped at the limit are not queued for replay.
- Confirm pricing, refund handling, billing records and retention procedures. Workspace deletion cascades to the private ledger and trial history. Keep required accounting records separately.

## Manual reconciliation

1. Owner checks a quote in Admin and requests instructions by email. Confirm plan, promo expiry and exact amount before transfer. A quote does not reserve a discount.
2. Owner submits the transfer reference. Only approve after matching the bank entry, payer and amount. Never ask for credentials. Reject discrepancies with a short note free of private banking details. Resolve mismatches before asking for another transfer.
3. Verification starts paid access immediately, ending any trial. Same-tier renewal extends the existing end date. Switching paid tiers requires expiry. No automatic debit. Free and paid share the calendar month counter, reset at midnight UTC on the first.
4. Check the customer history, operator audit and effective limits after refresh. Review backend logs separately for actual delivery. No automatic invoices, tax calculation or refunds are provided.
