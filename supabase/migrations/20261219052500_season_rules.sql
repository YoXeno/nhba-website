-- Owner-approved Season 1 rules. Preserve original rating releases as Elo tier snapshots.
create function public.rank_release_entries(p_season int,p_week int,p_entries jsonb) returns jsonb
language sql stable security invoker set search_path='' as $$
  with outcomes as (
    select t.school,g.stage,(g.result->>side.own)::int scored,(g.result->>side.other)::int allowed,
      case when t.competition_division='II' and opponent.competition_division='I' then true else false end cross_division
    from public.competition_games g
    cross join lateral (values(g.home,g.away,'home','away'),(g.away,g.home,'away','home')) side(school,opponent,own,other)
    join public.season_teams t on t.season=g.season and t.school=side.school
    join public.season_teams opponent on opponent.season=g.season and opponent.school=side.opponent
    where g.season=p_season and g.week<=p_week and g.result is not null
  ), totals as (
    select school,sum(scored) pf,sum(allowed) pa,
      count(*) filter(where stage='regular' and scored>allowed) regional_wins,
      count(*) filter(where stage='regular' and scored<=allowed) regional_losses,
      sum(case when stage='regular' and scored>allowed then case when cross_division then 1.25 else 1 end else 0 end) weighted_wins,
      sum(case when stage='regular' and scored<=allowed then case when cross_division then 0.75 else 1 end else 0 end) weighted_losses
    from outcomes group by school
  ), entries as (
    select e,t.start_rank,t.competition_region,t.competition_division,
      coalesce(x.pf,0) pf,coalesce(x.pa,0) pa,coalesce(x.regional_wins,0) rw,coalesce(x.regional_losses,0) rl,
      coalesce(x.weighted_wins,0) ww,coalesce(x.weighted_losses,0) wl,
      x.weighted_wins/nullif(x.weighted_wins+x.weighted_losses,0) weighted_pct
    from jsonb_array_elements(p_entries) e join public.season_teams t on t.season=p_season and t.school=(e->>'id')::uuid
    left join totals x on x.school=t.school
  ), national as (
    select *,row_number() over(order by case when p_week=0 then 0 else (e->>'rating')::numeric end desc,
      pf-pa desc,(e->>'wins')::int desc,pf desc,pa,start_rank) position
    from entries
  ), regional as (
    select *,row_number() over(partition by competition_region order by weighted_pct desc nulls last,position) region_rank,
      row_number() over(partition by competition_region,competition_division order by weighted_pct desc nulls last,position) division_rank
    from national
  ) select jsonb_agg(e||jsonb_build_object('position',position,'pointsFor',pf,'pointsAgainst',pa,'differential',pf-pa,
    'regionalWins',rw,'regionalLosses',rl,'weightedWins',ww,'weightedLosses',wl,'weightedWinPct',weighted_pct,
    'regionRank',region_rank,'regionalDivisionRank',division_rank) order by position) from regional
$$;

create or replace function public.publish_standings(p_season int,p_week int) returns void
language sql security invoker set search_path='' as $$
  insert into public.ranking_releases(season,week,standings)
  select p_season,p_week,public.rank_release_entries(p_season,p_week,jsonb_agg(jsonb_build_object(
    'id',t.school,'rating',t.elo,'wins',t.wins,'losses',t.losses,'school',jsonb_build_object('name',s.name,'slug',s.slug))))
  from public.season_teams t join public.schools s on s.id=t.school where t.season=p_season
  on conflict(season,week) do update set corrected=excluded.standings
    where coalesce(ranking_releases.corrected,ranking_releases.standings) is distinct from excluded.standings
$$;
update public.ranking_releases r set corrected=public.rank_release_entries(r.season,r.week,coalesce(r.corrected,r.standings));

-- Chicago wall-clock deadlines are converted with the database timezone rules.
create function public.chicago_deadline(p_sunday date) returns timestamptz
language sql stable security invoker set search_path='' as $$
  select (p_sunday+time '23:00') at time zone 'America/Chicago'
$$;
create table public.competition_deadlines (
  season int references public.competition_seasons, week int check(week between 1 and 19),
  deadline timestamptz not null, extended_until timestamptz,
  primary key(season,week), check(extended_until is null or extended_until>deadline)
);
alter table public.competition_deadlines enable row level security;
revoke all on public.competition_deadlines from public,anon,authenticated;
grant select,insert,update on public.competition_deadlines to service_role;
create function public.seed_deadlines(p_season int,p_closed int) returns void
language sql security invoker set search_path='' as $$
  insert into public.competition_deadlines(season,week,deadline)
  select p_season,w,public.chicago_deadline(((now() at time zone 'America/Chicago')::date
    + ((7-extract(dow from now() at time zone 'America/Chicago')::int)%7)
    + 7*(w-p_closed-1)+case when public.chicago_deadline((now() at time zone 'America/Chicago')::date)<=now()
       and extract(dow from now() at time zone 'America/Chicago')=0 then 7 else 0 end)::date)
  from generate_series(p_closed+1,19) w on conflict do nothing
$$;
select public.seed_deadlines(season,closed_week) from public.competition_seasons where not archived;
create function public.initialize_deadlines() returns trigger language plpgsql security invoker set search_path='' as $$
begin perform public.seed_deadlines(new.season,0); return new; end $$;
create trigger season_deadlines after insert on public.competition_seasons for each row execute function public.initialize_deadlines();
create function public.game_deadline(p_season int,p_week int) returns timestamptz
language sql stable security invoker set search_path='' as $$
  select coalesce(extended_until,deadline) from public.competition_deadlines where season=p_season and week=p_week
$$;

-- Capability checks are scoped, and do not confer unrelated staff privileges.
create function public.staff_capability(p_actor text,p_access jsonb,p_capability text) returns boolean
language sql stable security invoker set search_path='' as $$
 select coalesce(public.discord_leadership(p_actor,p_access) or (
   p_access->>'actor'=p_actor and jsonb_typeof(p_access->'roles')='array' and exists(select 1 from public.player_identities where discord_user_id=p_actor)
   and case p_capability
     when 'administration' then (p_access->'roles') ? '1581106144179523594'
     when 'routine_results' then (p_access->'roles') ? '1581106144179523594'
     when 'operations' then (p_access->'roles') ? '1581106144179523594'
     when 'review_stats' then (p_access->'roles') ?| array['1581106144179523594','1581106210990587945']
     when 'incident' then (p_access->'roles') ?| array['1581106161921556480','1581106144179523594']
     when 'moderation' then (p_access->'roles') ? '1581106149711941782'
     when 'moderation_report' then (p_access->'roles') ?| array['1581106149711941782','1581106150848466984']
     when 'support' then (p_access->'roles') ? '1581106151674744854'
     when 'awards' then (p_access->'roles') ?| array['1581106144179523594','1581106210990587945']
     else false end),false)
$$;
create function public.extend_competition_week(p_access jsonb,p_actor uuid,p_season int,p_week int,p_until timestamptz,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare discord text; closed int;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.staff_capability(discord,p_access,'operations') then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  if p_week<=closed or p_until<=now() or length(trim(coalesce(p_reason,''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
  update public.competition_deadlines set extended_until=p_until where season=p_season and week=p_week
    and p_until>coalesce(extended_until,deadline);
  if not found then raise invalid_parameter_value; end if;
  insert into public.league_audit(actor,action,details) values(discord,'extend_week',jsonb_build_object('season',p_season,'week',p_week,'until',p_until,'reason',p_reason));
end $$;

-- Only ordinary forfeit winners receive suspension credit, with the frozen roster.
create or replace view public.suspension_balance with(security_invoker=true) as
select s.id,s.player,greatest(s.games-(select count(*) from public.competition_games g
  where g.started_at>=s.issued_at and exists(select 1 from jsonb_array_elements(g.roster) m
    where m->'suspensions' @> jsonb_build_array(s.id) and (g.result->>'kind'='played' or
      (g.result->>'kind'='forfeit' and (g.result->>(m->>'side'))::int=30)))),0) remaining,s.issued_at
from public.player_suspensions s;

revoke all on function public.rank_release_entries(int,int,jsonb),public.chicago_deadline(date),public.seed_deadlines(int,int),
  public.initialize_deadlines(),public.game_deadline(int,int),public.staff_capability(text,jsonb,text),
  public.extend_competition_week(jsonb,uuid,int,int,timestamptz,text) from public,anon,authenticated;
grant execute on function public.rank_release_entries(int,int,jsonb),public.chicago_deadline(date),public.seed_deadlines(int,int),
  public.initialize_deadlines(),public.game_deadline(int,int),public.staff_capability(text,jsonb,text),
  public.extend_competition_week(jsonb,uuid,int,int,timestamptz,text) to service_role;
