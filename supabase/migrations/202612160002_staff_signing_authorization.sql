
CREATE OR REPLACE FUNCTION public.sign_verified_player(
  p_actor_discord_id text,
  p_player_discord_id text,
  p_school text
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
DECLARE
  v_player_auth_user_id uuid;
  v_roblox_username text;
  v_application_id uuid;
BEGIN
  -- Validate Discord IDs.
  IF p_actor_discord_id !~ '^[0-9]{15,22}$'
    OR p_player_discord_id !~ '^[0-9]{15,22}$'
  THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'invalid_discord_id';
  END IF;

  -- Only active NHBA schools may receive signings.
  IF NOT EXISTS (
    SELECT 1
    FROM public.schools
    WHERE name = p_school
      AND is_active = true
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '22023',
      MESSAGE = 'invalid_school';
  END IF;

  -- League staff can sign for any school.
  -- Coaches can only sign for their assigned school.
  IF NOT EXISTS (
    SELECT 1
    FROM public.league_staff
    WHERE discord_user_id = p_actor_discord_id
  )
  AND NOT EXISTS (
    SELECT 1
    FROM public.school_staff staff
    WHERE staff.discord_user_id = p_actor_discord_id
      AND (
        staff.staff_role = 'league_admin'
        OR (
          staff.staff_role = 'coach'
          AND staff.school = p_school
        )
      )
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '42501',
      MESSAGE = 'coach_not_authorized';
  END IF;

  -- Confirm the player has completed NHBA verification.
  SELECT identity.auth_user_id, identity.roblox_username
  INTO v_player_auth_user_id, v_roblox_username
  FROM public.player_identities identity
  WHERE identity.discord_user_id = p_player_discord_id
    AND identity.roblox_user_id IS NOT NULL
    AND identity.verified_at IS NOT NULL
    AND identity.discord_role_synced_at IS NOT NULL
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0002',
      MESSAGE = 'player_not_verified';
  END IF;

  -- Require a pending application for the selected school.
  SELECT application.id
  INTO v_application_id
  FROM public.player_applications application
  WHERE application.auth_user_id = v_player_auth_user_id
    AND application.school = p_school
    AND application.status = 'pending'
  LIMIT 1
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION USING
      ERRCODE = 'P0002',
      MESSAGE = 'pending_application_not_found';
  END IF;

  -- A player can only have one active signing.
  IF EXISTS (
    SELECT 1
    FROM public.team_signings signing
    WHERE signing.player_auth_user_id = v_player_auth_user_id
      AND signing.status = 'active'
  ) THEN
    RAISE EXCEPTION USING
      ERRCODE = '23505',
      MESSAGE = 'player_already_signed';
  END IF;

  -- Create the official signing.
  INSERT INTO public.team_signings (
    player_auth_user_id,
    school,
    signed_by_discord_id,
    status
  )
  VALUES (
    v_player_auth_user_id,
    p_school,
    p_actor_discord_id,
    'active'
  );

  -- Approve the matching application.
  UPDATE public.player_applications
  SET status = 'approved'
  WHERE auth_user_id = v_player_auth_user_id
    AND school = p_school
    AND status = 'pending';

  RETURN v_roblox_username;
END;
$function$;
