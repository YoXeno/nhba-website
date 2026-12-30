alter table public.competition_games add column bracket_slot text,
  add column advance_school uuid references public.schools,
  add constraint playoff_advancement_school check(advance_school is null or (stage<>'regular' and advance_school in (home,away)));
create unique index competition_bracket_slot on public.competition_games(season,week,bracket_slot) where bracket_slot is not null;

create function public.official_winner(g public.competition_games) returns uuid
language sql immutable security invoker set search_path='' as $$
  select case when g.result is null then null when g.result->>'kind'='double-forfeit' then g.advance_school
    when (g.result->>'home')::int>(g.result->>'away')::int then g.home
    when (g.result->>'away')::int>(g.result->>'home')::int then g.away end
$$;
create function public.clear_playoff_advancement() returns trigger language plpgsql security invoker set search_path='' as $$
begin if old.result is distinct from new.result then new.advance_school:=null; end if; return new; end $$;
create trigger reset_playoff_advancement before update of result on public.competition_games for each row execute function public.clear_playoff_advancement();

-- Pairings are derived from published week 14 and fixed source slots, never from current Elo.
create function public.expected_playoff_games(p_season int,p_week int)
returns table(slot text,stage text,home uuid,away uuid) language sql stable security invoker set search_path='' as $$
 with ranked as (
   select t.school,t.competition_region region,t.competition_division division,(e->>'position')::int rank,
     (e->>'regionalDivisionRank')::int regional_rank
   from public.ranking_releases r cross join lateral jsonb_array_elements(coalesce(r.corrected,r.standings)) e
   join public.season_teams t on t.season=r.season and t.school=(e->>'id')::uuid
   where r.season=p_season and r.week=14
 ), semifinal as (
   select a.region||':'||a.division||':'||a.regional_rank slot,'regional' stage,a.school home,b.school away
   from ranked a join ranked b using(region,division) where a.regional_rank in (1,2) and b.regional_rank=5-a.regional_rank
 ), regional_final as (
   select split_part(a.bracket_slot,':',1)||':'||split_part(a.bracket_slot,':',2)||':final' slot,'regional' stage,
     public.official_winner(a) first_team,public.official_winner(b) second_team
   from public.competition_games a join public.competition_games b on b.season=a.season and b.week=a.week
     and b.bracket_slot=regexp_replace(a.bracket_slot,':1$',':2')
   where a.season=p_season and a.week=15 and a.bracket_slot like '%:1'
 ), qualifiers as (
   select distinct t.school,t.division,t.rank from ranked t join public.competition_games g on g.season=p_season and g.week=16 and t.school in (g.home,g.away)
   where public.official_winner(g) is not null
 ), national_seeds as (select *,row_number() over(partition by division order by rank) seed from qualifiers),
 national_quarter as (
   select a.division||':q'||p.slot slot,'national' stage,a.school home,b.school away
   from (values(1,1),(2,4),(3,2),(4,3)) p(slot,seed)
   join national_seeds a on a.seed=p.seed join national_seeds b on b.division=a.division and b.seed=9-a.seed
 ), national_later as (
   select a.bracket_slot,public.official_winner(a) first_team,public.official_winner(b) second_team,
     split_part(a.bracket_slot,':',1)||case when p_week=18 then ':s'||case when a.bracket_slot like '%q1' then '1' else '2' end else ':final' end slot
   from public.competition_games a join public.competition_games b on b.season=a.season and b.week=a.week
     and b.bracket_slot=case when p_week=18 then case when a.bracket_slot like '%q1' then replace(a.bracket_slot,'q1','q2') else replace(a.bracket_slot,'q3','q4') end
       else replace(a.bracket_slot,'s1','s2') end
   where a.season=p_season and a.week=p_week-1 and ((p_week=18 and (a.bracket_slot like '%q1' or a.bracket_slot like '%q3')) or (p_week=19 and a.bracket_slot like '%s1'))
 )
 select * from semifinal where p_week=15
 union all select f.slot,f.stage,case when a.regional_rank<b.regional_rank then f.first_team else f.second_team end,
   case when a.regional_rank<b.regional_rank then f.second_team else f.first_team end from regional_final f join ranked a on a.school=f.first_team join ranked b on b.school=f.second_team where p_week=16
 union all select * from national_quarter where p_week=17
 union all select n.slot,'national',case when a.rank<b.rank then n.first_team else n.second_team end,
   case when a.rank<b.rank then n.second_team else n.first_team end from national_later n join ranked a on a.school=n.first_team join ranked b on b.school=n.second_team where p_week in (18,19)
$$;
create function public.playoff_count(p_week int) returns int language sql immutable security invoker set search_path='' as $$
 select case p_week when 15 then 16 when 16 then 8 when 17 then 8 when 18 then 4 when 19 then 2 else 16 end
$$;
create function public.playoff_consistent(p_season int,p_through int) returns boolean
language sql stable security invoker set search_path='' as $$
 select not exists(select 1 from generate_series(15,p_through) w where
   (select count(*) from public.expected_playoff_games(p_season,w))<>public.playoff_count(w) or
   (select count(*) from public.competition_games where season=p_season and week=w)<>public.playoff_count(w) or
   exists(select 1 from public.expected_playoff_games(p_season,w) e left join public.competition_games g
     on g.season=p_season and g.week=w and g.bracket_slot=e.slot and g.stage=e.stage and g.home=e.home and g.away=e.away where g.id is null))
$$;
create function public.playoff_division_consistent(p_season int,p_through int,p_division text) returns boolean
language sql stable security invoker set search_path='' as $$
 select not exists(select 1 from generate_series(15,p_through) w where
   (select count(*) from public.expected_playoff_games(p_season,w) e join public.season_teams t on t.season=p_season and t.school=e.home where t.competition_division=p_division)<>public.playoff_count(w)/2 or
   (select count(*) from public.competition_games g join public.season_teams t on t.season=g.season and t.school=g.home where g.season=p_season and g.week=w and t.competition_division=p_division)<>public.playoff_count(w)/2 or
   exists(select 1 from public.expected_playoff_games(p_season,w) e join public.season_teams t on t.season=p_season and t.school=e.home
     left join public.competition_games g on g.season=p_season and g.week=w and g.bracket_slot=e.slot and g.stage=e.stage and g.home=e.home and g.away=e.away
     where t.competition_division=p_division and g.id is null))
$$;

create function public.assign_playoffs(p_access jsonb,p_actor uuid,p_season int,p_repair boolean default false,p_reason text default null)
returns void language plpgsql security invoker set search_path='' as $$
declare discord text; closed int; target int; m record;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  target:=closed+1;
  if target not between 15 and 19 or exists(select 1 from public.competition_games g where g.season=p_season and g.week<=closed and
    (g.result is null or (g.stage<>'regular' and public.official_winner(g) is null))) or not public.playoff_consistent(p_season,closed)
    or (select count(*) from public.expected_playoff_games(p_season,target))<>public.playoff_count(target) then raise exception 'bracket_review'; end if;
  if exists(select 1 from public.competition_games where season=p_season and week=target) then
    if public.playoff_consistent(p_season,target) then return; end if;
    if not p_repair or length(trim(coalesce(p_reason,''))) not between 1 and 1500
      or exists(select 1 from public.competition_games where season=p_season and week=target and (version<>0 or state<>'assigned'))
      then raise exception 'bracket_review'; end if;
    -- An explicit audited repair is allowed only for pristine assignments.
    delete from public.competition_games where season=p_season and week=target;
  end if;
  for m in select * from public.expected_playoff_games(p_season,target) loop
    insert into public.competition_games(season,week,stage,home,away,bracket_slot) values(p_season,target,m.stage,m.home,m.away,m.slot);
  end loop;
  insert into public.league_audit(actor,action,details) values(discord,case when p_repair then 'repair_bracket' else 'assign_playoffs' end,
    jsonb_build_object('season',p_season,'week',target,'reason',p_reason));
end $$;
-- Delete is restricted to the service role and only used by the explicit pristine repair RPC.
grant delete on public.competition_games to service_role;

create function public.resolve_playoff_double_forfeit(p_access jsonb,p_actor uuid,p_game uuid,p_winner uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare discord text; g public.competition_games;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  perform 1 from public.competition_seasons s join public.competition_games m on m.season=s.season where m.id=p_game and not s.archived for update of s;
  if not found then raise no_data_found; end if;
  select * into strict g from public.competition_games where id=p_game for update;
  if g.stage='regular' or g.result->>'kind' is distinct from 'double-forfeit' or p_winner not in (g.home,g.away)
    or length(trim(coalesce(p_reason,''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
  if exists(select 1 from public.schools where id in (g.home,g.away) and (p_access->'roles') ? discord_role_id)
    or exists(select 1 from public.team_signings t join public.schools s on s.name=t.school where t.player_auth_user_id=p_actor and t.status='active' and s.id in (g.home,g.away))
    or exists(select 1 from jsonb_array_elements(g.roster) m join public.player_identities i on i.player_slug=(m->>'player')::uuid where i.auth_user_id=p_actor)
    or ((p_access->'roles') ? '1581106157987303557' and public.discord_coach(discord,p_access) is null)
    then raise insufficient_privilege; end if;
  update public.competition_games set advance_school=p_winner where id=p_game;
  insert into public.league_audit(actor,action,details) values(discord,'playoff_double_forfeit',jsonb_build_object('game',p_game,'winner',p_winner,'reason',p_reason));
end $$;

create or replace function public.close_competition_week(p_access jsonb,p_actor uuid,p_season int,p_week int) returns void
language plpgsql security invoker set search_path='' as $$
declare closed int;
begin
  if not public.discord_leadership((select discord_user_id from public.player_identities where auth_user_id=p_actor),p_access) then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  if closed=p_week then return; end if;
  if closed+1<>p_week or p_week>19 or (select count(*) from public.competition_games where season=p_season and week=p_week)<>public.playoff_count(p_week)
    or exists(select 1 from public.competition_games g where g.season=p_season and g.week<=p_week and (g.result is null or (g.stage<>'regular' and public.official_winner(g) is null)))
    or not public.playoff_consistent(p_season,p_week) then raise exception 'unresolved_week'; end if;
  perform public.publish_standings(p_season,p_week);
  update public.competition_seasons set closed_week=p_week where season=p_season;
end $$;

create function public.archive_competition(p_access jsonb,p_actor uuid,p_season int) returns void
language plpgsql security invoker set search_path='' as $$
declare discord text; closed int;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  if closed<>19 or not public.playoff_consistent(p_season,19) or exists(select 1 from public.competition_games g where g.season=p_season and (g.result is null or (g.stage<>'regular' and public.official_winner(g) is null)))
    or exists(select 1 from public.league_cases c join public.competition_games g on g.id=c.game where g.season=p_season and c.status='open' and c.kind in ('incident','correction')) then raise exception 'unresolved_season'; end if;
  update public.competition_seasons set archived=true where season=p_season;
  insert into public.league_audit(actor,action,details) values(discord,'archive_season',jsonb_build_object('season',p_season));
end $$;

create or replace function public.current_rankings() returns jsonb language sql stable security invoker set search_path='' as $$
  select jsonb_build_object('season',r.season,'week',r.week,'publishedAt',r.published_at,'standings',coalesce(r.corrected,r.standings))
  from public.ranking_releases r where public.playoff_consistent(r.season,r.week) and not exists(select 1 from public.competition_games g
  where g.season=r.season and g.week<=r.week and (g.result is null or (g.stage<>'regular' and public.official_winner(g) is null)))
  order by r.season desc,r.week desc limit 1
$$;
revoke all on function public.official_winner(public.competition_games),public.clear_playoff_advancement(),public.expected_playoff_games(int,int),
  public.playoff_count(int),public.playoff_consistent(int,int),public.assign_playoffs(jsonb,uuid,int,boolean,text),
  public.resolve_playoff_double_forfeit(jsonb,uuid,uuid,uuid,text),public.archive_competition(jsonb,uuid,int) from public,anon,authenticated;
grant execute on function public.official_winner(public.competition_games),public.clear_playoff_advancement(),public.expected_playoff_games(int,int),
  public.playoff_count(int),public.playoff_consistent(int,int),public.assign_playoffs(jsonb,uuid,int,boolean,text),
  public.resolve_playoff_double_forfeit(jsonb,uuid,uuid,uuid,text),public.archive_competition(jsonb,uuid,int) to service_role;
revoke all on function public.playoff_division_consistent(int,int,text) from public,anon,authenticated;
grant execute on function public.playoff_division_consistent(int,int,text) to service_role;
