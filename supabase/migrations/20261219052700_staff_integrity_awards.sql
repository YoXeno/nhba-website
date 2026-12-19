-- Private, role-scoped evidence and review work. Public competition feeds never select these tables.
create table public.league_cases (
  id uuid primary key default gen_random_uuid(), kind text not null check(kind in ('incident','correction','moderation','integrity','support')),
  game uuid references public.competition_games, player uuid references public.player_identities(player_slug),
  reporter uuid not null references public.player_identities(auth_user_id), evidence text not null check(length(trim(evidence)) between 1 and 1500),
  created_at timestamptz not null default now(), status text not null default 'open' check(status in ('open','closed')),
  reviewer uuid references public.player_identities(auth_user_id), decision text, decided_at timestamptz,
  check((status='closed')=(reviewer is not null and decision is not null and decided_at is not null))
);
create table public.eligibility_restrictions (
  id uuid primary key default gen_random_uuid(), player uuid not null references public.player_identities(player_slug),
  case_id uuid not null references public.league_cases, issued_by uuid not null references public.player_identities(auth_user_id),
  issued_at timestamptz not null default now(), expires_at timestamptz not null,
  evidence text not null check(length(trim(evidence)) between 1 and 1500), lifted_at timestamptz,
  check(expires_at>issued_at)
);
create index eligibility_by_player on public.eligibility_restrictions(player,expires_at) where lifted_at is null;
alter table public.league_cases enable row level security;
alter table public.eligibility_restrictions enable row level security;
revoke all on public.league_cases,public.eligibility_restrictions from public,anon,authenticated;
grant select,insert,update on public.league_cases,public.eligibility_restrictions to service_role;

create function public.case_capability(p_kind text) returns text language sql immutable security invoker set search_path='' as $$
 select case p_kind when 'incident' then 'incident' when 'correction' then 'review_stats' when 'moderation' then 'moderation_report'
   when 'integrity' then 'moderation' when 'support' then 'support' end
$$;
create function public.staff_case_command(p_access jsonb,p_actor uuid,p_action text,p_kind text default null,p_id uuid default null,
  p_game uuid default null,p_player uuid default null,p_evidence text default null,p_until timestamptz default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare discord text; leadership boolean; c public.league_cases; reference uuid;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if discord is null then raise insufficient_privilege; end if;
  leadership:=public.discord_leadership(discord,p_access);
  if p_action='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',id,'kind',kind,'game',game,'player',player,'evidence',evidence,
      'status',status,'createdAt',created_at,'decision',decision,'restrictionActive',exists(select 1 from public.eligibility_restrictions r where r.case_id=league_cases.id and r.lifted_at is null and r.expires_at>now())) order by created_at desc) from public.league_cases
      where leadership or (public.staff_capability(discord,p_access,public.case_capability(kind)) and
        (reporter=p_actor or public.staff_capability(discord,p_access,'administration') or
        (kind in ('moderation','integrity') and public.staff_capability(discord,p_access,'moderation')) or
        (kind='support' and public.staff_capability(discord,p_access,'support'))))), '[]'::jsonb);
  end if;
  if length(trim(coalesce(p_evidence,''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
  if p_action='create' then
    if not public.staff_capability(discord,p_access,public.case_capability(p_kind)) then raise insufficient_privilege; end if;
    if (p_kind in ('incident','correction') and p_game is null) or (p_kind in ('moderation','integrity') and p_player is null) then raise invalid_parameter_value; end if;
    if p_kind in ('incident','correction') and not exists(select 1 from public.competition_games where id=p_game) then raise no_data_found; end if;
    insert into public.league_cases(kind,game,player,reporter,evidence) values(p_kind,p_game,p_player,p_actor,trim(p_evidence)) returning id into reference;
  elsif p_action in ('resolve','restrict','lift') then
    select * into strict c from public.league_cases where id=p_id for update;
    if p_action='resolve' then
      if not leadership and not (c.kind='support' and public.staff_capability(discord,p_access,'support')) then raise insufficient_privilege; end if;
    else
      if not leadership or c.kind not in ('moderation','integrity') or c.player is null then raise insufficient_privilege; end if;
      if p_action='restrict' then
        if c.status<>'open' or p_until is null or p_until<=now() then raise invalid_parameter_value; end if;
        insert into public.eligibility_restrictions(player,case_id,issued_by,expires_at,evidence)
          values(c.player,c.id,p_actor,p_until,trim(p_evidence)) returning id into reference;
      else
        update public.eligibility_restrictions set lifted_at=now() where case_id=c.id and lifted_at is null and expires_at>now();
        if not found then raise no_data_found; end if;
      end if;
    end if;
    if p_action<>'lift' then
      update public.league_cases set status='closed',reviewer=p_actor,decision=trim(p_evidence),decided_at=now() where id=c.id and status='open';
      if not found then raise exception 'case_closed'; end if;
    end if;
    reference:=coalesce(reference,c.id);
  else raise invalid_parameter_value; end if;
  insert into public.league_audit(actor,action,details) values(discord,'case_'||p_action,jsonb_build_object('case',coalesce(p_id,reference),'reference',reference,'reason',p_evidence,'until',p_until));
  return jsonb_build_object('id',reference);
end $$;

create function public.player_restricted(p_player uuid,p_at timestamptz default now()) returns boolean
language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.eligibility_restrictions where player=p_player and issued_at<=p_at and expires_at>p_at and (lifted_at is null or lifted_at>p_at))
$$;
create function public.issue_case_suspension(p_access jsonb,p_actor uuid,p_case uuid,p_games int,p_reason text) returns void
language plpgsql security invoker set search_path='' as $$
declare discord text; c public.league_cases;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  select * into strict c from public.league_cases where id=p_case and status='open' for update;
  if c.kind not in ('moderation','integrity') or c.player is null or p_games<1 or length(trim(coalesce(p_reason,''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
  insert into public.player_suspensions(player,games,issued_by,evidence) values(c.player,p_games,p_actor,p_reason);
  update public.league_cases set status='closed',reviewer=p_actor,decision=p_reason,decided_at=now() where id=c.id;
  insert into public.league_audit(actor,action,details) values(discord,'issue_suspension',jsonb_build_object('case',p_case,'player',c.player,'games',p_games,'reason',p_reason));
end $$;
-- Account-link uniqueness conflicts are a private review signal, never a sanction.
create unique index one_open_link_alert on public.league_cases(player,evidence) where kind='integrity' and status='open' and evidence in ('Verified Roblox link mismatch','Verified Roblox account already linked');
create function public.record_link_alert(p_actor uuid,p_kind text) returns void language plpgsql security invoker set search_path='' as $$
declare i public.player_identities; message text; reference uuid;
begin
  select * into strict i from public.player_identities where auth_user_id=p_actor;
  message:=case p_kind when 'mismatch' then 'Verified Roblox link mismatch' when 'duplicate' then 'Verified Roblox account already linked' end;
  if message is null then raise invalid_parameter_value; end if;
  insert into public.league_cases(kind,player,reporter,evidence) values('integrity',i.player_slug,p_actor,message) on conflict do nothing returning id into reference;
  if reference is not null then insert into public.league_audit(actor,action,details) values(i.discord_user_id,'link_alert',jsonb_build_object('case',reference,'signal',p_kind)); end if;
end $$;
revoke all on function public.issue_case_suspension(jsonb,uuid,uuid,int,text),public.record_link_alert(uuid,text) from public,anon,authenticated;
grant execute on function public.issue_case_suspension(jsonb,uuid,uuid,int,text),public.record_link_alert(uuid,text) to service_role;
create or replace function public.game_roster(p_home text,p_away text) returns jsonb
language sql stable security invoker set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('player',i.player_slug,'roblox',i.roblox_user_id,'username',i.roblox_username,
    'side',case when t.school=p_home then 'home' else 'away' end,
    'suspensions',array(select b.id from public.suspension_balance b where b.player=i.player_slug and b.issued_at<=now() and b.remaining>0 order by b.id),
    'restricted',public.player_restricted(i.player_slug)) order by i.player_slug),'[]'::jsonb)
  from public.team_signings t join public.player_identities i on i.auth_user_id=t.player_auth_user_id
  where t.school in (p_home,p_away) and t.status='active' and t.signed_at<=now()
    and i.verified_at<=now() and i.roblox_user_id is not null and i.roblox_username is not null
$$;

create table public.stat_thresholds (
  id boolean primary key default true check(id), fg_attempts int check(fg_attempts>0), three_attempts int check(three_attempts>0), ft_attempts int check(ft_attempts>0)
);
insert into public.stat_thresholds(id) values(true);
alter table public.stat_thresholds enable row level security;
revoke all on public.stat_thresholds from public,anon,authenticated;
grant select,update on public.stat_thresholds to service_role;
create function public.set_stat_thresholds(p_access jsonb,p_actor uuid,p_fg int,p_three int,p_ft int,p_reason text) returns void
language plpgsql security invoker set search_path='' as $$
declare discord text;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if length(trim(coalesce(p_reason,''))) not between 1 and 1500 or least(p_fg,p_three,p_ft)<1 then raise invalid_parameter_value; end if;
  update public.stat_thresholds set fg_attempts=p_fg,three_attempts=p_three,ft_attempts=p_ft where id;
  insert into public.league_audit(actor,action,details) values(discord,'stat_thresholds',jsonb_build_object('fg',p_fg,'three',p_three,'ft',p_ft,'reason',p_reason));
end $$;
-- An approved line is an appearance when any statistic shows participation or independent evidence confirms it.
create function public.line_appearance(p_line jsonb,p_result jsonb) returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce((p_result->'participants') ? (p_line->>'player'),false) or exists(select 1 from jsonb_each(p_line) e
   where e.key in ('ThreesAttempted','ThreesMade','TwosAttempted','TwosMade','FreeThrowsAttempted','FreeThrowsMade','OffensiveRebounds','DefensiveRebounds','Assists','Blocks','Steals','Turnovers','Fouls','PlusMinus') and e.value<>'0'::jsonb)
$$;
create function public.regular_appearances(p_season int,p_player uuid,p_week int default null) returns int
language sql stable security invoker set search_path='' as $$
 select count(*)::int from public.competition_games g where g.season=p_season and g.stage='regular' and g.result->>'kind'='played'
    and (p_week is null or g.week=p_week) and exists(select 1 from jsonb_array_elements(g.result->'lines') l where l->>'player'=p_player::text and public.line_appearance(l,g.result))
$$;
create table public.league_awards (
  season int references public.competition_seasons, week int not null check(week between 0 and 14),
  category text not null check(category in ('Player of the Week','MVP','DPOY','FOY','6MOY','MIP','All-NHBA First Team','All-NHBA Second Team','All-NHBA Third Team')),
  slot int not null check(slot between 1 and 5), player uuid not null references public.player_identities(player_slug),
  selected_by uuid not null references public.player_identities(auth_user_id), selected_at timestamptz not null default now(),
  primary key(season,week,category,slot), unique(season,week,category,player),
  check((category='Player of the Week')=(week>0)), check(category like 'All-NHBA%' or slot=1)
);
create unique index one_all_nhba_team_per_player on public.league_awards(season,player) where category like 'All-NHBA%';
alter table public.league_awards enable row level security;
revoke all on public.league_awards from public,anon,authenticated;
grant select,insert,update on public.league_awards to service_role;
create function public.select_league_award(p_access jsonb,p_actor uuid,p_season int,p_week int,p_category text,p_slot int,p_player uuid,p_reason text)
returns void language plpgsql security invoker set search_path='' as $$
declare discord text; closed int; required int;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.staff_capability(discord,p_access,'awards') then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season for update;
  required:=case when p_week=0 then 14 else p_week end;
  if closed<required or exists(select 1 from public.competition_games where season=p_season and week<=required and result is null)
    or public.regular_appearances(p_season,p_player,nullif(p_week,0))<(case when p_week=0 then 7 else 1 end)
    or length(trim(coalesce(p_reason,''))) not between 1 and 1500 then raise exception 'award_ineligible'; end if;
  insert into public.league_awards(season,week,category,slot,player,selected_by) values(p_season,p_week,p_category,p_slot,p_player,p_actor)
    on conflict(season,week,category,slot) do update set player=excluded.player,selected_by=excluded.selected_by,selected_at=now();
  insert into public.league_audit(actor,action,details) values(discord,'select_award',jsonb_build_object('season',p_season,'week',p_week,'category',p_category,'slot',p_slot,'player',p_player,'reason',p_reason));
end $$;
create function public.published_awards(p_season int) returns jsonb language sql stable security invoker set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('week',a.week,'category',a.category,'slot',a.slot,'player',a.player,'name',i.roblox_username) order by a.week,a.category,a.slot),'[]'::jsonb)
 from public.league_awards a join public.player_identities i on i.player_slug=a.player
 where a.season=p_season and public.regular_appearances(a.season,a.player,nullif(a.week,0))>=case when a.week=0 then 7 else 1 end
   and not exists(select 1 from public.competition_games g where g.season=a.season and g.week<=case when a.week=0 then 14 else a.week end and g.result is null)
$$;
create function public.published_records(p_season int,p_category text,p_stage text default null) returns jsonb
language sql stable security invoker set search_path='' as $$
 with lines as (
   select g.id game,(l->>'player')::uuid player,l->>'username' name,g.season,g.week,
     case p_category when 'Rebounds' then (l->>'OffensiveRebounds')::int+(l->>'DefensiveRebounds')::int
       when 'Assists' then (l->>'Assists')::int when 'Steals' then (l->>'Steals')::int when 'Blocks' then (l->>'Blocks')::int
       when 'Three-Pointers Made' then (l->>'ThreesMade')::int else (l->>'ThreesMade')::int*3+(l->>'TwosMade')::int*2+(l->>'FreeThrowsMade')::int end value
   from public.competition_games g cross join lateral jsonb_array_elements(g.result->'lines') l
   where g.result->>'kind'='played' and (p_category='Career Scoring' or g.season=p_season)
     and (p_category='Career Scoring' or p_stage is null or g.stage=p_stage) and public.line_appearance(l,g.result)
 ), ranked as (
   select player,case when p_category='Single-Game Scoring' then game end game,(array_agg(name order by season desc,week desc))[1] name,sum(value) value
   from lines group by player,case when p_category='Single-Game Scoring' then game end
 ), leaders as (select *,rank() over(order by value desc) position from ranked order by value desc,name,player,game limit 10)
 select coalesce(jsonb_agg(jsonb_build_object('player',player,'game',game,'name',name,'value',value,'position',position) order by position,name),'[]'::jsonb) from leaders
$$;
revoke all on function public.published_records(int,text,text) from public,anon,authenticated;
grant execute on function public.published_records(int,text,text) to service_role;
revoke all on function public.case_capability(text), public.staff_case_command(jsonb,uuid,text,text,uuid,uuid,uuid,text,timestamptz),
  public.player_restricted(uuid,timestamptz),public.set_stat_thresholds(jsonb,uuid,int,int,int,text),public.line_appearance(jsonb,jsonb),public.regular_appearances(int,uuid,int),
  public.select_league_award(jsonb,uuid,int,int,text,int,uuid,text),public.published_awards(int) from public,anon,authenticated;
grant execute on function public.case_capability(text), public.staff_case_command(jsonb,uuid,text,text,uuid,uuid,uuid,text,timestamptz),
  public.player_restricted(uuid,timestamptz),public.set_stat_thresholds(jsonb,uuid,int,int,int,text),public.line_appearance(jsonb,jsonb),public.regular_appearances(int,uuid,int),
  public.select_league_award(jsonb,uuid,int,int,text,int,uuid,text),public.published_awards(int) to service_role;
