-- The website's server route inserts applications with SUPABASE_SECRET_KEY.
-- Keep browser writes revoked and allow only the fields used for submissions.
grant insert (
  auth_user_id,
  roblox_user_id,
  discord_user_id,
  full_name,
  roblox_username,
  practical_username,
  school,
  grade,
  position,
  jersey_number,
  introduction,
  consent_at,
  status
) on table public.player_applications to service_role;
