-- Recruitment only. Existing signings stay active. This path cannot transfer a player.
create table public.signing_offers (
  id uuid primary key default gen_random_uuid(),
  application_id uuid not null references public.player_applications,
  player uuid not null references public.player_identities(auth_user_id),
  school text not null references public.schools(name),
  issuer text not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '48 hours',
  status text not null default 'pending' check(status in ('pending','accepted','declined','expired','revoked','invalidated')),
  decided_at timestamptz
);
create unique index one_offer_per_application on public.signing_offers(application_id) where status='pending';
create index offers_by_player on public.signing_offers(player,status);
create table public.coach_applications (
  id uuid primary key default gen_random_uuid(),
  applicant text not null references public.player_identities(discord_user_id),
  school text not null references public.schools(name),
  head boolean not null,
  status text not null default 'pending' check(status in ('pending','appointed','declined')),
  created_at timestamptz not null default now()
);
create unique index one_coach_request on public.coach_applications(applicant,school) where status='pending';
alter table public.team_signings add column release_granted_at timestamptz;
create table public.school_role_jobs (
  signing uuid primary key references public.team_signings,
  attempts int not null default 0,
  next_attempt timestamptz not null default now(),
  completed_at timestamptz
);
alter table public.signing_offers enable row level security;
alter table public.coach_applications enable row level security;
alter table public.school_role_jobs enable row level security;
revoke all on public.signing_offers,public.coach_applications,public.school_role_jobs from public,anon,authenticated;
grant select,insert,update on public.signing_offers,public.coach_applications,public.school_role_jobs,
 public.team_signings,public.school_staff to service_role;
grant delete on public.school_staff to service_role;

-- Serialize staff appointments for the same school. Never automatically demote
-- an existing head or move an assigned coach to a different school.
create function public.coaching(p_actor text,p_action text,p_school text,p_coach text,p_head boolean)
returns void language plpgsql security invoker set search_path='' as $$
declare
  team public.schools;
begin
  select * into strict team from public.schools where name=p_school and is_active for update;
  if p_action in ('apply','assign_coach') then
    perform 1 from public.player_identities where discord_user_id=p_coach and verified_at is not null
      and discord_role_synced_at is not null for update;
    if not found then raise exception 'unverified'; end if;
  end if;
  if p_action='apply' then
    if p_actor is distinct from p_coach then raise insufficient_privilege; end if;
    perform 1 from public.league_controls where operation='registration' and scope='league' and enabled for share;
    if not found then raise exception 'registration_closed'; end if;
    insert into public.coach_applications(applicant,school,head) values(p_actor,p_school,p_head);
  else
    if not exists(select 1 from public.league_staff where discord_user_id=p_actor) then raise insufficient_privilege; end if;
    if p_action='assign_coach' then
      if exists(select 1 from public.school_staff where discord_user_id=p_coach and school<>p_school and staff_role='coach')
        then raise exception 'already_assigned'; end if;
      if not p_head and (select count(*) from public.school_staff where school=p_school and staff_role='coach'
        and not is_head_coach and discord_user_id<>p_coach)>=2 then raise exception 'assistant_limit'; end if;
      insert into public.school_staff(discord_user_id,school,staff_role,is_head_coach)
        values(p_coach,p_school,'coach',p_head) on conflict(discord_user_id,school)
        do update set is_head_coach=excluded.is_head_coach where school_staff.staff_role='coach';
      if not found then raise insufficient_privilege; end if;
      update public.coach_applications set status='appointed'
        where applicant=p_coach and school=p_school and status='pending';
    elsif p_action='remove_coach' then
      delete from public.school_staff where school=p_school and discord_user_id=p_coach and staff_role='coach';
      if not found then raise no_data_found; end if;
    elsif p_action='decline_coach' then
      update public.coach_applications set status='declined' where applicant=p_coach and school=p_school and status='pending';
      if not found then raise no_data_found; end if;
    else raise invalid_parameter_value; end if;
    if p_action='remove_coach' or (p_action='assign_coach' and not p_head) then
      update public.signing_offers set status='revoked',decided_at=now()
        where school=p_school and issuer=p_coach and status='pending';
    end if;
  end if;
  insert into public.league_audit(actor,action,details) values(p_actor,p_action,
    jsonb_build_object('school',p_school,'coach',p_coach,'head',p_head));
end $$;
revoke all on function public.coaching(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.coaching(text,text,text,text,boolean) to service_role;

create function public.recruit(p_actor text,p_action text,p_id uuid)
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
  elsif not exists(select 1 from public.school_staff where school=team.name and discord_user_id=p_actor
        and staff_role='coach' and is_head_coach) then raise insufficient_privilege; end if;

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
      if not exists(select 1 from public.school_staff where discord_user_id=offer.issuer
        and school=team.name and staff_role='coach' and is_head_coach) then raise insufficient_privilege; end if;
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
revoke all on function public.recruit(text,text,uuid) from public,anon,authenticated;
grant execute on function public.recruit(text,text,uuid) to service_role;

create function public.save_school_roles(p_actor text,p_roles jsonb,p_guild text,p_head text)
returns void language plpgsql security invoker set search_path='' as $$
declare item record;
begin
  if not exists(select 1 from public.league_staff where discord_user_id=p_actor) then raise insufficient_privilege; end if;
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
revoke all on function public.save_school_roles(text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.save_school_roles(text,jsonb,text,text) to service_role;

create function public.revoke_rejected_offer() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  update public.signing_offers set status='revoked',decided_at=now()
    where application_id=new.id and status='pending';
  return new;
end $$;
revoke all on function public.revoke_rejected_offer() from public,anon,authenticated;
create trigger reject_offer after update of status on public.player_applications
  for each row when (new.status='rejected') execute function public.revoke_rejected_offer();

create table public.recruitment_interactions (
  id text primary key check (id ~ '^[0-9]{15,22}$'),
  received_at timestamptz not null default now()
);
alter table public.recruitment_interactions enable row level security;
revoke all on public.recruitment_interactions from public,anon,authenticated;
grant insert on public.recruitment_interactions to service_role;
