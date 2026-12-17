-- Review after registration_safety, results_intake, recruitment and official_k40.
-- Authorization comes from a fresh Discord lookup by the server. A browser must
-- never be able to submit p_access directly or execute the privileged RPCs.
-- Keep legacy coaching rows intact as history. No existing controls are opened.
revoke all on public.league_staff,public.school_staff from public,anon,authenticated,service_role;
alter table public.schools add constraint school_role_not_reserved check (
  discord_role_id not in (
    '1565815822738526390','1581106143118233671','1565815822797242553',
    '1581106144179523594','1581106149711941782','1581106150848466984',
    '1581106151674744854','1581106157987303557','1565815822797242555',
    '1565815822797242554','1565815822738526397','1581106161921556480',
    '1581106163259412521','1581106210990587945','1581106212957720626',
    '1581106155529306122','1581106160985972736','1579630264697495678',
    '1581105830944579585','1581784638739710045','1581106132309643274'
  )
);

create table public.head_coach_history (
  id uuid primary key default gen_random_uuid(),
  discord_user_id text not null check(discord_user_id ~ '^[0-9]{15,22}$'),
  school text not null references public.schools(name),
  observed_at timestamptz not null,
  ended_at timestamptz check(ended_at >= observed_at)
);
create unique index one_observed_head on public.head_coach_history(school) where ended_at is null;
create unique index one_observed_school on public.head_coach_history(discord_user_id) where ended_at is null;
alter table public.head_coach_history enable row level security;
revoke all on public.head_coach_history from public,anon,authenticated,service_role;
grant select,insert,update(ended_at) on public.head_coach_history to service_role;
alter table public.nhba_discord_settings add column coaches_observed_at timestamptz;

-- Full, validated guild scans only. Never record an empty scan after a Discord failure.
-- Times describe when the application observed changes, not Discord grant timestamps.
create function public.observe_head_coaches(p_observed timestamptz,p_coaches jsonb)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if jsonb_typeof(p_coaches) is distinct from 'array' or p_observed is null
    or jsonb_array_length(p_coaches)>32 or exists(
      select 1 from jsonb_to_recordset(p_coaches) c(discord_user_id text, school text, is_head_coach boolean)
      left join public.schools s on s.name=c.school and s.is_active
      where s.discord_role_id is null or c.is_head_coach is distinct from true or c.discord_user_id is null
    ) then raise invalid_parameter_value; end if;

  -- Serialize snapshots and reject late responses from older scans.
  update public.nhba_discord_settings set coaches_observed_at=p_observed
    where id and guild_id='1565815822738526390' and head_coach_role_id='1581106157987303557'
    and (coaches_observed_at is null or coaches_observed_at <= p_observed);
  if not found then raise serialization_failure; end if;

  with ended as (
    update public.head_coach_history h set ended_at=p_observed
      where ended_at is null and not exists(
        select 1 from jsonb_to_recordset(p_coaches) c(discord_user_id text,school text)
        where c.discord_user_id=h.discord_user_id and c.school=h.school)
      returning h.discord_user_id,h.school
  )
  update public.signing_offers o set status='revoked',decided_at=now() from ended e
    where o.issuer=e.discord_user_id and o.school=e.school and o.status='pending';

  insert into public.head_coach_history(discord_user_id,school,observed_at)
    select c.discord_user_id,c.school,p_observed from jsonb_to_recordset(p_coaches) c(discord_user_id text,school text)
    where not exists(select 1 from public.head_coach_history h where h.ended_at is null
      and h.school=c.school and h.discord_user_id=c.discord_user_id);

  update public.coach_applications a set status='appointed'
    where head and status='pending' and exists(select 1 from public.head_coach_history h
      where h.ended_at is null and h.school=a.school and h.discord_user_id=a.applicant);
end $$;
revoke all on function public.observe_head_coaches(timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.observe_head_coaches(timestamptz,jsonb) to service_role;

-- Only Founders and Overseers currently have approved staff grants (issue #4).
-- Keep leadership separate so future staff grants never imply critical controls.
create function public.discord_leadership(p_actor text,p_access jsonb)
returns boolean language sql stable security invoker set search_path='' as $$
  select coalesce(p_access->>'actor'=p_actor and jsonb_typeof(p_access->'roles')='array'
    and (p_access->'roles') ?| array['1581106143118233671','1565815822797242553']
    and exists(select 1 from public.player_identities where discord_user_id=p_actor),false)
$$;
create function public.discord_staff(p_actor text,p_access jsonb)
returns boolean language sql stable security invoker set search_path='' as $$
  select public.discord_leadership(p_actor,p_access)
$$;
create function public.discord_coach(p_actor text,p_access jsonb)
returns text language sql stable security invoker set search_path='' as $$
  select s.name from public.schools s
    join public.head_coach_history h on h.school=s.name and h.ended_at is null and h.discord_user_id=p_actor
    join public.player_identities i on i.discord_user_id=h.discord_user_id
    where s.is_active and s.discord_role_id=p_access->>'schoolRoleId' and p_access->>'actor'=p_actor
    and jsonb_typeof(p_access->'roles')='array' and (p_access->'roles') ? '1581106157987303557'
    and (p_access->'roles') ? s.discord_role_id
    and (select count(*) from public.schools where (p_access->'roles') ? discord_role_id)=1
$$;
revoke all on function public.discord_leadership(text,jsonb),public.discord_staff(text,jsonb),
  public.discord_coach(text,jsonb) from public,anon,authenticated;
grant execute on function public.discord_leadership(text,jsonb),public.discord_staff(text,jsonb),
  public.discord_coach(text,jsonb) to service_role;

-- Retire old signatures even for the server. The replacement functions preserve
-- the previously reviewed transaction bodies and add server-verified access.
revoke all on function public.set_league_control(text,text,text,boolean) from public,anon,authenticated,service_role;
create function public.set_league_control(p_access jsonb,p_actor text,p_operation text,p_scope text,p_enabled boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not public.discord_leadership(p_actor,p_access)
    then raise insufficient_privilege; end if;
  if (p_operation='registration' and p_scope<>'league') or
    (p_scope not in ('league','I','II') and not exists(
      select 1 from public.schools where 'school:'||id::text=p_scope and is_active))
    then raise invalid_parameter_value; end if;
  insert into public.league_controls values (p_operation,p_scope,p_enabled)
    on conflict(operation,scope) do update set enabled=excluded.enabled;
  insert into public.league_audit(actor,action,details) values(p_actor,'control',
    jsonb_build_object('operation',p_operation,'scope',p_scope,'enabled',p_enabled));
end $$;
revoke all on function public.set_league_control(jsonb,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.set_league_control(jsonb,text,text,text,boolean) to service_role;

revoke all on function public.save_school_roles(text,jsonb,text,text) from public,anon,authenticated,service_role;
create function public.save_school_roles(p_access jsonb,p_actor text,p_roles jsonb,p_guild text,p_head text)
returns void language plpgsql security invoker set search_path='' as $$
declare item record;
begin
  if not public.discord_leadership(p_actor,p_access) then raise insufficient_privilege; end if;
  if p_guild is distinct from '1565815822738526390' or p_head is distinct from '1581106157987303557'
    then raise invalid_parameter_value; end if;
  -- Lock the directory while validating a complete one-to-one match. Preserve existing IDs.
  if jsonb_typeof(p_roles) is distinct from 'object' then raise invalid_parameter_value; end if;
  perform 1 from public.schools where is_active order by id for update;
  if (select count(*) from public.schools where is_active)<>32
    or (select count(*) from jsonb_each(p_roles))<>32
    or (select count(distinct r.value) from jsonb_each_text(p_roles) r
      join public.schools s on s.id::text=r.key and s.is_active
      where jsonb_typeof(p_roles->r.key)='string' and r.value ~ '^[0-9]{15,22}$')<>32
    then raise invalid_parameter_value; end if;
  update public.nhba_discord_settings set guild_id=p_guild,head_coach_role_id=p_head,updated_at=now()
    where id and (guild_id is null or guild_id=p_guild) and (head_coach_role_id is null or head_coach_role_id=p_head);
  if not found then raise exception 'settings_conflict'; end if;
  for item in select * from jsonb_each_text(p_roles) order by key loop
    update public.schools set discord_role_id=item.value,updated_at=now() where id=item.key::uuid
      and is_active and (discord_role_id is null or discord_role_id=item.value);
    if not found then raise exception 'mapping_conflict'; end if;
  end loop;
  insert into public.league_audit(actor,action,details) values(p_actor,'syncschools',p_roles);
end $$;
revoke all on function public.save_school_roles(jsonb,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.save_school_roles(jsonb,text,jsonb,text,text) to service_role;

revoke all on function public.coaching(text,text,text,text,boolean) from public,anon,authenticated,service_role;
create function public.coaching(p_access jsonb,p_actor text,p_action text,p_school text,p_coach text,p_head boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare
  team public.schools;
begin
  select * into strict team from public.schools where name=p_school and is_active for update;
  if p_head is distinct from true then raise insufficient_privilege; end if;
  if p_action='apply' and p_actor=p_coach then
    perform 1 from public.player_identities where discord_user_id=p_coach and verified_at is not null
      and discord_role_synced_at is not null for update;
    if not found then raise exception 'unverified'; end if;
    perform 1 from public.league_controls where operation='registration' and scope='league' and enabled for share;
    if not found then raise exception 'registration_closed'; end if;
    insert into public.coach_applications(applicant,school,head) values(p_actor,p_school,true);
  elsif p_action='decline_coach' and public.discord_staff(p_actor,p_access) then
    update public.coach_applications set status='declined'
      where applicant=p_coach and school=p_school and head and status='pending';
    if not found then raise no_data_found; end if;
  else raise insufficient_privilege; end if;
  insert into public.league_audit(actor,action,details) values(p_actor,p_action,
    jsonb_build_object('school',p_school,'coach',p_coach,'head',p_head));
end $$;
revoke all on function public.coaching(jsonb,text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.coaching(jsonb,text,text,text,text,boolean) to service_role;

revoke all on function public.recruit(text,text,uuid) from public,anon,authenticated,service_role;
create function public.recruit(p_access jsonb,p_actor text,p_action text,p_id uuid)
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
    if controls_open is distinct from true then raise exception 'operation_closed'; end if;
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
    if exists(select 1 from public.team_signings where player_auth_user_id=target_player and status='active')
      then raise exception 'already_signed'; end if;
    if (select count(*) from public.team_signings where school=team.name and status='active')>=15
      then raise exception 'roster_full'; end if;
    if p_action='offer' then
      update public.signing_offers set status='expired',decided_at=now()
        where application_id=p_id and status='pending' and expires_at<=now();
      insert into public.signing_offers(application_id,player,school,issuer)
        values(p_id,target_player,team.name,p_actor) returning id into reference;
    else
      insert into public.team_signings(player_auth_user_id,school,signed_by_discord_id)
        values(target_player,team.name,offer.issuer) returning id into reference;
      update public.signing_offers set status=case when id=p_id then 'accepted' else 'invalidated' end,
        decided_at=now() where player=target_player and status='pending';
      update public.player_applications set status='approved' where id=app.id;
      insert into public.school_role_jobs(signing) values(reference);
    end if;
  end if;
  insert into public.league_audit(actor,action,details)
    values(p_actor,p_action,jsonb_build_object('id',p_id,'reference',reference,'school',team.name));
  return reference;
end $$;
revoke all on function public.recruit(jsonb,text,text,uuid) from public,anon,authenticated;
grant execute on function public.recruit(jsonb,text,text,uuid) to service_role;

revoke all on function public.result_command(uuid,uuid,text,int,text,text,jsonb,text[]) from public,anon,authenticated,service_role;
create function public.result_command(
  p_access jsonb, p_actor uuid, p_game uuid, p_action text, p_version int default null,
  p_hash text default null, p_reason text default null, p_data jsonb default '{}',
  p_originals text[] default null
) returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  g public.competition_games;
  prior public.game_events;
  home_school public.schools;
  away_school public.schools;
  discord text;
  coach text;
  staff boolean;
  conflicted boolean;
  side text;
  winner text;
  segment_hash text;
  candidate jsonb;
  is_mercy boolean;
  violation text;
  body jsonb;
  closed int;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if discord is null then raise insufficient_privilege; end if;
  staff := public.discord_staff(discord,p_access);
  coach := public.discord_coach(discord,p_access);
  if not staff and coach is null then raise insufficient_privilege; end if;

  -- Lock in season, then game order so closure and publication cannot race.
  select s.closed_week into closed from public.competition_seasons s
    join public.competition_games m on s.season=m.season
    where m.id=p_game and not s.archived for update of s;
  if not found then raise no_data_found; end if;
  select * into strict g from public.competition_games where id=p_game for update;
  select * into strict home_school from public.schools where id=g.home;
  select * into strict away_school from public.schools where id=g.away;
  side := case coach when home_school.name then 'home' when away_school.name then 'away' end;
  if side is null and not staff then raise insufficient_privilege; end if;
  conflicted := ((p_access->'roles') ? '1581106157987303557' and coach is null)
    or coalesce((p_access->'roles') ? home_school.discord_role_id,false)
    or coalesce((p_access->'roles') ? away_school.discord_role_id,false)
    or exists(select 1 from public.team_signings where player_auth_user_id=p_actor and status='active'
      and school in (home_school.name,away_school.name))
    or exists(select 1 from jsonb_array_elements(g.roster) m join public.player_identities i
      on i.player_slug=(m->>'player')::uuid where i.auth_user_id=p_actor);
  if p_action='context' then
    return jsonb_build_object('version',g.version,'state',g.state,'home',home_school.slug,
      'away',away_school.slug,'roster',g.roster,'candidate',g.candidate,'choice',g.choice,
      'canRule',staff and not conflicted,'side',side);
  end if;

  if p_action not in ('propose','confirm','start','submit','dispute','choose')
      and (not staff or conflicted) then raise insufficient_privilege; end if;
  select * into prior from public.game_events
    where game_id=p_game and actor=p_actor and request_hash=p_hash;
  if found then
    return jsonb_build_object('version',prior.version,'state',prior.state,'duplicate',true);
  end if;
  if p_version is distinct from g.version or p_hash is null then raise serialization_failure; end if;
  if (select count(*) from public.game_events where actor=p_actor and created_at>now()-interval '1 minute') >= 45
    then raise sqlstate 'P0429'; end if;
  if p_action in ('correct','dispute','forfeit','double-forfeit','ffl','replay','flag')
    and nullif(trim(p_reason),'') is null then raise invalid_parameter_value; end if;
  if length(p_reason)>1500 then raise invalid_parameter_value; end if;
  candidate := g.candidate;
  violation := candidate->'violations'->>0;
  if p_action='propose' then
    if side is null or g.state not in ('assigned','proposed') then raise insufficient_privilege; end if;
    g.tipoff := (p_data->>'tipoff')::timestamptz;
    if g.tipoff is null or g.tipoff<=now() then raise invalid_parameter_value; end if;
    g.proposed_by:=side;
    g.state:='proposed';
  elsif p_action='confirm' then
    if side is null or g.state<>'proposed' or g.proposed_by=side or g.tipoff<=now()
      then raise insufficient_privilege; end if;
    g.state:='scheduled';
  elsif p_action='start' then
    if g.state<>'scheduled' or g.tipoff>now() or g.week>closed+1 then raise exception 'not_due'; end if;
    g.roster:=public.game_roster(home_school.name,away_school.name);
    if exists(select 1 from (values ('home'),('away')) t(team)
      where (select count(*) from jsonb_array_elements(g.roster) m where m->>'side'=t.team
        and m->'suspensions'='[]')<5) then raise exception 'short_roster'; end if;
    g.started_at:=now();
    g.state:='playing';
  elsif p_action in ('submit','correct') then
    if g.roster is null or (p_action='submit' and g.state<>'playing')
      or (p_action='correct' and (g.state not in ('verified','corrected','disputed','pending')
        or violation is not null)) then raise exception 'bad_state'; end if;
    if coalesce(cardinality(p_originals),0) not between 1 and 4
      or cardinality(p_originals) is distinct from jsonb_array_length(p_data->'hashes')
      then raise invalid_parameter_value; end if;
    for segment_hash in select jsonb_array_elements_text(p_data->'hashes') loop
      insert into public.game_segments values(segment_hash,p_game) on conflict do nothing;
      if exists(select 1 from public.game_segments s where s.fingerprint=segment_hash and s.game_id<>p_game)
        then raise unique_violation; end if;
    end loop;
    if p_data=candidate then raise unique_violation; end if;
    g.candidate:=p_data;
    g.choice:=null;
    g.result:=null;
    g.state:=case when jsonb_array_length(p_data->'violations')>0
      or (p_data->>'review')::boolean or not (p_data->>'complete')::boolean
      then 'disputed' else 'pending' end;
    if (p_data->>'complete')::boolean then g.completed_at:=coalesce(g.completed_at,now()); end if;
  elsif p_action='dispute' then
    if g.state not in ('verified','corrected','pending','forfeited','double-forfeited') then raise exception 'bad_state'; end if;
    g.state:='disputed';
    g.result:=null;
  elsif p_action='flag' then
    -- Referee/video evidence for an all-zero line or missing participation.
    if candidate is null or p_data->>'side' is null or (p_data->>'side') not in ('home','away') then raise invalid_parameter_value; end if;
    if not (candidate->'violations' ? (p_data->>'side')) then
      g.candidate:=jsonb_set(candidate,'{violations}',(candidate->'violations') || (p_data->'side'));
    end if;
    g.state:='disputed';
    g.choice:=null;
    g.result:=null;
  elsif p_action='verify' then
    if g.state not in ('pending','disputed') or violation is not null or
      (candidate->>'complete')::boolean is distinct from true or
      (g.state='disputed' and nullif(trim(p_reason),'') is null)
      then raise exception 'cannot_verify'; end if;
    is_mercy:=coalesce((p_data->>'mercy')::boolean,false);
    if (is_mercy and not (candidate->>'mercyEligible')::boolean)
      or (not is_mercy and (candidate->>'quarters')::int<4) then raise invalid_parameter_value; end if;
    g.result:=jsonb_build_object('home',candidate->'home','away',candidate->'away',
      'mercy',is_mercy,'lines',candidate->'lines','kind','played');
    g.state:=case when exists(select 1 from public.game_events where game_id=p_game and action='correct')
      then 'corrected' else 'verified' end;
  elsif p_action in ('forfeit','double-forfeit','ffl','choose','replay') then
    if g.state not in ('assigned','scheduled','proposed','playing','pending','disputed') or g.week>closed+1
      then raise exception 'bad_state'; end if;
    winner:=p_data->>'winner';
    if p_action in ('choose','ffl') then
      if g.state<>'disputed' or jsonb_array_length(candidate->'violations') is distinct from 1
        then raise exception 'review_required'; end if;
      winner:=case violation when 'home' then 'away' else 'home' end;
      is_mercy:=(candidate->>winner)::int-(candidate->>violation)::int>=30;
      if p_action='choose' then
        if side is distinct from winner or not is_mercy or p_data->>'choice' not in ('ffl','replay')
          then raise insufficient_privilege; end if;
        g.choice:=p_data->>'choice';
      elsif (is_mercy and g.choice is distinct from 'ffl') or
         (not is_mercy and p_data->'materialImpact' is distinct from 'true'::jsonb)
        then raise exception 'review_required'; end if;
    elsif p_action='replay' then
      if g.state<>'disputed' or (violation is not null and
        (jsonb_array_length(candidate->'violations')>1 or
         ((candidate->>(case violation when 'home' then 'away' else 'home' end))::int
           -(candidate->>violation)::int>=30 and g.choice is distinct from 'replay')))
        then raise exception 'review_required'; end if;
      g.state:='assigned';
      g.tipoff:=null; g.proposed_by:=null; g.started_at:=null; g.completed_at:=null;
      g.roster:=null; g.candidate:=null; g.choice:=null;
    elsif violation is not null or coalesce((candidate->>'review')::boolean,false) then
      raise exception 'review_required';
    end if;
    if p_action in ('forfeit','double-forfeit','ffl') then
      if p_action='double-forfeit' then winner:=null;
      elsif winner is null or winner not in ('home','away') then raise invalid_parameter_value; end if;
      g.roster:=coalesce(g.roster,public.game_roster(home_school.name,away_school.name));
      g.started_at:=coalesce(g.started_at,now());
      g.completed_at:=coalesce(g.completed_at,now());
      g.state:=case when winner is null then 'double-forfeited' else 'forfeited' end;
      g.result:=jsonb_build_object('home',case when winner='home' then 30 else 0 end,
        'away',case when winner='away' then 30 else 0 end,'kind',p_action,
        'mercy',p_action='ffl','lines','[]'::jsonb);
    end if;
  else raise invalid_parameter_value;
  end if;

  g.version:=g.version+1;
  insert into public.game_events(game_id,version,actor,action,reason,request_hash,originals,snapshot,candidate,result,state)
    values(p_game,g.version,p_actor,p_action,p_reason,p_hash,p_originals,
      jsonb_build_object('roster',g.roster,'started',g.started_at,'tipoff',g.tipoff,
        'choice',g.choice,'decision',case when p_originals is null then p_data end),
      g.candidate,g.result,g.state);
  update public.competition_games set version=g.version, state=g.state, proposed_by=g.proposed_by,
    tipoff=g.tipoff,started_at=g.started_at,completed_at=g.completed_at,roster=g.roster,
    candidate=g.candidate,choice=g.choice,result=g.result where id=p_game;
  body:=jsonb_build_object('version',g.version,'state',g.state,'duplicate',false);
  return body;
end $$;
revoke all on function public.result_command(jsonb,uuid,uuid,text,int,text,text,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.result_command(jsonb,uuid,uuid,text,int,text,text,jsonb,text[]) to service_role;

revoke all on function public.start_competition(uuid,int) from public,anon,authenticated,service_role;
create function public.start_competition(p_access jsonb,p_actor uuid,p_season int) returns void
language plpgsql security invoker set search_path='' as $$
declare
  region_teams uuid[];
  pair int;
  week_no int;
  first_school uuid;
  second_school uuid;
begin
  if not public.discord_leadership((select discord_user_id from public.player_identities where auth_user_id=p_actor),p_access) then raise insufficient_privilege; end if;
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
revoke all on function public.start_competition(jsonb,uuid,int) from public,anon,authenticated;
grant execute on function public.start_competition(jsonb,uuid,int) to service_role;

revoke all on function public.close_competition_week(uuid,int,int) from public,anon,authenticated,service_role;
create function public.close_competition_week(p_access jsonb,p_actor uuid,p_season int,p_week int) returns void
language plpgsql security invoker set search_path='' as $$
declare closed int;
begin
  if not public.discord_leadership((select discord_user_id from public.player_identities where auth_user_id=p_actor),p_access) then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  if closed=p_week then return; end if;
  if closed+1<>p_week or not exists(select 1 from public.competition_games where season=p_season and week=p_week)
    or exists(select 1 from public.competition_games where season=p_season and week<=p_week and result is null)
    or (p_week<=14 and (select count(*) from public.competition_games where season=p_season and week=p_week)<>16)
    then raise exception 'unresolved_week'; end if;
  perform public.publish_standings(p_season,p_week);
  update public.competition_seasons set closed_week=p_week where season=p_season;
end $$;
revoke all on function public.close_competition_week(jsonb,uuid,int,int) from public,anon,authenticated;
grant execute on function public.close_competition_week(jsonb,uuid,int,int) to service_role;
