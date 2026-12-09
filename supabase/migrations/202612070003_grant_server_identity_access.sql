-- The server uses SUPABASE_SECRET_KEY for account-linking callbacks.
-- Keep browser roles revoked; grant only the operations those callbacks need.
grant select, insert, update
  on table public.player_identities
  to service_role;
