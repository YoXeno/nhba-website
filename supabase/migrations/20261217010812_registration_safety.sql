-- No existing application values are deleted. Legacy full_name is excluded
-- from reads in the app. Retention and removal require a separate review.
alter table public.player_applications alter column full_name drop not null;
revoke insert(full_name) on public.player_applications from service_role;
grant select,update on public.player_applications to service_role;
grant select on public.school_staff, public.team_signings to service_role;

create function public.lock_linked_identity() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if old.auth_user_id is distinct from new.auth_user_id
    or old.discord_user_id is distinct from new.discord_user_id
    or (old.roblox_user_id is not null and old.roblox_user_id is distinct from new.roblox_user_id)
    then raise exception 'identity_locked'; end if;
  return new;
end $$;
revoke all on function public.lock_linked_identity() from public,anon,authenticated;
create trigger lock_linked_identity before update on public.player_identities
  for each row execute function public.lock_linked_identity();

create table public.league_controls (
  operation text check(operation in ('registration','recruitment','release')),
  scope text check (scope in ('league','I','II') or scope like 'school:%'),
  enabled boolean not null,
  primary key(operation,scope)
);
create table public.league_audit (
  id uuid primary key default gen_random_uuid(),
  actor text not null,
  action text not null,
  details jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.league_controls enable row level security;
alter table public.league_audit enable row level security;
revoke all on public.league_controls, public.league_audit from public,anon,authenticated,service_role;
grant select,insert,update on public.league_controls to service_role;
grant select,insert on public.league_audit to service_role;
insert into public.league_controls values ('registration','league',false),('recruitment','league',false),('release','league',false);

create function public.set_league_control(p_actor text,p_operation text,p_scope text,p_enabled boolean)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if not exists(select 1 from public.league_staff where discord_user_id=p_actor)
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
revoke all on function public.set_league_control(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.set_league_control(text,text,text,boolean) to service_role;

create function public.check_application() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.league_controls where operation='registration' and scope='league' and enabled for share;
  if not found then raise exception 'registration_closed'; end if;
  perform 1 from public.schools where name=new.school and is_active for share;
  if not found then raise exception 'inactive_school'; end if;
  perform 1 from public.player_identities where auth_user_id=new.auth_user_id
    and discord_user_id=new.discord_user_id and roblox_user_id=new.roblox_user_id
    and roblox_username=new.roblox_username and verified_at is not null
    and discord_role_synced_at is not null for update;
  if not found or new.status<>'pending' or new.full_name is not null then raise insufficient_privilege; end if;
  if (select count(*) from public.player_applications where auth_user_id=new.auth_user_id
      and created_at>now()-interval '1 minute')>=6 then raise sqlstate 'P0429'; end if;
  return new;
end $$;
revoke all on function public.check_application() from public,anon,authenticated;
create trigger check_application before insert on public.player_applications
  for each row execute function public.check_application();

-- An older web or Discord deployment must never sign without consent.
revoke execute on function public.sign_verified_player(text,text,text) from public,anon,authenticated,service_role;
