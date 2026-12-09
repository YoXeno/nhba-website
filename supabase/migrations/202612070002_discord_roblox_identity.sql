create table if not exists public.player_identities (
  auth_user_id uuid primary key references auth.users(id) on delete cascade,
  discord_user_id text not null unique
    check (discord_user_id ~ '^[0-9]{15,22}$'),
  discord_username text not null
    check (char_length(trim(discord_username)) between 1 and 100),
  roblox_user_id text unique
    check (roblox_user_id is null or roblox_user_id ~ '^[0-9]+$'),
  roblox_username text
    check (roblox_username is null or char_length(trim(roblox_username)) between 1 and 32),
  roblox_display_name text
    check (roblox_display_name is null or char_length(trim(roblox_display_name)) between 1 and 50),
  linked_at timestamptz,
  verified_at timestamptz,
  discord_role_synced_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (roblox_user_id is null and roblox_username is null and roblox_display_name is null
      and linked_at is null and verified_at is null and discord_role_synced_at is null)
    or
    (roblox_user_id is not null and roblox_username is not null
      and linked_at is not null and verified_at is not null)
  )
);

alter table public.player_identities enable row level security;
revoke all on table public.player_identities from anon, authenticated;
grant select on table public.player_identities to authenticated;

drop policy if exists "Players can view their linked identities" on public.player_identities;
create policy "Players can view their linked identities"
  on public.player_identities
  for select
  to authenticated
  using (auth_user_id = (select auth.uid()));

alter table public.player_applications
  add column if not exists auth_user_id uuid references auth.users(id) on delete cascade,
  add column if not exists roblox_user_id text,
  add column if not exists discord_user_id text;

create unique index if not exists player_applications_one_pending_per_school
  on public.player_applications (auth_user_id, school)
  where auth_user_id is not null and status = 'pending';

drop policy if exists "Visitors can submit player applications" on public.player_applications;
revoke all on table public.player_applications from anon, authenticated;

create table if not exists public.school_staff (
  discord_user_id text not null check (discord_user_id ~ '^[0-9]{15,22}$'),
  school text not null check (char_length(trim(school)) between 1 and 120),
  staff_role text not null default 'coach'
    check (staff_role in ('coach', 'league_admin')),
  created_at timestamptz not null default now(),
  primary key (discord_user_id, school)
);

alter table public.school_staff enable row level security;
revoke all on table public.school_staff from anon, authenticated;

create table if not exists public.team_signings (
  id uuid primary key default gen_random_uuid(),
  player_auth_user_id uuid not null
    references public.player_identities(auth_user_id) on delete cascade,
  school text not null check (char_length(trim(school)) between 1 and 120),
  signed_by_discord_id text not null check (signed_by_discord_id ~ '^[0-9]{15,22}$'),
  status text not null default 'active' check (status in ('active', 'released')),
  signed_at timestamptz not null default now(),
  released_at timestamptz
);

create unique index if not exists team_signings_one_active_team_per_player
  on public.team_signings (player_auth_user_id)
  where status = 'active';

create index if not exists team_signings_school_status_idx
  on public.team_signings (school, status);

alter table public.team_signings enable row level security;
revoke all on table public.team_signings from anon, authenticated;
grant select on table public.team_signings to authenticated;

drop policy if exists "Players can view their own team signing" on public.team_signings;
create policy "Players can view their own team signing"
  on public.team_signings
  for select
  to authenticated
  using (player_auth_user_id = (select auth.uid()));

create or replace function public.sign_verified_player(
  p_actor_discord_id text,
  p_player_discord_id text,
  p_school text
) returns text
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_player_auth_user_id uuid;
  v_roblox_username text;
  v_application_id uuid;
begin
  if p_actor_discord_id !~ '^[0-9]{15,22}$' or p_player_discord_id !~ '^[0-9]{15,22}$' then
    raise exception using errcode = '22023', message = 'invalid_discord_id';
  end if;

  if not exists (
    select 1
    from public.school_staff staff
    where staff.discord_user_id = p_actor_discord_id
      and (staff.staff_role = 'league_admin' or (staff.staff_role = 'coach' and staff.school = p_school))
  ) then
    raise exception using errcode = '42501', message = 'coach_not_authorized';
  end if;

  select identity.auth_user_id, identity.roblox_username
    into v_player_auth_user_id, v_roblox_username
  from public.player_identities identity
  where identity.discord_user_id = p_player_discord_id
    and identity.roblox_user_id is not null
    and identity.verified_at is not null
    and identity.discord_role_synced_at is not null
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'player_not_verified';
  end if;

  select application.id
    into v_application_id
  from public.player_applications application
  where application.auth_user_id = v_player_auth_user_id
    and application.school = p_school
    and application.status = 'pending'
  limit 1
  for update;

  if not found then
    raise exception using errcode = 'P0002', message = 'pending_application_not_found';
  end if;

  if exists (
    select 1
    from public.team_signings signing
    where signing.player_auth_user_id = v_player_auth_user_id
      and signing.status = 'active'
  ) then
    raise exception using errcode = '23505', message = 'player_already_signed';
  end if;

  insert into public.team_signings (player_auth_user_id, school, signed_by_discord_id, status)
  values (v_player_auth_user_id, p_school, p_actor_discord_id, 'active');

  update public.player_applications
  set status = 'approved'
  where auth_user_id = v_player_auth_user_id
    and school = p_school
    and status = 'pending';

  return v_roblox_username;
end;
$$;

revoke all on function public.sign_verified_player(text, text, text) from public, anon, authenticated;
grant execute on function public.sign_verified_player(text, text, text) to service_role;
