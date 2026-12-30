-- Divisional postseason restrictions narrow the existing explicit controls.
create function public.roster_window(p_school uuid,p_operation text) returns boolean
language plpgsql stable security invoker set search_path='' as $$
declare s int; closed int; division text;
begin
  select t.season,c.closed_week,t.competition_division into s,closed,division from public.season_teams t
    join public.competition_seasons c on c.season=t.season where not c.archived and t.school=p_school;
  if s is null then return not exists(select 1 from public.competition_seasons where not archived); end if;
  if closed<14 and now()<=public.game_deadline(s,14) then return true; end if;
  if exists(select 1 from public.competition_games g join public.season_teams t on t.season=g.season and t.school=g.home
    where g.season=s and g.week=19 and t.competition_division=division and public.official_winner(g) is not null)
    and public.playoff_division_consistent(s,19,division) then return true; end if;
  if p_operation='recruitment' then return false; end if;
  -- A regional finalist qualifies even after losing the final. Only semifinal or national losses eliminate.
  return public.playoff_division_consistent(s,coalesce((select max(week) from public.competition_games where season=s and stage<>'regular'),14),division)
    and exists(select 1 from public.competition_games g where g.season=s and g.week in (15,17,18,19)
      and p_school in (g.home,g.away) and public.official_winner(g) is not null and public.official_winner(g)<>p_school);
end $$;

create table public.season_transfers (
  id uuid primary key default gen_random_uuid(),season int not null references public.competition_seasons,
  player uuid not null references public.player_identities(player_slug), from_signing uuid not null references public.team_signings,
  to_signing uuid not null unique references public.team_signings, suspension uuid references public.player_suspensions,
  transferred_at timestamptz not null default now()
);
create index season_transfers_player on public.season_transfers(season,player);
create table public.transfer_exceptions (
  id uuid primary key default gen_random_uuid(),season int not null references public.competition_seasons,
  player uuid not null references public.player_identities(player_slug), reason text not null check(length(trim(reason)) between 1 and 1500),
  approved_by uuid not null references public.player_identities(auth_user_id), approved_at timestamptz not null default now(),
  used_by uuid unique references public.season_transfers
);
alter table public.season_transfers enable row level security;
alter table public.transfer_exceptions enable row level security;
revoke all on public.season_transfers,public.transfer_exceptions from public,anon,authenticated;
grant select,insert on public.season_transfers to service_role;
grant select,insert,update(used_by) on public.transfer_exceptions to service_role;
alter table public.school_role_jobs add column previous_school text references public.schools(name);
create function public.approve_transfer_exception(p_access jsonb,p_actor uuid,p_season int,p_player uuid,p_reason text) returns void
language plpgsql security invoker set search_path='' as $$
declare discord text;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if length(trim(coalesce(p_reason,''))) not between 1 and 1500 or not exists(select 1 from public.competition_seasons where season=p_season and not archived and closed_week<14 and now()<=public.game_deadline(season,14)) then raise invalid_parameter_value; end if;
  insert into public.transfer_exceptions(season,player,reason,approved_by) values(p_season,p_player,p_reason,p_actor);
  insert into public.league_audit(actor,action,details) values(discord,'transfer_exception',jsonb_build_object('season',p_season,'player',p_player,'reason',p_reason));
end $$;
revoke all on function public.roster_window(uuid,text),public.approve_transfer_exception(jsonb,uuid,int,uuid,text) from public,anon,authenticated;
grant execute on function public.roster_window(uuid,text),public.approve_transfer_exception(jsonb,uuid,int,uuid,text) to service_role;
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
  if p_action in ('offer','revoke') then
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

  if p_action in ('offer','accept','release') then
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
  elsif p_action='revoke' then
    update public.signing_offers set status='revoked',decided_at=now()
      where application_id=p_id and status='pending' returning id into strict reference;
  elsif p_action='decline' then
    update public.signing_offers set status='declined',decided_at=now()
      where id=p_id and status='pending' and expires_at>now() returning id into strict reference;
  else
    if p_action='accept' then
      select * into strict offer from public.signing_offers where id=p_id and status='pending'
        and expires_at>clock_timestamp() for update;
      if public.discord_coach(offer.issuer,p_access) is distinct from team.name then raise insufficient_privilege; end if;
    end if;
    select * into strict app from public.player_applications
      where id=coalesce(offer.application_id,p_id) and status='pending' and auth_user_id=target_player
      and school=team.name and discord_user_id=member.discord_user_id and roblox_user_id=member.roblox_user_id for update;
    select * into previous from public.team_signings where player_auth_user_id=target_player and status='active' for update;
    if previous.id is not null then
      select c.season into season_no from public.competition_seasons c where not c.archived and c.closed_week<14 and now()<=public.game_deadline(c.season,14) for share;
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
    if p_action='offer' then
      update public.signing_offers set status='expired',decided_at=now()
        where application_id=p_id and status='pending' and expires_at<=now();
      insert into public.signing_offers(application_id,player,school,issuer)
        values(p_id,target_player,team.name,p_actor) returning id into reference;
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
revoke all on function public.recruit(jsonb,text,text,uuid) from public,anon,authenticated;
grant execute on function public.recruit(jsonb,text,text,uuid) to service_role;
