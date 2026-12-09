# Player application storage

1. In Supabase, open the SQL Editor and run `supabase/migrations/202612070001_create_player_applications.sql` if you have not already.
2. Copy `.env.example` to `.env.local`, or copy only its new entries into the `.env.local` you already use.
3. Set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` from the Supabase project's Connect dialog.
4. Restart the Next.js development server.

The registration API accepts inserts only. Row Level Security and table grants do not allow public visitors to read or change submitted applications. The service role or secret key is not used by the website.

Applications are tied to verified Roblox and Discord accounts. To add the account-linking and Discord team signing features, also run `supabase/migrations/202612070002_discord_roblox_identity.sql` and follow `DISCORD_ROBLOX_SETUP.md`. The server-side routes require `SUPABASE_SECRET_KEY`; never expose it to the browser.

The member portal still needs a full authenticated review page before coaches or league staff can browse application details. The Discord `/sign` command can write a team signing after the player is verified and the coach has been authorized for that school. Set up rate limiting before opening public registration at scale.
