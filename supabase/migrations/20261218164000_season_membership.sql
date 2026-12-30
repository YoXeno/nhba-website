-- Preserve competition membership even when the school directory changes in a later season.
alter table public.season_teams
  add column competition_region text check (competition_region in ('South','West','Midwest','Northeast')),
  add column competition_division text check (competition_division in ('I','II'));

-- Existing seasons use the directory membership available at the time of this migration.
update public.season_teams t set competition_region=s.region,competition_division=s.division
  from public.schools s where t.school=s.id;

alter table public.season_teams
  alter column competition_region set not null,
  alter column competition_division set not null;

create function public.capture_season_membership() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='INSERT' then
    select region,division into strict new.competition_region,new.competition_division
      from public.schools where id=new.school;
  elsif new.competition_region is distinct from old.competition_region or
        new.competition_division is distinct from old.competition_division or
        new.school is distinct from old.school or new.season is distinct from old.season then
    raise exception 'immutable_season_membership';
  end if;
  return new;
end $$;

create trigger season_membership_captured before insert or update of
  competition_region,competition_division,school,season on public.season_teams
  for each row execute function public.capture_season_membership();

revoke all on function public.capture_season_membership() from public,anon,authenticated;
grant execute on function public.capture_season_membership() to service_role;
