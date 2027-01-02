-- Select a real opening Sunday before generating games. All league data,
-- existing calendars and standings are preserved when applying this migration.
create function public.start_competition_on(p_access jsonb,p_actor uuid,p_season int,p_first_sunday date)
returns void language plpgsql security invoker set search_path='' as $$
declare discord text; first_deadline timestamptz; existing public.competition_seasons;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if p_season is null or p_season<1 or p_first_sunday is null or not isfinite(p_first_sunday)
    or extract(dow from p_first_sunday)<>0 then raise invalid_parameter_value; end if;
  first_deadline:=public.chicago_deadline(p_first_sunday);
  -- Concurrent initialize requests must never silently overwrite the calendar.
  perform pg_advisory_xact_lock(214377,p_season);
  select * into existing from public.competition_seasons where season=p_season for update;
  if found and existing.archived then raise exception 'calendar_conflict'; end if;
  if exists(select 1 from public.competition_games where season=p_season) then
    if (select deadline from public.competition_deadlines where season=p_season and week=1)
      is distinct from first_deadline then raise exception 'calendar_conflict'; end if;
    return;
  end if;
  if first_deadline<=now() then raise exception 'calendar_past'; end if;
  perform public.start_competition(p_access,p_actor,p_season);
  -- The original initializer seeds default deadlines inside this transaction.
  -- Replace them before commit with the explicitly confirmed local dates.
  update public.competition_deadlines set deadline=public.chicago_deadline(p_first_sunday+7*(week-1)),
    extended_until=null where season=p_season;
  if (select count(*) from public.competition_deadlines where season=p_season)<>19
     or (select count(*) from public.competition_games where season=p_season)<>224
    then raise exception 'calendar_conflict'; end if;
  insert into public.league_audit(actor,action,details) values(discord,'initialize_calendar',
    jsonb_build_object('season',p_season,'firstSunday',p_first_sunday,'firstDeadline',first_deadline));
end $$;
revoke all on function public.start_competition_on(jsonb,uuid,int,date) from public,anon,authenticated;
grant execute on function public.start_competition_on(jsonb,uuid,int,date) to service_role;

-- A later round cannot have a missed appointment/deadline before the previous
-- round was officially closed. Published release timestamps are immutable
-- when rankings are corrected. Week one remains governed by its explicitly
-- confirmed date (and legacy schedules already in progress are supported).
create function public.week_time_actionable(p_season int,p_week int,p_time timestamptz)
returns boolean language sql stable security invoker set search_path='' as $$
  select coalesce(p_time is not null and (
    p_week=1 or (p_week between 2 and 19 and exists (
      select 1 from public.ranking_releases r
      join public.competition_seasons s on s.season=r.season
      where r.season=p_season and r.week=p_week-1 and s.closed_week>=r.week
        and r.published_at<p_time
    ))
  ),false)
$$;
revoke all on function public.week_time_actionable(int,int,timestamptz) from public,anon,authenticated;
grant execute on function public.week_time_actionable(int,int,timestamptz) to service_role;

-- Preserve existing approval, Elo, transfer and forfeit policy. In particular,
-- ordinary independently documented forfeits remain distinct from no-shows.
create or replace function public.result_command(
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
  leadership boolean;
  routine boolean;
  participants jsonb;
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
  leadership := public.discord_leadership(discord,p_access);
  routine := public.staff_capability(discord,p_access,'routine_results');
  staff := public.staff_capability(discord,p_access,'review_stats');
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
      'canRule',routine and not conflicted,'canResolve',leadership and not conflicted,'canReview',staff and not conflicted,'side',side);
  end if;

  if p_action in ('propose','confirm','submit','choose') and side is null then raise insufficient_privilege; end if;
  if p_action='start' and side is null and (not routine or conflicted) then raise insufficient_privilege; end if;
  if p_action='dispute' and not (leadership and not conflicted) and side is null then raise insufficient_privilege; end if;
  if p_action in ('verify','reject') and (not routine or conflicted or (g.state='disputed' and not leadership)) then raise insufficient_privilege; end if;
  if p_action in ('correct','flag','forfeit','double-forfeit','ffl','replay','reschedule') and (not leadership or conflicted) then raise insufficient_privilege; end if;
  select * into prior from public.game_events
    where game_id=p_game and actor=p_actor and request_hash=p_hash;
  if found then
    return jsonb_build_object('version',prior.version,'state',prior.state,'duplicate',true);
  end if;
  if p_version is distinct from g.version or p_hash is null then raise serialization_failure; end if;
  if (select count(*) from public.game_events where actor=p_actor and created_at>now()-interval '1 minute') >= 45
    then raise sqlstate 'P0429'; end if;
  if p_action in ('reject','correct','dispute','forfeit','double-forfeit','ffl','replay','flag','reschedule')
    and nullif(trim(p_reason),'') is null then raise invalid_parameter_value; end if;
  if length(p_reason)>1500 then raise invalid_parameter_value; end if;
  if p_action in ('start','verify','forfeit','double-forfeit','ffl') and g.stage<>'regular' and not public.playoff_division_consistent(g.season,g.week,(select competition_division from public.season_teams where season=g.season and school=g.home)) then raise exception 'bracket_review'; end if;
  candidate := g.candidate;
  violation := candidate->'violations'->>0;
  if p_action='propose' then
    if side is null or g.state not in ('assigned','proposed') then raise insufficient_privilege; end if;
    g.tipoff := (p_data->>'tipoff')::timestamptz;
    if g.tipoff is null or g.tipoff<=now() or public.game_deadline(g.season,g.week) is null or g.tipoff>public.game_deadline(g.season,g.week) then raise invalid_parameter_value; end if;
    g.proposed_by:=side;
    g.state:='proposed';
  elsif p_action='confirm' then
    if side is null or g.state<>'proposed' or g.proposed_by=side or g.tipoff<=now()
      then raise insufficient_privilege; end if;
    g.state:='scheduled';
  elsif p_action='reschedule' then
    -- Only leadership may return an unstarted appointment to scheduling. Both
    -- coaches must agree on the new proposal; keep the complete event history.
    if g.state not in ('scheduled','proposed') or g.started_at is not null or g.roster is not null
       or g.candidate is not null or g.result is not null or g.week<=closed then raise exception 'bad_state'; end if;
    g.state:='assigned';
    g.tipoff:=null; g.proposed_by:=null;
  elsif p_action='start' then
    if g.state<>'scheduled' or g.tipoff is null or g.tipoff>now() or g.week>closed+1 or public.game_deadline(g.season,g.week) is null or now()>public.game_deadline(g.season,g.week) then raise exception 'not_due'; end if;
    g.roster:=public.game_roster(home_school.name,away_school.name);
    if exists(select 1 from (values ('home'),('away')) t(team)
      where (select count(*) from jsonb_array_elements(g.roster) m where m->>'side'=t.team
        and m->'suspensions'='[]' and coalesce((m->>'restricted')::boolean,false)=false)<5) then raise exception 'short_roster'; end if;
    g.started_at:=now();
    g.state:='playing';
  elsif p_action in ('submit','correct') then
    if g.roster is null or (p_action='submit' and (side is null or g.state not in ('playing','rejected')))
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
    -- A retry with the original version was handled above. A new submission
    -- cannot recycle a rejected batch, even with reordered JSON properties.
    if p_data=candidate or (p_action='submit' and exists (
      select 1 from public.game_events e where e.game_id=p_game and e.action='reject'
        and e.candidate->'hashes'=p_data->'hashes'
    )) then raise unique_violation; end if;
    if g.state='rejected' and (candidate->>'review')::boolean then
      p_data:=jsonb_set(p_data,'{review}','true');
    end if;
    g.rejection_note:=null;
    g.candidate:=p_data;
    g.choice:=null;
    g.result:=null;
    g.state:=case when jsonb_array_length(p_data->'violations')>0
      or (p_data->>'review')::boolean or not (p_data->>'complete')::boolean
      then 'disputed' else 'pending' end;
    if (p_data->>'complete')::boolean then g.completed_at:=coalesce(g.completed_at,now()); end if;
  elsif p_action='reject' then
    if g.state not in ('pending','disputed') or candidate is null or violation is not null
      then raise exception 'review_required'; end if;
    g.state:='rejected';
    g.rejection_note:=trim(p_reason);
    g.completed_at:=null;
    g.choice:=null;
  elsif p_action='dispute' then
    if side is not null and not (leadership and not conflicted) and (g.completed_at is null or g.completed_at<now()-interval '24 hours') then raise exception 'protest_deadline'; end if;
    if g.state not in ('verified','corrected','pending','forfeited','double-forfeited') then raise exception 'bad_state'; end if;
    g.state:='disputed';
    g.result:=null;
  elsif p_action='flag' then
    -- Referee/video evidence for an all-zero line or missing participation.
    if g.state='rejected' or candidate is null or p_data->>'side' is null or (p_data->>'side') not in ('home','away') then raise invalid_parameter_value; end if;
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
    participants:=coalesce(p_data->'participants','[]'::jsonb);
    if jsonb_typeof(participants)<>'array' or (jsonb_array_length(participants)>0 and nullif(trim(p_reason),'') is null) or exists(
      select 1 from jsonb_array_elements_text(participants) p where not exists(
        select 1 from jsonb_array_elements(candidate->'lines') l where l->>'player'=p
          and not public.line_appearance(l,'{}'::jsonb))
      or exists(select 1 from jsonb_array_elements(g.roster) m where m->>'player'=p and (m->'suspensions'<>'[]' or coalesce((m->>'restricted')::boolean,false)))
    ) then raise invalid_parameter_value; end if;
    g.result:=jsonb_build_object('home',candidate->'home','away',candidate->'away',
      'mercy',is_mercy,'lines',candidate->'lines','kind','played') || case when jsonb_array_length(participants)>0 then jsonb_build_object('participants',participants) else '{}'::jsonb end;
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
         (not is_mercy and (p_data->'materialImpact' is distinct from 'true'::jsonb or length(trim(coalesce(p_data->>'statisticsEvidence',''))) not between 1 and 1500 or length(trim(coalesce(p_data->>'footageEvidence',''))) not between 1 and 1500))
        then raise exception 'review_required'; end if;
    elsif p_action='replay' then
      if g.state<>'disputed' or (violation is not null and
        (jsonb_array_length(candidate->'violations')=1 and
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
      if p_data->'noShow'='true'::jsonb then
        if length(trim(coalesce(p_data->>'evidence',''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
        -- A unilateral proposal is not an appointment. For disputed games, require
        -- a confirmation after the most recent proposal/replay, rather than treating
        -- the timestamp retained by a disputed forfeit as evidence of agreement.
        if not (
          (coalesce(now()>=public.game_deadline(g.season,g.week),false)
            and public.week_time_actionable(g.season,g.week,public.game_deadline(g.season,g.week)))
          or (coalesce(now()>=g.tipoff,false) and public.week_time_actionable(g.season,g.week,g.tipoff) and (
            g.state in ('scheduled','playing','pending') or
            (g.state='disputed' and exists(
              select 1 from public.game_events e where e.game_id=p_game and e.action='confirm'
                and e.version>coalesce((select max(r.version) from public.game_events r
                  where r.game_id=p_game and r.action in ('propose','replay','reschedule')),0)
            ))
          ))
        ) then raise exception 'no_show_not_due'; end if;
      end if;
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
  update public.competition_games set version=g.version, state=g.state, rejection_note=g.rejection_note, proposed_by=g.proposed_by,
    tipoff=g.tipoff,started_at=g.started_at,completed_at=g.completed_at,roster=g.roster,
    candidate=g.candidate,choice=g.choice,result=g.result where id=p_game;
  body:=jsonb_build_object('version',g.version,'state',g.state,'duplicate',false);
  return body;
end $$;
revoke all on function public.result_command(jsonb,uuid,uuid,text,int,text,text,jsonb,text[]) from public,anon,authenticated;
grant execute on function public.result_command(jsonb,uuid,uuid,text,int,text,text,jsonb,text[]) to service_role;

alter table public.game_notifications drop constraint game_notifications_kind_check;
alter table public.game_notifications add constraint game_notifications_kind_check
  check(kind in ('proposal','confirmed','reminder24','reminder1','overdue','result','multiReport','reportReview','reportRejected','tipoffReset'));
create or replace function public.queue_multi_sheet_review() returns trigger
language plpgsql security invoker set search_path='' as $$
declare action text; kind text;
begin
  if new.version=old.version then return new; end if;
  select e.action into action from public.game_events e where e.game_id=new.id and e.version=new.version;
  if new.state in ('pending','disputed') and action in ('submit','correct','dispute','flag') then
    kind:='reportReview';
    if action in ('submit','correct') and jsonb_typeof(new.candidate->'segmentReports')='array' then
      if jsonb_array_length(new.candidate->'segmentReports')>1 then kind:='multiReport'; end if;
    end if;
    insert into public.game_notifications(game,version,kind,recipient,due_at)
      values(new.id,new.version,kind,'staffAlerts',now()) on conflict do nothing;
  elsif new.state='rejected' and action='reject' then
    insert into public.game_notifications(game,version,kind,recipient,due_at)
      values(new.id,new.version,'reportRejected','home',now()),(new.id,new.version,'reportRejected','away',now())
      on conflict do nothing;
  elsif new.state='assigned' and action='reschedule' then
    insert into public.game_notifications(game,version,kind,recipient,due_at)
      values(new.id,new.version,'tipoffReset','home',now()),(new.id,new.version,'tipoffReset','away',now())
      on conflict do nothing;
  end if;
  return new;
end $$;

