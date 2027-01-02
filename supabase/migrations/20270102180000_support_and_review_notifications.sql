-- Future events only. No backfill or messages during migration.
alter table public.game_notifications drop constraint game_notifications_kind_check;
alter table public.game_notifications add constraint game_notifications_kind_check
  check(kind in ('proposal','confirmed','reminder24','reminder1','overdue','result','multiReport','reportReview','reportRejected'));

-- Replace the existing review trigger function to emit exactly one alert per
-- new report or dispute, preserving the more specific multi-sheet notice.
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
  end if;
  return new;
end $$;

-- Separate private destination. Never share a support or staff alerts
-- destination with a public purpose or with each other.
create or replace function public.set_discord_channels(p_access jsonb,p_actor uuid,p_revision integer,p_channels jsonb)
returns integer language plpgsql security invoker set search_path='' as $$
declare discord text; previous jsonb; current_revision integer;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  if p_revision is null or p_channels is null or jsonb_typeof(p_channels)<>'object' then raise invalid_parameter_value; end if;
  if exists(select 1 from jsonb_each(p_channels) j
    where j.key not in ('announcements','tryouts','reminders','results','rankings','awards','transfers','playoffs','staffAlerts','supportAlerts')
      or jsonb_typeof(j.value)<>'string' or (j.value#>>'{}') !~ '^[0-9]{15,22}$')
    then raise invalid_parameter_value; end if;
  if exists(select 1 from jsonb_each_text(p_channels) a cross join jsonb_each_text(p_channels) b
    where a.key in ('staffAlerts','supportAlerts') and a.key<>b.key and a.value=b.value)
    then raise invalid_parameter_value; end if;
  select channels,revision into strict previous,current_revision from public.discord_channel_settings where id=true for update;
  if current_revision<>p_revision then raise serialization_failure; end if;
  if previous=p_channels then return current_revision; end if;
  update public.discord_channel_settings set channels=p_channels,revision=revision+1,updated_at=now() where id=true returning revision into current_revision;
  insert into public.league_audit(actor,action,details) values(discord,'discord_channel_settings',jsonb_build_object('before',previous,'after',p_channels,'revision',current_revision));
  return current_revision;
end $$;

-- Only reference the ticket/event. No subjects, descriptions, replies, notes
-- or Discord IDs are copied into the delivery queue.
create table public.support_notifications (
  id uuid primary key default gen_random_uuid(),
  ticket uuid not null references public.support_tickets(case_id) on delete cascade,
  event_id uuid not null,
  kind text not null check(kind in ('created','requesterReply','staffReply','resolved')),
  due_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  state text not null default 'queued' check(state in ('queued','sending','sent','skipped','failed','uncertain')),
  attempts integer not null default 0 check(attempts>=0),
  claimed_at timestamptz,
  finished_at timestamptz,
  unique(ticket,kind,event_id)
);
create index support_notifications_due on public.support_notifications(due_at,id) where state='queued';
alter table public.support_notifications enable row level security;
revoke all on public.support_notifications from public,anon,authenticated;
grant select,insert,update on public.support_notifications to service_role;

create function public.queue_support_notification() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_table_name='support_tickets' then
    insert into public.support_notifications(ticket,event_id,kind)
      values(new.case_id,new.case_id,'created') on conflict do nothing;
  elsif tg_table_name='support_ticket_messages' then
    insert into public.support_notifications(ticket,event_id,kind)
      values(new.case_id,new.id,case new.author_kind when 'staff' then 'staffReply' else 'requesterReply' end)
      on conflict do nothing;
  elsif tg_table_name='league_cases' then
    if old.status='open' and new.status='closed' and new.kind='support'
      and exists(select 1 from public.support_tickets where case_id=new.id) then
      update public.support_notifications set state='skipped',finished_at=now()
        where ticket=new.id and kind in ('created','requesterReply','staffReply') and state='queued';
      insert into public.support_notifications(ticket,event_id,kind) values(new.id,new.id,'resolved') on conflict do nothing;
    end if;
  end if;
  return new;
end $$;
revoke all on function public.queue_support_notification() from public,anon,authenticated;
grant execute on function public.queue_support_notification() to service_role;
create trigger notify_ticket_creation after insert on public.support_tickets
  for each row execute function public.queue_support_notification();
create trigger notify_ticket_reply after insert on public.support_ticket_messages
  for each row execute function public.queue_support_notification();
create trigger notify_ticket_resolution after update of status on public.league_cases
  for each row execute function public.queue_support_notification();

create function public.claim_support_notification(p_ticket uuid default null)
returns setof public.support_notifications language sql security invoker set search_path='' as $$
  update public.support_notifications n set state='sending',attempts=attempts+1,claimed_at=now()
    where id=(select q.id from public.support_notifications q where q.state='queued' and q.due_at<=now()
      and (p_ticket is null or q.ticket=p_ticket)
      order by q.due_at,q.id for update skip locked limit 1)
    returning n.*
$$;
revoke all on function public.claim_support_notification(uuid) from public,anon,authenticated;
grant execute on function public.claim_support_notification(uuid) to service_role;
