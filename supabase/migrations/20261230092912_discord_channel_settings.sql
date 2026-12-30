-- Private delivery destinations; empty by default. No notification is sent by this migration.
create table public.discord_channel_settings (
  id boolean primary key default true check(id),
  channels jsonb not null default '{}'::jsonb check(jsonb_typeof(channels)='object'),
  revision integer not null default 0 check(revision>=0),
  updated_at timestamptz not null default now()
);
insert into public.discord_channel_settings(id) values(true);
alter table public.discord_channel_settings enable row level security;
revoke all on public.discord_channel_settings from public,anon,authenticated;
grant select,update on public.discord_channel_settings to service_role;

create function public.set_discord_channels(p_access jsonb,p_actor uuid,p_revision integer,p_channels jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare discord text; previous jsonb; current_revision integer;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if p_revision is null or p_channels is null or jsonb_typeof(p_channels)<>'object' then raise invalid_parameter_value; end if;
  if exists(select 1 from jsonb_each(p_channels) j
    where j.key not in ('announcements','tryouts','reminders','results','rankings','awards','transfers','playoffs','staffAlerts')
      or jsonb_typeof(j.value)<>'string' or (j.value#>>'{}') !~ '^[0-9]{15,22}$')
    then raise invalid_parameter_value; end if;
  if p_channels ? 'staffAlerts' and exists(select 1 from jsonb_each_text(p_channels) j where j.key<>'staffAlerts' and j.value=p_channels->>'staffAlerts')
    then raise invalid_parameter_value; end if;
  select channels,revision into strict previous,current_revision from public.discord_channel_settings where id=true for update;
  if current_revision<>p_revision then raise serialization_failure; end if;
  if previous=p_channels then return current_revision; end if;
  update public.discord_channel_settings set channels=p_channels,revision=revision+1,updated_at=now() where id=true returning revision into current_revision;
  insert into public.league_audit(actor,action,details) values(discord,'discord_channel_settings',jsonb_build_object('before',previous,'after',p_channels,'revision',current_revision));
  return current_revision;
end $$;
revoke all on function public.set_discord_channels(jsonb,uuid,integer,jsonb) from public,anon,authenticated;
grant execute on function public.set_discord_channels(jsonb,uuid,integer,jsonb) to service_role;
