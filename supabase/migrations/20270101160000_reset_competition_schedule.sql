-- Reset only pristine generated matchups and their calendar. Keep the season,
-- frozen membership, opening Elo, signings, transfers and historical seasons.
-- No arbitrary substitute deadline is written when scheduling is paused.
create function public.can_reset_competition_schedule(p_season int) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.competition_seasons where season=p_season and not archived and closed_week=0)
    and exists(select 1 from public.competition_games where season=p_season)
    and not exists(select 1 from public.competition_games g where g.season=p_season and
      (g.stage<>'regular' or g.state<>'assigned' or g.version<>0 or g.tipoff is not null or g.proposed_by is not null
       or g.started_at is not null or g.completed_at is not null or g.roster is not null or g.candidate is not null or g.result is not null))
    and not exists(select 1 from public.game_events e join public.competition_games g on g.id=e.game_id where g.season=p_season)
    and not exists(select 1 from public.game_segments e join public.competition_games g on g.id=e.game_id where g.season=p_season)
    and not exists(select 1 from public.elo_history e join public.competition_games g on g.id=e.game_id where g.season=p_season)
    and not exists(select 1 from public.league_cases e join public.competition_games g on g.id=e.game where g.season=p_season)
    and not exists(select 1 from public.game_notifications e join public.competition_games g on g.id=e.game where g.season=p_season)
    and not exists(select 1 from public.ranking_releases where season=p_season and week<>0)
    and not exists(select 1 from public.season_teams where season=p_season and (wins<>0 or losses<>0 or elo<>start_elo))
$$;

create function public.reset_competition_schedule(p_access jsonb,p_actor uuid,p_season int,p_expected_game uuid,p_reason text)
returns int language plpgsql security invoker set search_path='' as $$
declare discord text; removed int;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if p_expected_game is null or length(trim(coalesce(p_reason,''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
  perform 1 from public.competition_seasons where season=p_season and not archived for update;
  if not found then raise exception 'schedule_reset_conflict'; end if;
  -- Serialize against game transitions; old confirmations cannot reset a regenerated schedule.
  perform 1 from public.competition_games where season=p_season order by id for update;
  if not exists(select 1 from public.competition_games where season=p_season and id=p_expected_game)
     or not public.can_reset_competition_schedule(p_season)
    then raise exception 'schedule_reset_conflict'; end if;
  delete from public.competition_games where season=p_season;
  get diagnostics removed=row_count;
  delete from public.competition_deadlines where season=p_season;
  insert into public.league_audit(actor,action,details) values(discord,'reset_pristine_schedule',
    jsonb_build_object('season',p_season,'gamesRemoved',removed,'reason',trim(p_reason)));
  return removed;
end $$;

-- Existing explicit recruitment/release controls still apply in a paused season.
-- Transfer limits remain bound to the same season, with no fabricated deadline.
create function public.regular_roster_window_open(p_season int) returns boolean
language sql stable security invoker set search_path='' as $$
  select exists(select 1 from public.competition_seasons c where c.season=p_season and not c.archived and c.closed_week<14
    and ((c.closed_week=0 and not exists(select 1 from public.competition_games g where g.season=c.season))
      or now()<=public.game_deadline(c.season,14)))
$$;

grant delete on public.competition_deadlines to service_role;
revoke all on function public.can_reset_competition_schedule(int),public.reset_competition_schedule(jsonb,uuid,int,uuid,text),
  public.regular_roster_window_open(int) from public,anon,authenticated;
grant execute on function public.can_reset_competition_schedule(int),public.reset_competition_schedule(jsonb,uuid,int,uuid,text),
  public.regular_roster_window_open(int) to service_role;

create or replace function public.start_competition(p_access jsonb,p_actor uuid,p_season int) returns void
language plpgsql security invoker set search_path='' as $$
declare
  region_teams uuid[];
  pair int;
  week_no int;
  first_school uuid;
  second_school uuid;
  existing public.competition_seasons;
begin
  if not public.discord_leadership((select discord_user_id from public.player_identities where auth_user_id=p_actor),p_access) then raise insufficient_privilege; end if;
  select * into existing from public.competition_seasons where season=p_season for update;
  if found then
    -- Only a paused, unplayed active season can be regenerated.
    if existing.archived or exists(select 1 from public.competition_games where season=p_season) then return; end if;
    if existing.closed_week<>0 or exists(select 1 from public.competition_deadlines where season=p_season)
      or (select count(*) from public.season_teams where season=p_season)<>32
      then raise exception 'schedule_reset_conflict'; end if;
    perform public.seed_deadlines(p_season,0);
  else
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
  end if;
  if (select count(*) from (select competition_region,competition_division from public.season_teams
      where season=p_season group by competition_region,competition_division having count(*)=4) groups_ok)<>8
    then raise exception 'invalid_distribution'; end if;
  -- Circle method. Reverse venues for the second pass. No dates are assigned.
  for region_teams in select array_agg(t.school order by s.slug) from public.season_teams t join public.schools s on s.id=t.school where t.season=p_season group by t.competition_region order by t.competition_region loop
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

create or replace function public.roster_window(p_school uuid,p_operation text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare s int; closed int; division text;
begin
  select t.season,c.closed_week,t.competition_division into s,closed,division from public.season_teams t
    join public.competition_seasons c on c.season=t.season where not c.archived and t.school=p_school;
  if s is null then return not exists(select 1 from public.competition_seasons where not archived); end if;
  if public.regular_roster_window_open(s) then return true; end if;
  if exists(select 1 from public.competition_games g join public.season_teams t on t.season=g.season and t.school=g.home
    where g.season=s and g.week=19 and t.competition_division=division and public.official_winner(g) is not null)
    and public.playoff_division_consistent(s,19,division) then return true; end if;
  if p_operation='recruitment' then return false; end if;
  -- A regional finalist qualifies even after losing the final. Only semifinal or national losses eliminate.
  return public.playoff_division_consistent(s,coalesce((select max(week) from public.competition_games where season=s and stage<>'regular'),14),division)
    and exists(select 1 from public.competition_games g where g.season=s and g.week in (15,17,18,19)
      and p_school in (g.home,g.away) and public.official_winner(g) is not null and public.official_winner(g)<>p_school);
end $$;

create or replace function public.approve_transfer_exception(p_access jsonb,p_actor uuid,p_season int,p_player uuid,p_reason text) returns void
language plpgsql security invoker set search_path='' as $$
declare discord text;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if length(trim(coalesce(p_reason,''))) not between 1 and 1500 or not public.regular_roster_window_open(p_season) then raise invalid_parameter_value; end if;
  insert into public.transfer_exceptions(season,player,reason,approved_by) values(p_season,p_player,p_reason,p_actor);
  insert into public.league_audit(actor,action,details) values(discord,'transfer_exception',jsonb_build_object('season',p_season,'player',p_player,'reason',p_reason));
end $$;

create or replace function public.recruit(p_access jsonb,p_actor text,p_action text,p_id uuid)
returns uuid language plpgsql security invoker set search_path='' as $$
declare
  app public.player_applications;
  team public.schools;
  member public.player_identities;
  offer public.signing_offers;
  target_school text;
  target_player uuid;
  reference uuid;
  operation_name text;
  controls_open boolean;
  previous public.team_signings;
  season_no int;
  prior_division text;
  target_division text;
  exception_id uuid;
  transfer_id uuid;
  suspension_id uuid;
begin
  if p_action='direct_offer' then
    target_school:=public.discord_coach(p_actor,p_access);
    if target_school is null then raise insufficient_privilege; end if;
    target_player:=p_id;
  elsif p_action='revoke_offer' then
    select school,player into strict target_school,target_player from public.signing_offers where id=p_id;
  elsif p_action in ('offer','revoke') then
    select school,auth_user_id into strict target_school,target_player from public.player_applications where id=p_id;
  elsif p_action='release' then
    select school,player_auth_user_id into strict target_school,target_player from public.team_signings where id=p_id and status='active';
  elsif p_action in ('accept','decline') then
    select school,player into strict target_school,target_player from public.signing_offers where id=p_id;
  else raise invalid_parameter_value; end if;

  -- One lock per school prevents two acceptances taking slot 15. One lock per
  -- identity serializes decisions on competing offers, including different teams.
  select * into strict team from public.schools where name=target_school and is_active for update;
  select * into strict member from public.player_identities where auth_user_id=target_player
    and verified_at is not null and discord_role_synced_at is not null for update;
  if p_action in ('accept','decline') then
    if member.discord_user_id is distinct from p_actor then raise insufficient_privilege; end if;
  elsif public.discord_coach(p_actor,p_access) is distinct from team.name then raise insufficient_privilege; end if;

  if p_action in ('offer','direct_offer','accept','release') then
    operation_name:=case when p_action='release' then 'release' else 'recruitment' end;
    select bool_and(enabled) and bool_or(scope='league') into controls_open from (
      select enabled,scope from public.league_controls where operation=operation_name
        and scope in ('league',team.division,'school:'||team.id::text) for share
    ) controls;
    if controls_open is distinct from true or not public.roster_window(team.id,operation_name) then raise exception 'operation_closed'; end if;
    if p_action<>'release' and public.player_restricted(member.player_slug) then raise exception 'eligibility_restricted'; end if;
    if p_action<>'release' and team.discord_role_id is null then raise exception 'unmapped'; end if;
  end if;

  if p_action='release' then
    update public.team_signings set release_granted_at=now() where id=p_id and status='active'
      and release_granted_at is null returning id into strict reference;
  elsif p_action in ('revoke','revoke_offer') then
    update public.signing_offers set status='revoked',decided_at=now()
      where school=team.name and player=target_player and status='pending'
        and (p_action='revoke' or id=p_id) returning id into strict reference;
  elsif p_action='decline' then
    update public.signing_offers set status='declined',decided_at=now()
      where id=p_id and status='pending' and expires_at>now() returning id into strict reference;
  else
    if p_action='accept' then
      select * into strict offer from public.signing_offers where id=p_id and status='pending'
        and expires_at>clock_timestamp() for update;
      if public.discord_coach(offer.issuer,p_access) is distinct from team.name then raise insufficient_privilege; end if;
    end if;
    -- Existing application-backed offers retain their original validation. Direct
    -- offers never create an application or impersonate the player's consent.
    if p_action='offer' or (p_action='accept' and offer.application_id is not null) then
      select * into strict app from public.player_applications
        where id=case when p_action='offer' then p_id else offer.application_id end
          and status='pending' and auth_user_id=target_player and school=team.name
          and discord_user_id=member.discord_user_id and roblox_user_id=member.roblox_user_id for update;
    else
      select * into app from public.player_applications where status='pending'
        and auth_user_id=target_player and school=team.name
        and discord_user_id=member.discord_user_id and roblox_user_id=member.roblox_user_id for update;
    end if;
    select * into previous from public.team_signings where player_auth_user_id=target_player and status='active' for update;
    if previous.id is not null then
      select c.season into season_no from public.competition_seasons c where not c.archived and public.regular_roster_window_open(c.season) for share;
      if season_no is null or previous.school=team.name then raise exception 'already_signed'; end if;
      select t.competition_division into prior_division from public.season_teams t join public.schools s on s.id=t.school where t.season=season_no and s.name=previous.school;
      select t.competition_division into target_division from public.season_teams t where t.season=season_no and t.school=team.id;
      if prior_division is null or target_division is null then raise exception 'transfer_closed'; end if;
      if exists(select 1 from public.season_transfers where season=season_no and player=member.player_slug) then
        select id into exception_id from public.transfer_exceptions where season=season_no and player=member.player_slug and used_by is null order by approved_at limit 1 for update;
        if exception_id is null then raise exception 'transfer_limit'; end if;
      end if;
    end if;
    if (select count(*) from public.team_signings where school=team.name and status='active')>=15
      then raise exception 'roster_full'; end if;
    if p_action in ('offer','direct_offer') then
      update public.signing_offers set status='expired',decided_at=now()
        where player=target_player and school=team.name and status='pending' and expires_at<=now();
      insert into public.signing_offers(application_id,player,school,issuer)
        values(app.id,target_player,team.name,p_actor) returning id into reference;
    else
      if previous.id is not null then
        update public.team_signings set status='released',released_at=now() where id=previous.id;
        if prior_division=target_division and previous.release_granted_at is null then
          insert into public.player_suspensions(player,games,issued_by,evidence) values(member.player_slug,3,
            (select auth_user_id from public.player_identities where discord_user_id=offer.issuer),'Approved same-division transfer waiting period') returning id into suspension_id;
        end if;
      end if;
      insert into public.team_signings(player_auth_user_id,school,signed_by_discord_id)
        values(target_player,team.name,offer.issuer) returning id into reference;
      if previous.id is not null then
        insert into public.season_transfers(season,player,from_signing,to_signing,suspension) values(season_no,member.player_slug,previous.id,reference,suspension_id) returning id into transfer_id;
        if exception_id is not null then update public.transfer_exceptions set used_by=transfer_id where id=exception_id; end if;
      end if;
      update public.signing_offers set status=case when id=p_id then 'accepted' else 'invalidated' end,
        decided_at=now() where player=target_player and status='pending';
      update public.player_applications set status='approved' where id=app.id;
      insert into public.school_role_jobs(signing,previous_school) values(reference,previous.school);
    end if;
  end if;
  insert into public.league_audit(actor,action,details)
    values(p_actor,p_action,jsonb_build_object('id',p_id,'reference',reference,'school',team.name));
  return reference;
end $$;
