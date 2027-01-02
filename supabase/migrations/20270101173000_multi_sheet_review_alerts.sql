-- Notify the existing private staff-alerts channel on new multi-file reports.
-- No backfill, automatic approval, live game changes or messages during migration.
alter table public.game_notifications drop constraint game_notifications_kind_check;
alter table public.game_notifications add constraint game_notifications_kind_check
  check(kind in ('proposal','confirmed','reminder24','reminder1','overdue','result','multiReport'));

create function public.queue_multi_sheet_review() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if new.version=old.version or new.state not in ('pending','disputed') then return new; end if;
  if jsonb_typeof(new.candidate->'segmentReports') is distinct from 'array' then return new; end if;
  if jsonb_array_length(new.candidate->'segmentReports')<=1 then return new; end if;
  if exists(select 1 from public.game_events e
      where e.game_id=new.id and e.version=new.version and e.action in ('submit','correct')) then
    insert into public.game_notifications(game,version,kind,recipient,due_at)
      values(new.id,new.version,'multiReport','staffAlerts',now()) on conflict do nothing;
  end if;
  return new;
end $$;
revoke all on function public.queue_multi_sheet_review() from public,anon,authenticated;
grant execute on function public.queue_multi_sheet_review() to service_role;
create trigger notify_multi_sheet_review after update of version on public.competition_games
  for each row execute function public.queue_multi_sheet_review();
