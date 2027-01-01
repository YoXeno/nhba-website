# Reset a prematurely generated season schedule

In the Staff portal, open Season management. A connected Founder or Overseer can reset an untouched active schedule. The confirmation is bound to a game ID from the current schedule; stale confirmations after regeneration are rejected.

Reset removes that season's generated matchups and deadlines only. It does not change the season number, frozen membership, opening ranks/Elo, signings, transfer history, exceptions, suspensions, previous seasons, Discord roles, or explicit league controls. During the pause, no game deadlines exist. Existing recruitment/release permissions and the same season's transfer limit still apply. Select Generate schedule for season N when ready; new deadlines are seeded from the actual regeneration date.

For protection, the reset is unavailable once any tipoff has been proposed or confirmed, any game has started, or any game audit, result, score segment, notification, case or Elo activity exists. Do not use this as a result correction or in-season schedule cancellation mechanism. The reset is audit logged.

Deployment order: apply 20270101160000_reset_competition_schedule.sql to the target database before deploying the matching application changes. Verify the migration on preview/isolated data first. Do not regenerate the production schedule as a test. The reset is currently intended for accidentally generated assignments only.

The official Discord invite is centralized in lib/discord-invite.ts; the registration, player portal, and Legal Center links share the same URL. A stale NEXT_PUBLIC_DISCORD_INVITE value no longer overrides the website link.
