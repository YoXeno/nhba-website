-- Queue only future state transitions; no backfill or messages during migration.
create table public.game_notifications (
  id uuid primary key default gen_random_uuid(),
  game uuid not null references public.competition_games(id) on delete cascade,
  version integer not null,
  kind text not null check(kind in ('proposal','confirmed','reminder24','reminder1','overdue','result')),
  recipient text not null check(recipient in ('home','away','results','staffAlerts')),
  due_at timestamptz not null,
  state text not null default 'queued' check(state in ('queued','sending','sent','skipped','failed','uncertain')),
  attempts integer not null default 0,
  claimed_at timestamptz,
  finished_at timestamptz,
  unique(game,version,kind,recipient)
);
create index game_notifications_due on public.game_notifications(due_at) where state='queued';
alter table public.game_notifications enable row level security;
revoke all on public.game_notifications from public,anon,authenticated;
grant select,insert,update on public.game_notifications to service_role;

create function public.queue_game_notifications() returns trigger
language plpgsql security invoker set search_path='' as $$
declare side text; deadline timestamptz;
begin
  if new.version=old.version then return new; end if;
  -- Expire snapshots on every subsequent game transition, not just a changed tipoff.
  update public.game_notifications set state='skipped',finished_at=now()
    where game=new.id and version<>new.version and state='queued';
  if new.state='proposed' then
    insert into public.game_notifications(game,version,kind,recipient,due_at)
      values(new.id,new.version,'proposal',case new.proposed_by when 'home' then 'away' else 'home' end,now()) on conflict do nothing;
  elsif new.state='scheduled' and old.state='proposed' then
    foreach side in array array['home','away'] loop
      insert into public.game_notifications(game,version,kind,recipient,due_at)
        values(new.id,new.version,'confirmed',side,now()) on conflict do nothing;
      if new.tipoff-now()>=interval '24 hours' then
        insert into public.game_notifications(game,version,kind,recipient,due_at)
          values(new.id,new.version,'reminder24',side,new.tipoff-interval '24 hours') on conflict do nothing;
      end if;
      if new.tipoff-now()>=interval '1 hour' then
        insert into public.game_notifications(game,version,kind,recipient,due_at)
          values(new.id,new.version,'reminder1',side,new.tipoff-interval '1 hour') on conflict do nothing;
      end if;
    end loop;
  end if;
  if new.state in ('scheduled','playing','rejected') then
    deadline:=public.game_deadline(new.season,new.week);
    if deadline is not null then
      foreach side in array array['home','away','staffAlerts'] loop
        insert into public.game_notifications(game,version,kind,recipient,due_at)
          values(new.id,new.version,'overdue',side,greatest(now(),deadline)) on conflict do nothing;
      end loop;
    end if;
  elsif new.result is not null and new.result is distinct from old.result then
    insert into public.game_notifications(game,version,kind,recipient,due_at)
      values(new.id,new.version,'result','results',now()) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.queue_game_notifications() from public,anon,authenticated;
grant execute on function public.queue_game_notifications() to service_role;
create trigger notify_game_transition after update of version on public.competition_games
  for each row execute function public.queue_game_notifications();

-- A single claim per delivery. Ambiguous transport failures never auto-retry.
-- Only known rate-limit/pre-send failures may be returned to queued.
create function public.claim_game_notification(p_game uuid default null)
returns setof public.game_notifications language sql security invoker set search_path='' as $$
  update public.game_notifications n set state='sending',attempts=attempts+1,claimed_at=now()
    where id=(select q.id from public.game_notifications q
      where q.state='queued' and q.due_at<=now() and (p_game is null or q.game=p_game)
      order by q.due_at,q.id for update skip locked limit 1)
    returning n.*
$$;
revoke all on function public.claim_game_notification(uuid) from public,anon,authenticated;
grant execute on function public.claim_game_notification(uuid) to service_role;
