# Browser release checks

Status: pending. Use an isolated test profile and synthetic data. Repeat at 1440 × 900 and 390 × 844, in both themes.

1. Open /studio. Verify the campaign chart, keyboard focus, all navigation items and the absence of page-level horizontal scrolling.
2. Use Templates → Appointment requests. Open the flow editor. Move the phone step with the pointer and with the arrow buttons. Undo, redo, restore its original position and verify the branch destination. Check validation for an empty step. Save as Active and reload.
3. Test with a fresh handle and the comment book. Reply no and verify that the flow ends. Repeat with another handle and yes. Enter an invalid phone, then a valid fictional phone. Confirm that only the second lead becomes Qualified. Confirm the handoff note stays internal.
4. Drag the lead to Interested in Pipeline. Check that its stage menu and list agree after reload. Confirm an operator reply stops the pending flow. Verify drafts stay separate across contacts.
5. Schedule a message two minutes ahead. Reschedule it and cancel it. Schedule a new one, reload after the due time, and verify a single new message and notification. Mark read, filter unread, reload. Confirm closed leads do not receive follow-ups.
6. Import a UTF-8 CSV with a handle, a multiline quoted note, a duplicate and an invalid email. Confirm preview counts, cancel, then import and check CSV export matches the active filter.
7. Change the analytics window and campaign. Verify report totals and CSV. Test two tabs editing the same workspace and confirm stale writes display an error.
8. Repeat using two isolated staging users. Verify sign-out, account recovery, private data isolation and an actual authorized worker invocation. No live message should be sent.
