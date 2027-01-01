# Launch hardening — 2027-01-01

## First priority: protect no-show rulings

The approved rule requires a missed agreed tipoff or an expired weekly deadline.
Before this fix, a past unilateral proposal was considered sufficient for a
no-show before the deadline. The production result-command body was verified
read-only against the affected migration (MD5 aced7feb7ba9a1ec30e843476a07bba4).
The issue was reproduced in an isolated database, not by recording a live result.

The new `20270101170000_protect_no_show_forfeits.sql` migration updates only
`result_command` and preserves its invoker security and service-role grants.
It refuses an unconfirmed proposal as no-show evidence before the effective
weekly deadline. Disputing an unrelated forfeit or replaying a game cannot
reuse an old confirmation. Confirmed missed tipoffs and expired deadlines
remain valid with evidence. The route and staff UI explain the rejection.
Ordinary documented forfeits, FFL, Elo, transfers, deadlines and all other
league rules are unchanged.

Regression: `node --test --test-name-pattern="no-show rulings require|routine approvals" scripts/check-owner-rules.mjs`.
Apply the migration before the corresponding UI deployment, after review of
CI and preview. No live game, season, notification, or control changes are
needed to validate the migration.

## Next work in priority order

1. Review remaining game-report and postseason/eligibility edge cases against
   the approved Season 1 rules and latest main. Do not simulate competitive
   results on production. A real anonymized interrupted export remains an
   external dependency for settling incremental versus cumulative imports.
2. Verify Discord notification delivery and actionable staff alerts without
   sending unsolicited test messages. Rehearse in an isolated fixture and
   arrange live testing only when real coaches are available.
3. Implement player-facing private support ticket intake and ticket status
   visibility, reusing the existing restricted staff support queue where
   practical. Protect internal staff notes and other players' data; never ask
   for legal names or needless identifiers.
4. Verify the public rankings/statistics/game center on populated fixtures,
   then tackle the approved convenience and showcase features. The old
   stacked PR #17 must not be merged blindly over the current main.

Preserve open production registration, recruitment and releases. At the start
of this batch, the authorized scheduling reset had left zero games and zero
deadlines. Recheck current live state before any later release. Do not create
a production schedule for testing.
