
-- NHBA Staff and Coach Portal Foundation
-- Staff have uniform league-wide permissions.
-- Coaches are restricted to their assigned schools.

-- 1. Store each school's Discord role ID.
alter table public.schools
add column if not exists discord_role_id text
check (
  discord_role_id is null
  or discord_role_id ~ '^[0-9]{15,22}$'
);

create unique index if not exists schools_discord_role_id_unique
on public.schools (discord_role_id)
where discord_role_id is not null;

-- 2. Identify each school's officially assigned head coach.
alter table public.school_staff
add column if not exists is_head_coach boolean not null default false;

create unique index if not exists school_staff_one_head_coach_per_school
on public.school_staff (school)
where is_head_coach = true;

-- 3. Create league-wide staff authorization.
create table if not exists public.league_staff (
  discord_user_id text primary key
    check (discord_user_id ~ '^[0-9]{15,22}$'),
  created_at timestamptz not null default now()
);

-- 4. Store shared Discord configuration.
create table if not exists public.nhba_discord_settings (
  id boolean primary key default true check (id = true),
  guild_id text
    check (guild_id is null or guild_id ~ '^[0-9]{15,22}$'),
  head_coach_role_id text
    check (
      head_coach_role_id is null
      or head_coach_role_id ~ '^[0-9]{15,22}$'
    ),
  updated_at timestamptz not null default now()
);

insert into public.nhba_discord_settings (id)
values (true)
on conflict (id) do nothing;

-- 5. Protect administrative tables.
alter table public.league_staff enable row level security;
alter table public.nhba_discord_settings enable row level security;

revoke all on public.league_staff from anon, authenticated;
revoke all on public.nhba_discord_settings from anon, authenticated;

grant all on public.league_staff to service_role;
grant all on public.nhba_discord_settings to service_role;

-- Existing school_staff permissions remain unchanged.
