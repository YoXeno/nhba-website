
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),

  name text not null unique,
  slug text not null unique,
  city text not null,
  state text not null,

  region text not null
    check (region in ('South', 'West', 'Midwest', 'Northeast')),

  division text not null
    check (division in ('I', 'II')),

  is_active boolean not null default true,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists schools_region_idx
  on public.schools (region);

create index if not exists schools_division_idx
  on public.schools (division);

alter table public.schools enable row level security;

revoke all on table public.schools from anon, authenticated;

grant select on table public.schools to anon, authenticated;
grant all on table public.schools to service_role;

drop policy if exists "Anyone can view active schools"
  on public.schools;

create policy "Anyone can view active schools"
  on public.schools
  for select
  to anon, authenticated
  using (is_active = true);

insert into public.schools
  (name, slug, city, state, region, division)
values
  ('Atascocita High School', 'atascocita-high-school', 'Humble', 'Texas', 'South', 'I'),
  ('Peabody Magnet High School', 'peabody-magnet-high-school', 'Alexandria', 'Louisiana', 'South', 'II'),
  ('Grayson High School', 'grayson-high-school', 'Loganville', 'Georgia', 'South', 'I'),
  ('Miramar High School', 'miramar-high-school', 'Miramar', 'Florida', 'South', 'II'),
  ('J.L. Mann High School', 'j-l-mann-high-school', 'Greenville', 'South Carolina', 'South', 'II'),
  ('Huntsville High School', 'huntsville-high-school', 'Huntsville', 'Alabama', 'South', 'II'),
  ('John Marshall High School', 'john-marshall-high-school', 'Richmond', 'Virginia', 'South', 'I'),
  ('Bartlett High School', 'bartlett-high-school', 'Bartlett', 'Tennessee', 'South', 'I'),

  ('Vashon High School', 'vashon-high-school', 'St. Louis', 'Missouri', 'Midwest', 'I'),
  ('Princeton High School', 'princeton-high-school', 'Cincinnati', 'Ohio', 'Midwest', 'I'),
  ('Rockford High School', 'rockford-high-school', 'Rockford', 'Michigan', 'Midwest', 'II'),
  ('Blue Valley North High School', 'blue-valley-north-high-school', 'Overland Park', 'Kansas', 'Midwest', 'II'),
  ('Whitefish Bay High School', 'whitefish-bay-high-school', 'Whitefish Bay', 'Wisconsin', 'Midwest', 'II'),
  ('Bellevue West High School', 'bellevue-west-high-school', 'Bellevue', 'Nebraska', 'Midwest', 'II'),
  ('Neuqua Valley High School', 'neuqua-valley-high-school', 'Naperville', 'Illinois', 'Midwest', 'I'),
  ('Fishers High School', 'fishers-high-school', 'Fishers', 'Indiana', 'Midwest', 'I'),

  ('Mount Vernon High School', 'mount-vernon-high-school', 'Mount Vernon', 'New York', 'Northeast', 'I'),
  ('Plainfield High School', 'plainfield-high-school', 'Plainfield', 'New Jersey', 'Northeast', 'II'),
  ('Imhotep Institute Charter High School', 'imhotep-institute-charter-high-school', 'Philadelphia', 'Pennsylvania', 'Northeast', 'I'),
  ('Windsor High School', 'windsor-high-school', 'Windsor', 'Connecticut', 'Northeast', 'I'),
  ('Andover High School', 'andover-high-school', 'Andover', 'Massachusetts', 'Northeast', 'I'),
  ('Fort Kent Community High School', 'fort-kent-community-high-school', 'Fort Kent', 'Maine', 'Northeast', 'II'),
  ('Mt. Hope High School', 'mt-hope-high-school', 'Bristol', 'Rhode Island', 'Northeast', 'II'),
  ('Bedford High School', 'bedford-high-school', 'Bedford', 'New Hampshire', 'Northeast', 'II'),

  ('Centennial High School', 'centennial-high-school', 'Corona', 'California', 'West', 'I'),
  ('Russell High School', 'russell-high-school', 'Great Falls', 'Montana', 'West', 'II'),
  ('Box Elder High School', 'box-elder-high-school', 'Brigham City', 'Utah', 'West', 'II'),
  ('Sandia High School', 'sandia-high-school', 'Albuquerque', 'New Mexico', 'West', 'II'),
  ('Chaparral High School', 'chaparral-high-school', 'Parker', 'Colorado', 'West', 'I'),
  ('Rainier Beach High School', 'rainier-beach-high-school', 'Seattle', 'Washington', 'West', 'I'),
  ('Sunnyslope High School', 'sunnyslope-high-school', 'Phoenix', 'Arizona', 'West', 'I'),
  ('Coronado High School', 'coronado-high-school', 'Henderson', 'Nevada', 'West', 'II')

on conflict (slug) do update set
  name = excluded.name,
  city = excluded.city,
  state = excluded.state,
  region = excluded.region,
  division = excluded.division,
  updated_at = now();
