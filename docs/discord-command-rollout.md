# Discord command rollout

This release extends the signed HTTP interactions handler and uses the existing
Supabase competition and recruitment RPCs. No new database migration is required.
No production credentials, role IDs, or league controls are changed.

## Commands
- Players: /cmds, /verify, /profile, /stats, /offers, /roster, /schedule, /rankings,
/eligibility, /syncroles, /gameinfo.
- Coaches: /sign (school inferred from current Discord roles), /release (grants
release clearance; does not remove a roster member), /rescind, /myteam,
/tryouts, /pregame, /reportgame.
- Staff: /syncschools, /inspect, /leaguecontrols, /suspend, /unsuspend,
/forfeit, /announce. /suspend requires an existing open moderation or integrity case for the target player, a length and a documented reason. /forfeit creates an incident case without altering a game or Elo. /unsuspend opens the staff review workflow; suspension reversal still needs a defined audited backend decision.

Offers: new /sign commands attempt one DM with accept/decline buttons; a failed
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
5. For /tryouts and /announce, configure production environment variable
   DISCORD_TRYOUTS_CHANNEL_ID and DISCORD_ANNOUNCEMENTS_CHANNEL_ID with the
   corresponding public text channels in the NHBA guild. The bot must have
   Send Messages permission. Commands fail closed until configured.
6. Re-test /sign as an assigned, linked Head Coach with a pending verified
   application after recruitment opens. Registration alone does not open recruitment.
   Verify /release stays closed unless leadership enables it.

Automated game reminders, weekly rankings, stat cards, suspension completion
notifications, transfers, playoff qualification and duplicate-coach alerts
are a separate rollout. They need destination channels, notification cadence,
durable deduplication (outbox/job ledger), and a scheduler; do not activate or
post anything until those are configured and tested. Existing published data
and controls remain the authority for notifications.
