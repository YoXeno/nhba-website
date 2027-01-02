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

## Explicit calendar and late-round scheduling guard — 2027-01-02

- Leadership selects an actual first Sunday, 11 PM America/Chicago, before
  generating the 224 regional matchups. The portal previews the first,
  regular-season final and scheduled national-final deadlines. All 19 dates
  are converted individually by PostgreSQL (including daylight-saving changes).
  Missing, invalid and expired selections fail without creating a season.
  A repeated initialization with the same date is harmless; a different date
  cannot overwrite an existing schedule. The prior pristine reset still
  preserves the same season, frozen teams, transfers, opening rankings and Elo.
- An existing later-week deadline or agreed tipoff that elapsed before the
  preceding week's official ranking release cannot be used as a no-show.
  The week opens after the prior week is closed; publishing standings still
  works if a deadline is stale. The dashboard warns operations staff to extend
  the active week. Ordinary evidence-backed forfeits remain unchanged, and
  no automatic result or forfeit is recorded. Dates never shift automatically.
- Independent Founder/Overseer can return a proposed or scheduled but unstarted
  game to assigned state with a documented reason. No stat submission, roster
  snapshot, official result or closed week may be cleared. The previous event
  history stays intact, old versioned notification jobs become stale, and the
  current linked coaches receive a new scheduling notice. Both coaches must
  agree to the replacement tipoff.
- Overdue reports for unopened rounds or deadlines that predate the round
  opening defer without using a Discord send attempt. Valid future extensions
  also defer. The existing schedule and notification worker configuration
  stays in place.
- Apply `20270102193000_explicit_schedule_calendar.sql` before deploying its
  UI. It adds two service-only invoker functions, widens the notification kind
  constraint and replaces two existing functions, but does not rewrite any
  existing calendar, game, roster, rating, control or notification row. No
  live season or game needs to be generated for verification.
