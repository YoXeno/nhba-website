# Discord and Roblox account linking

The website connects three steps.

- Players sign in with Discord and link their Roblox account through Roblox's official authorization page.
- After both accounts are linked, the website asks the NHBA bot to assign the **Eligible** Discord role. Registration checks that role. Game eligibility also depends on the roster and suspension rules.
- Head coaches can offer applicants a roster spot through the coach portal or, when configured, Discord's `/sign` command. A player joins the roster by accepting the offer within 48 hours.

The registration form still collects the requested school, grade, position, jersey number, and introduction. The Roblox username is taken from the verified Roblox account instead of typed by the player.

## 1. Update Supabase

Production already has the identity, registration, recruitment and authorization migrations. See the [release record](docs/registration-release.md) before planning database changes. Do not replay migrations on production.

For a new environment with the prerequisite tables, start the identity setup with `supabase/migrations/202612070002_discord_roblox_identity.sql`.

Then run `supabase/migrations/202612070003_grant_server_identity_access.sql` to give the server key the read and write access needed to save account links. The table stays unavailable to anonymous and signed-in browser roles.

Also run `supabase/migrations/202612070004_grant_server_application_insert.sql` so the server can submit verified player applications. It grants `INSERT` only on the columns used by the application route; browser roles stay revoked.

This creates private identity and team signing tables. It also closes the old anonymous application insert permission; the website now submits applications only after the player links accounts.

## 2. Configure Discord sign-in

1. Create an application at [Discord Developer Portal](https://discord.com/developers/applications).
2. In Supabase, open **Authentication → Sign In / Providers → Discord** and enable Discord.
3. Copy the callback URL shown by Supabase.
4. In Discord Developer Portal, open **OAuth2** and add that Supabase callback URL under redirects.
5. Copy Discord's Client ID and Client Secret into the Supabase Discord provider settings and save.
6. In Supabase **Authentication → URL Configuration**, allow `http://localhost:3000/auth/callback` for local development. Add the production callback URL when the site is deployed.

## 3. Configure Roblox account linking

1. In [Roblox Creator Dashboard](https://create.roblox.com/dashboard/credentials), create an OAuth app.
2. Add the redirect URI `http://localhost:3000/api/roblox/callback`.
3. Enable the `openid` and `profile` identity scopes.
4. Keep the Roblox Client Secret private. Add the Client ID, Client Secret, and exact redirect URI to `.env.local` using the names in `.env.example`.

Roblox currently requires an account age of 13 or older to authorize OAuth apps. If NHBA expects players younger than 13, they will need a separate verification route. See [Roblox OAuth overview](https://create.roblox.com/docs/cloud/auth/oauth2-overview).

## 4. Add the bot to your Discord server

1. In the Discord application, open **Bot** and create the bot if needed. Copy its token.
2. In **OAuth2 → URL Generator**, select `bot` and `applications.commands`.
3. Grant the bot **Manage Roles** only; invite it to the NHBA server with the generated link.
4. Check that the existing **Eligible** role is below the bot's highest role. The website checks the exact ID in `lib/discord-policy.ts`. A new role with the same name will fail verification.
5. Copy the Application ID, Public Key, Bot Token, NHBA Server ID, and Eligible role ID into `.env.local` using `.env.example` as the key list. Set `DISCORD_VERIFIED_ROLE_ID` to the Eligible role ID.

Never put `SUPABASE_SECRET_KEY`, `ROBLOX_CLIENT_SECRET`, or `DISCORD_BOT_TOKEN` in a `NEXT_PUBLIC_` variable or paste them into chat. The Supabase secret key is only used by server routes and the Discord command handler.

## 5. Register `/sign` and `/syncschools`

Copy the new entries from `.env.example` into the existing `.env.local`; keep the Supabase URL and publishable key already there. Set `NEXT_PUBLIC_SITE_URL=http://localhost:3000`, then restart the Next.js server.

From the project folder, run this command. It reads the Discord settings from `.env.local` and creates or updates `/sign` and `/syncschools` in the configured NHBA server:

```powershell
npm run discord:register
```

Discord sends slash commands to a public HTTPS address. After the site is deployed, set the application's **Interactions Endpoint URL** to:

`https://YOUR-SITE-DOMAIN/api/discord/interactions`

Localhost is not reachable by Discord. For local slash-command testing, use a public HTTPS tunnel and set the endpoint URL to that tunnel's `/api/discord/interactions` address.

## 6. Verify staff and coaching access

The server checks the NHBA guild and role IDs in `lib/discord-policy.ts` on each protected request. Link Discord by signing in to the website first. A guild nickname, a similar role name or a historical database entry cannot grant access.

- Founders and Overseers can use Staff and change registration, recruitment and release settings. Other staff roles have no approved grants yet.
- Athletic Director belongs to coaching and grants no staff or Head Coach access. Assistant coaching is disabled.
- Head Coach requires exactly one mapped, active school and no other Head Coach at that school. Everyone holding the Head Coach role counts for conflicts, including members who have never signed in.

### Before opening recruitment

1. Confirm the database has the migrations through `discord_authorization` and the app uses the matching RPC signatures. Check the current registration setting separately.
2. Enable **Server Members Intent** for the existing NHBA bot in the Discord Developer Portal. Confirm the bot can list guild members. If the scan fails, coach access is denied. Staff can still authenticate through an individual membership lookup.
3. A linked Founder or Overseer can use the Staff dashboard or `/syncschools` to match the 32 school roles. Check all reported conflicts. This operation saves mappings in Supabase without creating, renaming or deleting Discord roles.
4. Refresh **Staff → Coaches** to check the current assignments. Correct any missing or conflicting roles in Discord. The server records changes on successful scans. Past assignments remain in history and never grant access on their own.
5. Check a linked Head Coach in the portal. Changing or removing the required Discord roles takes effect on the next protected request, including in an existing session. Keep registration closed until leadership has verified account linking and explicitly opens it.

With recruitment enabled, `/sign` offers a verified pending applicant a roster spot at the coach's own school. The player has 48 hours to accept. Acceptance rechecks the issuing coach's current roles and school.

## Environment values

The key names and safe placeholders are in `.env.example`. `.env.local` is ignored by Git; keep all secret values there for local work and in your hosting provider's private environment settings after deployment.
