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

## Support and additional review alerts (2027-01-02)

Apply `20270102180000_support_and_review_notifications.sql` before deploying
the matching app. This is additive except for widening the existing game
notification kind constraint and replacing two functions without changing
their permissions. It does not backfill existing tickets or games. Preserve
the already configured production worker and its secret.

- Ordinary submissions/corrections and new disputes or eligibility flags
  queue one private staff review notice per game version. Multi-sheet
  submissions keep the more specific review notice instead of sending both.
  A returned report queues a DM to each school's current linked Head Coach;
  neither the candidate score nor the rejection evidence is posted.
- New tickets and requester replies generate generic notices in a separate
  **Private support alerts** destination. In Discord, configure an ordinary
  text channel with explicit View Channel denial for @everyone, and explicit
  access only for the Founder, Overseer, Tickets Support and the NHBA bot
  (its managed role or member overwrite). Discord server owners and users
  with Administrator permission inherently bypass channel overrides. In
  Staff > Discord message channels, save that channel as Private support
  alerts; it cannot be shared with another purpose. Eligibility is checked
  again at delivery. No automatic changes to Discord roles/channels.
- Staff replies and resolutions DM only the current linked Discord
  requester. All support notices are generic: no ticket IDs, usernames,
  subjects, descriptions, reply text or internal decision notes go to
  Discord. A closed ticket suppresses undelivered open-ticket notices.
- The existing authenticated scheduled worker drains both queues; immediate
  attempts after a successful portal mutation remain best-effort. No
  new environment variable or scheduler is needed. Delivery is disabled in
  preview and local. Jobs are individually claimed, retries are limited to
  five known safe attempts, and ambiguous delivery is marked uncertain.
  Unconfigured or unsafe destinations, closed tickets and support events
  over 48 hours old are skipped, not replayed as a backlog. Discord DM
  settings may prevent delivery. The website remains authoritative.
- Roll back delivery using the existing production-only
  NHBA_ENABLE_GAME_NOTIFICATIONS switch if necessary; this pauses both
  queues. No automatic live messages are sent during migration or tests.
- In isolated tests use fake Discord transport; verify generic message
  payloads, unauthorized channels, stale events, current requester links,
  rate-limit retries, and ambiguous responses. For production, first verify
  saved settings and worker health without creating real cases/games.
