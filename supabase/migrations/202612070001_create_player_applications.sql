create table if not exists public.player_applications (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (char_length(trim(full_name)) between 1 and 100),
  roblox_username text not null check (char_length(trim(roblox_username)) between 1 and 32),
  practical_username text check (practical_username is null or char_length(practical_username) <= 64),
  school text not null check (char_length(trim(school)) between 1 and 120),
  grade text not null check (grade in ('9th', '10th', '11th', '12th')),
  position text not null check (position in ('Point Guard', 'Shooting Guard', 'Small Forward', 'Power Forward', 'Center')),
  jersey_number smallint check (jersey_number is null or jersey_number between 0 and 99),
  introduction text not null default '' check (char_length(introduction) <= 500),
  consent_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

alter table public.player_applications enable row level security;

revoke all on table public.player_applications from anon, authenticated;

grant insert (
  full_name,
  roblox_username,
  practical_username,
  school,
  grade,
  position,
  jersey_number,
  introduction,
  consent_at
) on table public.player_applications to anon;

drop policy if exists "Visitors can submit player applications" on public.player_applications;

create policy "Visitors can submit player applications"
  on public.player_applications
  for insert
  to anon
  with check (status = 'pending' and consent_at is not null);
