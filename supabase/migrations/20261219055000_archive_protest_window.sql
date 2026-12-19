-- Archival must leave every coach's 24-hour protest opportunity intact.
create or replace function public.archive_competition(p_access jsonb,p_actor uuid,p_season int) returns void
language plpgsql security invoker set search_path='' as $$
declare discord text; closed int;
begin
  select discord_user_id into discord from public.player_identities where auth_user_id=p_actor;
  if not public.discord_leadership(discord,p_access) then raise insufficient_privilege; end if;
  select closed_week into strict closed from public.competition_seasons where season=p_season and not archived for update;
  if closed<>19 or not public.playoff_consistent(p_season,19) or exists(select 1 from public.competition_games g where g.season=p_season and
    (g.result is null or (g.stage<>'regular' and public.official_winner(g) is null)))
    or exists(select 1 from public.league_cases c join public.competition_games g on g.id=c.game where g.season=p_season and c.status='open' and c.kind in ('incident','correction'))
    then raise exception 'unresolved_season'; end if;
  if exists(select 1 from public.competition_games where season=p_season and completed_at>now()-interval '24 hours') then raise exception 'protest_window_open'; end if;
  update public.competition_seasons set archived=true where season=p_season;
  insert into public.league_audit(actor,action,details) values(discord,'archive_season',jsonb_build_object('season',p_season));
end $$;
