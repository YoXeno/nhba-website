-- Review only. The service role is the trusted transport. Derive p_actor from
-- auth.getUser() on the server, never a field in an upload.
alter table public.player_identities add column player_slug uuid not null default gen_random_uuid() unique;

create table public.competition_seasons (
  season int primary key check (season > 0),
  closed_week int not null default 0 check (closed_week >= 0),
  archived boolean not null default false
);
create unique index one_open_competition on public.competition_seasons (archived) where not archived;

create table public.competition_games (
  id uuid primary key default gen_random_uuid(),
  season int not null references public.competition_seasons,
  week int not null check (week > 0),
  stage text not null default 'regular' check (stage in ('regular','regional','national')),
  home uuid not null references public.schools,
  away uuid not null references public.schools,
  check (home <> away),
  unique (season,week,home), unique (season,week,away),
  version int not null default 0,
  proposed_by text check (proposed_by in ('home','away')),
  tipoff timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  roster jsonb,
  state text not null default 'assigned' check (state in (
    'assigned','proposed','scheduled','playing','pending','disputed',
    'verified','corrected','forfeited','double-forfeited')),
  candidate jsonb,
  choice text check (choice in ('replay','ffl')),
  result jsonb,
  check ((result is not null) = (state in ('verified','corrected','forfeited','double-forfeited'))),
  check (result is null or completed_at is not null)
);

create table public.game_events (
  game_id uuid not null references public.competition_games,
  version int not null,
  actor uuid not null,
  created_at timestamptz not null default now(),
  action text not null,
  reason text,
  request_hash text not null,
  originals text[],
  snapshot jsonb,
  candidate jsonb,
  result jsonb,
  state text not null,
  primary key (game_id,version),
  unique (game_id,actor,request_hash)
);
create index game_event_rate on public.game_events(actor,created_at);
create table public.game_segments (
  fingerprint text primary key,
  game_id uuid not null references public.competition_games
);

create table public.player_suspensions (
  id uuid primary key default gen_random_uuid(),
  player uuid not null references public.player_identities(player_slug),
  games int not null check (games > 0),
  issued_at timestamptz not null default now(),
  issued_by uuid not null,
  evidence text not null check (length(trim(evidence)) between 1 and 1500)
);

-- Each official game contributes at most one credit per suspension. A dispute
-- immediately removes its credit. No season filter, so unused games carry over.
create view public.suspension_balance with (security_invoker=true) as
select s.id,s.player,greatest(s.games - (
  select count(*) from public.competition_games g
   where g.result is not null and g.started_at >= s.issued_at
     and g.roster @> jsonb_build_array(jsonb_build_object('suspensions',jsonb_build_array(s.id)))
),0) as remaining
from public.player_suspensions s;

alter table public.competition_seasons enable row level security;
alter table public.competition_games enable row level security;
alter table public.game_events enable row level security;
alter table public.game_segments enable row level security;
alter table public.player_suspensions enable row level security;
revoke all on public.competition_seasons, public.competition_games, public.game_events,
  public.game_segments, public.player_suspensions, public.suspension_balance from public, anon, authenticated, service_role;
grant select,insert,update on public.competition_seasons,public.competition_games to service_role;
grant select,insert on public.game_events,public.game_segments,public.player_suspensions to service_role;
grant select on public.suspension_balance,public.team_signings,public.school_staff to service_role;

create function public.game_roster(p_home text, p_away text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'player',i.player_slug,'roblox',i.roblox_user_id,'username',i.roblox_username,
    'side',case when t.school=p_home then 'home' else 'away' end,
    'suspensions',array(select b.id from public.suspension_balance b
                         where b.player=i.player_slug and b.remaining>0 order by b.id)
  ) order by i.player_slug),'[]'::jsonb)
  from public.team_signings t join public.player_identities i on i.auth_user_id=t.player_auth_user_id
  where t.school in (p_home,p_away) and t.status='active' and t.signed_at<=now()
    and i.verified_at<=now() and i.roblox_user_id is not null and i.roblox_username is not null
$$;
revoke all on function public.game_roster(text,text) from public,anon,authenticated;
grant execute on function public.game_roster(text,text) to service_role;

create function public.result_command(
  p_actor uuid, p_game uuid, p_action text, p_version int default null,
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
  select exists(select 1 from public.league_staff where discord_user_id=discord) into staff;
  select case when count(*)=1 then min(school) end into coach from public.school_staff
    where discord_user_id=discord and staff_role='coach';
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
  conflicted := exists(select 1 from public.school_staff where discord_user_id=discord
    and school in (home_school.name,away_school.name))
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
revoke all on function public.result_command(uuid,uuid,text,int,text,text,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.result_command(uuid,uuid,text,int,text,text,jsonb,text[]) to service_role;
