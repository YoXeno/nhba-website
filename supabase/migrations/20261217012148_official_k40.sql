-- Elo values remain unrounded until display. Opening ranks stay immutable
-- through later disputes and corrections. No divisions enter the calculation.
create function public.elo_delta(
  home_elo numeric, away_elo numeric, home_rank int, away_rank int,
  home_points int, away_points int, kind text, mercy boolean
) returns table(home_change numeric,away_change numeric) language plpgsql
immutable strict security invoker set search_path='' as $$
declare
  home_won boolean:=home_points>away_points;
  swing numeric;
  tier_gap int;
  bonus numeric:=0;
begin
  if home_rank not between 1 and 32 or away_rank not between 1 and 32 or home_rank=away_rank
    or least(home_points,away_points)<0 or kind not in ('played','forfeit','double-forfeit','ffl')
    then raise invalid_parameter_value; end if;
  if kind='double-forfeit' then
    if mercy or home_points<>0 or away_points<>0 then raise invalid_parameter_value; end if;
    return query select -40::numeric,-40::numeric;
    return;
  end if;
  if home_points=away_points or (mercy and abs(home_points-away_points)<30)
    or (kind in ('ffl','forfeit') and (greatest(home_points,away_points)<>30
      or least(home_points,away_points)<>0 or mercy<>(kind='ffl'))) then raise invalid_parameter_value; end if;
  swing:=40*((case when home_won then 1 else 0 end)-1/(1+power(10::numeric,(away_elo-home_elo)/400)));
  if kind='played' then
    tier_gap:=((home_rank-1)/8 - (away_rank-1)/8) * case when home_won then 1 else -1 end;
    bonus:=case tier_gap when 1 then 50 when 2 then 75 when 3 then 100 else 0 end;
  end if;
  if mercy then swing:=swing + case when home_won then 30 else -30 end; end if;
  return query select swing + case when home_won then bonus else 0 end,
    -swing + case when home_won then 0 else bonus end;
end $$;

create function public.carry_elo(ending numeric) returns numeric
language sql immutable strict security invoker set search_path='' as $$
  select 1500 + (ending-1500)*0.5
$$;

create table public.season_teams (
  season int references public.competition_seasons,
  school uuid references public.schools,
  start_rank int not null check(start_rank between 1 and 32),
  start_elo numeric not null,
  elo numeric not null,
  wins int not null default 0,
  losses int not null default 0,
  differential int not null default 0,
  primary key(season,school), unique(season,start_rank)
);
create table public.ranking_releases (
  season int references public.competition_seasons,
  week int check(week>=0),
  published_at timestamptz not null default now(),
  corrected jsonb,
  standings jsonb not null check(jsonb_array_length(standings)=32),
  primary key(season,week)
);
create table public.elo_history (
  id bigint generated always as identity primary key,
  game_id uuid not null references public.competition_games,
  game_version int not null,
  applied_at timestamptz not null default now(),
  before_home numeric not null, before_away numeric not null,
  home_change numeric not null, away_change numeric not null,
  unique(game_id,game_version,before_home,before_away,home_change,away_change)
);
alter table public.season_teams enable row level security;
alter table public.ranking_releases enable row level security;
alter table public.elo_history enable row level security;
revoke all on public.season_teams,public.ranking_releases,public.elo_history from public,anon,authenticated,service_role;
grant select,insert,update on public.season_teams to service_role;
grant update(corrected) on public.ranking_releases to service_role;
grant select,insert on public.ranking_releases,public.elo_history to service_role;

create function public.publish_standings(p_season int,p_week int) returns void
language sql security invoker set search_path='' as $$
  insert into public.ranking_releases(season,week,standings)
  select p_season,p_week,jsonb_agg(jsonb_build_object(
    'id',school,'position',position,'rating',elo,'wins',wins,'losses',losses,
    'school',jsonb_build_object('name',name,'slug',slug)
  ) order by position)
  from (
    select t.*,s.name,s.slug,row_number() over(order by
      case when p_week=0 then 0 else t.elo end desc,t.start_rank) as position
    from public.season_teams t join public.schools s on s.id=t.school where t.season=p_season
  ) entries
  on conflict (season,week) do update set corrected=excluded.standings
    where coalesce(ranking_releases.corrected,ranking_releases.standings) is distinct from excluded.standings
$$;

create function public.start_competition(p_actor uuid,p_season int) returns void
language plpgsql security invoker set search_path='' as $$
declare
  region_teams uuid[];
  pair int;
  week_no int;
  first_school uuid;
  second_school uuid;
begin
  if not exists(select 1 from public.league_staff l join public.player_identities i using(discord_user_id)
    where i.auth_user_id=p_actor) then raise insufficient_privilege; end if;
  if exists(select 1 from public.competition_seasons where season=p_season) then return; end if;
  if p_season<>coalesce((select max(season) from public.competition_seasons),0)+1 then raise exception 'nonconsecutive'; end if;
  perform 1 from public.schools where is_active for share;
  if (select count(*) from (select region,division from public.schools where is_active
      group by region,division having count(*)=4) groups_ok)<>8
    then raise exception 'invalid_distribution'; end if;
  insert into public.competition_seasons(season) values(p_season);
  insert into public.season_teams(season,school,start_rank,start_elo,elo)
  select p_season,s.id,row_number() over(order by
       case when p_season=1 then s.division end, prev.elo desc,gen_random_uuid()),
    case when p_season=1 then 1500 else public.carry_elo(prev.elo) end,
    case when p_season=1 then 1500 else public.carry_elo(prev.elo) end
  from public.schools s left join public.season_teams prev on prev.school=s.id and prev.season=p_season-1
    where s.is_active;
  perform public.publish_standings(p_season,0);
  -- Circle method. Reverse venues for the second pass. No dates are assigned.
  for region_teams in select array_agg(id order by slug) from public.schools where is_active group by region loop
    for week_no in 1..7 loop
      for pair in 1..4 loop
        first_school:=region_teams[pair]; second_school:=region_teams[9-pair];
        insert into public.competition_games(season,week,home,away)
          values(p_season,week_no,first_school,second_school),(p_season,week_no+7,second_school,first_school);
      end loop;
      region_teams:=region_teams[1:1]||region_teams[8:8]||region_teams[2:7];
    end loop;
  end loop;
end $$;

-- Rebuild from the saved initial state. One season row is locked by
-- result_command. Disputes remove a result immediately, even after closure.
create function public.replay_elo() returns trigger language plpgsql security invoker set search_path='' as $$
declare
  game record;
  h numeric;
  a numeric;
  change record;
  margin int;
begin
  update public.season_teams set elo=start_elo,wins=0,losses=0,differential=0 where season=new.season;
  for game in select g.*,release.standings,lead(g.week) over(order by g.week,g.completed_at,g.id) next_week
    from public.competition_games g left join public.ranking_releases release
      on release.season=g.season and release.week=g.week-1
    where g.season=new.season and g.result is not null order by g.week,g.completed_at,g.id loop
    select elo into strict h from public.season_teams where season=new.season and school=game.home;
    select elo into strict a from public.season_teams where season=new.season and school=game.away;
    select * into strict change from public.elo_delta(h,a,
      (select (r->>'position')::int from jsonb_array_elements(game.standings) r where r->>'id'=game.home::text),
      (select (r->>'position')::int from jsonb_array_elements(game.standings) r where r->>'id'=game.away::text),
      (game.result->>'home')::int,(game.result->>'away')::int,game.result->>'kind',(game.result->>'mercy')::boolean);
    margin:=(game.result->>'home')::int-(game.result->>'away')::int;
    update public.season_teams set
      elo=elo+case when school=game.home then change.home_change else change.away_change end,
      wins=wins+case when (school=game.home and margin>0) or (school=game.away and margin<0) then 1 else 0 end,
      losses=losses+case when (school=game.home and margin<=0) or (school=game.away and margin>=0) then 1 else 0 end,
      differential=differential+case when school=game.home then margin else -margin end
      where season=new.season and school in (game.home,game.away);
    insert into public.elo_history(game_id,game_version,before_home,before_away,home_change,away_change)
      values(game.id,game.version,h,a,change.home_change,change.away_change) on conflict do nothing;
    if game.next_week is distinct from game.week and exists(
      select 1 from public.ranking_releases where season=new.season and week=game.week
    ) then perform public.publish_standings(new.season,game.week); end if;
  end loop;
  return new;
end $$;
create trigger official_result_changed after update of result on public.competition_games
  for each row when (old.result is distinct from new.result) execute function public.replay_elo();

create function public.close_competition_week(p_actor uuid,p_season int,p_week int) returns void
language plpgsql security invoker set search_path='' as $$
declare closed int;
begin
  if not exists(select 1 from public.league_staff l join public.player_identities i using(discord_user_id)
    where i.auth_user_id=p_actor) then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  if closed=p_week then return; end if;
  if closed+1<>p_week or not exists(select 1 from public.competition_games where season=p_season and week=p_week)
    or exists(select 1 from public.competition_games where season=p_season and week<=p_week and result is null)
    or (p_week<=14 and (select count(*) from public.competition_games where season=p_season and week=p_week)<>16)
    then raise exception 'unresolved_week'; end if;
  perform public.publish_standings(p_season,p_week);
  update public.competition_seasons set closed_week=p_week where season=p_season;
end $$;

revoke all on function public.elo_delta(numeric,numeric,int,int,int,int,text,boolean),
  public.carry_elo(numeric),public.publish_standings(int,int),public.start_competition(uuid,int),
  public.close_competition_week(uuid,int,int),public.replay_elo() from public,anon,authenticated;
grant execute on function public.elo_delta(numeric,numeric,int,int,int,int,text,boolean),
  public.carry_elo(numeric),public.publish_standings(int,int),public.start_competition(uuid,int),
  public.close_competition_week(uuid,int,int),public.replay_elo() to service_role;

-- Serve only released positions. Withhold affected releases during a dispute.
create function public.current_rankings() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('season',r.season,'week',r.week,'publishedAt',r.published_at,
    'standings',coalesce(r.corrected,r.standings))
  from public.ranking_releases r
  where not exists(select 1 from public.competition_games g where g.season=r.season and g.week<=r.week and g.result is null)
  order by r.season desc,r.week desc limit 1
$$;
revoke all on function public.current_rankings() from public,anon,authenticated;
grant execute on function public.current_rankings() to service_role;
