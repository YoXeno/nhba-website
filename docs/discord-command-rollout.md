# Discord command rollout

This release extends the signed HTTP interactions handler and uses the existing
Supabase competition and recruitment RPCs. Apply the Discord channel settings and direct signing offers migrations before deploying.
No production credentials, role IDs, or league controls are changed.

## Commands
- Players: /cmds, /verify, /profile, /stats, /offers, /roster, /schedule, /rankings,
/eligibility, /syncroles, /gameinfo.
- Coaches: /sign (school inferred from current Discord roles), /release (grants
release clearance; does not remove a roster member), /rescind, /myteam,
/tryouts, /pregame, /reportgame.
- Staff: /syncschools, /inspect, /leaguecontrols, /suspend, /unsuspend,
/forfeit, /announce. /suspend requires an existing open moderation or integrity case for the target player, a length and a documented reason. /forfeit creates an incident case without altering a game or Elo. /unsuspend opens the staff review workflow; suspension reversal still needs a defined audited backend decision.

Offers: /sign can invite any verified eligible player without a school application.
An existing matching pending application is linked when available; no application
is generated on the player’s behalf. Only one pending offer per player/school is
allowed. /rescind uses the same school-scoped offer regardless of its source.
The command attempts one DM with accept/decline buttons; a failed
DM does not invalidate the portal offer. /offers lists five pending offers, and
the portal remains the complete list. Button decisions are signed, scoped to
the actor, expire, and re-check the issuing coach and current league controls.
The existing school-option /sign remains compatible until command registration
is updated.

## Deployment and configuration

1. Merge only after regression tests and preview validation.
2. Keep the original application Interactions Endpoint URL set to
   https://nhba-website-nhba.vercel.app/api/discord/interactions.
3. Run `node scripts/register-discord-command.mjs --dry-run` to inspect definitions.
4. With authorized original production Discord variables in the local
   `.env.local`, run `npm run discord:register`. This upserts only the listed
   guild commands, never bulk-deletes other command definitions.
5. As a linked Founder or Overseer, open Staff Dashboard → Discord channels.
   Select an existing channel for each purpose and save. Only channels the bot
   can view and send to appear. Staff alerts need a separate channel hidden
   from @everyone. /tryouts and /announce fail closed until configured. Saving
   does not send messages or activate automatic notifications.
6. Re-test /sign as an assigned, linked Head Coach with a verified player who
   has not applied to that school, after recruitment opens. Verify the player
   can accept or decline, and that competing offers are invalidated on acceptance.
   Registration alone does not open recruitment.
   Verify /release stays closed unless leadership enables it.

Automated game reminders, weekly rankings, stat cards, suspension completion
notifications, transfers, playoff qualification and duplicate-coach alerts
are a separate rollout. They need destination channels, notification cadence,
durable deduplication (outbox/job ledger), and a scheduler; do not activate or
post anything until those are configured and tested. Existing published data
and controls remain the authority for notifications.
