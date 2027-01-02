# Game notifications rollout

The existing coach portal remains the authority for proposing/counteroffering
a tipoff. The opposing current, uniquely mapped, linked Head Coach receives
a Discord DM with **Accept tipoff** and **Counteroffer / review** (opens the
coach portal). Accept uses the same versioned, authorized result command as
the website. Confirmation DMs both coaches. A confirmed tipoff queues 24-hour
and one-hour reminders when those windows are still in the future. Scheduled,
playing and rejected games without an accepted report queue deadline alerts
to both coaches and the configured private staff-alerts channel. Official
results go to the configured results channel with the score and public
box-score link. Corrections use the same official-results path. New multi-sheet game reports and corrections queue one private staff-alerts message to compare the constituent stat sheets and restart clocks. They remain pending or disputed; the notice never publishes the score. Apply the multi-sheet review alerts migration before deploying the corresponding reporting changes.

## Deployment order

1. Review and apply the game_notifications migration. It does not backfill
   existing games, change league rules or send anything during migration.
2. Deploy the app. Set production-only NHBA_ENABLE_GAME_NOTIFICATIONS=true
   when ready to start delivery. Keep it false/unset in preview and local.
3. Set a new random high-entropy NHBA_NOTIFICATION_SECRET (at least 32
   characters) in production Vercel. Store the same value privately in your
   scheduler's secret store, never in Git or chat.
4. Set up a scheduler to call POST
   https://nhba-website-nhba.vercel.app/api/internal/game-notifications
   with Authorization: Bearer [secret], ideally every five minutes. Supabase
   Cron with pg_net and Vault is an option; see
   https://supabase.com/docs/guides/cron and
   https://supabase.com/docs/guides/functions/schedule-functions.
   Verify availability, quotas and costs on the existing plan before enabling.
   No external scheduler or paid services are provisioned by this commit.
5. Check the existing Discord channel settings (results and private
   staff alerts) and test with two linked Head Coaches using a real assigned
   game. No slash command registration is required for the new DM button.
   A real test should be explicitly coordinated, since it changes the
   game schedule and messages the coaches.

Successful game changes trigger a bounded immediate delivery attempt after
the response. The scheduled worker handles reminders, overdue notices and
safe retries. Messages are suppressed for stale game versions and archived
seasons; the 24-hour notice is suppressed if already within the one-hour
window. A bot blocked by DM privacy, missing coach or missing configured
channel may prevent delivery. Failed/uncertain jobs require staff investigation;
ambiguous sends are not automatically repeated. The worker marks abandoned
claims uncertain after fifteen minutes. No personal names are required or
collected. Notification state is service-role only.

Rollback: disable NHBA_ENABLE_GAME_NOTIFICATIONS and stop the scheduler.
The portal remains functional; queues stay in the database. Do not blindly
reenable an old backlog: review queued jobs first. Review and clean up the
notification retention policy before accumulating multiple seasons.
