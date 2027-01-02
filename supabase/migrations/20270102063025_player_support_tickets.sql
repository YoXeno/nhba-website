-- Reuse the existing role-scoped support cases; never expose internal decisions.
create table public.support_tickets (
  case_id uuid primary key references public.league_cases(id) on delete cascade,
  subject text not null check(length(trim(subject)) between 1 and 80),
  category text not null check(category in ('account','recruitment','competition','website','other'))
);
create table public.support_ticket_messages (
  id uuid primary key,
  case_id uuid not null references public.support_tickets(case_id) on delete cascade,
  author uuid not null references public.player_identities(auth_user_id),
  author_kind text not null check(author_kind in ('requester','staff')),
  message text not null check(length(trim(message)) between 1 and 1500),
  created_at timestamptz not null default clock_timestamp()
);
create index support_cases_by_reporter on public.league_cases(reporter, created_at desc) where kind='support';
create index support_messages_by_case on public.support_ticket_messages(case_id, created_at, id);
create index support_messages_by_author on public.support_ticket_messages(author, created_at desc);
alter table public.support_tickets enable row level security;
alter table public.support_ticket_messages enable row level security;
revoke all on public.support_tickets,public.support_ticket_messages from public,anon,authenticated;
grant select,insert on public.support_tickets,public.support_ticket_messages to service_role;

create function public.support_ticket_command(p_access jsonb,p_actor uuid,p_action text,p_id uuid default null,
  p_subject text default null,p_category text default null,p_message text default null,p_request uuid default null)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare
  account public.player_identities;
  c public.league_cases;
  ticket public.support_tickets;
  previous public.support_ticket_messages;
  staff boolean;
  direction text;
begin
  -- The API validates the signed-in Discord identity. Roblox linking and eligibility
  -- are deliberately not required: verification problems are a reason to ask for help.
  select * into account from public.player_identities where auth_user_id=p_actor;
  if not found or p_access->>'actor' is distinct from account.discord_user_id then raise insufficient_privilege; end if;
  staff:=p_action in ('staffThread','staffReply');
  if staff and not public.staff_capability(account.discord_user_id,p_access,'support') then raise insufficient_privilege; end if;
  if p_action='list' then
    return coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'subject',q.subject,'category',q.category,
      'status',q.status,'createdAt',q.created_at) order by (q.status='open') desc,q.created_at desc,q.id)
      from (select lc.id,t.subject,t.category,lc.status,lc.created_at from public.league_cases lc
        join public.support_tickets t on t.case_id=lc.id where lc.reporter=p_actor and lc.kind='support'
        order by (lc.status='open') desc,lc.created_at desc,lc.id limit 100) q),'[]'::jsonb);
  end if;
  if p_action in ('create','reply','staffReply') then
    -- Serialize the per-account quotas, including concurrent retries.
    perform 1 from public.player_identities where auth_user_id=p_actor for update;
    if length(trim(coalesce(p_message,''))) not between 1 and 1500 then raise invalid_parameter_value; end if;
  end if;
  if p_action='create' then
    if p_id is null or length(trim(coalesce(p_subject,''))) not between 1 and 80
      or p_category is null or p_category not in ('account','recruitment','competition','website','other') then raise invalid_parameter_value; end if;
    select * into c from public.league_cases where id=p_id;
    if found then
      if c.reporter=p_actor and c.kind='support' and c.evidence=trim(p_message) and exists(
        select 1 from public.support_tickets t where t.case_id=c.id and t.subject=trim(p_subject) and t.category=p_category)
      then return jsonb_build_object('id',p_id); end if;
      raise unique_violation;
    end if;
    if (select count(*) from public.league_cases lc join public.support_tickets t on t.case_id=lc.id
      where lc.reporter=p_actor and lc.status='open')>=3 or
      (select count(*) from public.league_cases lc join public.support_tickets t on t.case_id=lc.id
      where lc.reporter=p_actor and lc.created_at>now()-interval '24 hours')>=5 then raise sqlstate 'P0429'; end if;
    insert into public.league_cases(id,kind,reporter,evidence) values(p_id,'support',p_actor,trim(p_message));
    insert into public.support_tickets values(p_id,trim(p_subject),p_category);
    insert into public.league_audit(actor,action,details) values(account.discord_user_id,'support_create',jsonb_build_object('case',p_id));
    return jsonb_build_object('id',p_id);
  end if;
  if p_action not in ('thread','reply','staffThread','staffReply') then raise invalid_parameter_value; end if;
  -- A nonexistent or someone else's ticket is indistinguishable. Legacy internal
  -- support cases are not player tickets and cannot acquire a shared conversation.
  select lc.* into c from public.league_cases lc join public.support_tickets t on t.case_id=lc.id
    where lc.id=p_id and lc.kind='support' and (staff or lc.reporter=p_actor) for update of lc;
  if not found then raise no_data_found; end if;
  select * into strict ticket from public.support_tickets where case_id=c.id;
  if p_action in ('thread','staffThread') then
    return jsonb_build_object('id',c.id,'subject',ticket.subject,'category',ticket.category,'status',c.status,
      'description',c.evidence,'createdAt',c.created_at,'messages',
      coalesce((select jsonb_agg(jsonb_build_object('id',m.id,'from',m.author_kind,'message',m.message,'createdAt',m.created_at)
        order by m.created_at,m.id) from public.support_ticket_messages m where m.case_id=c.id),'[]'::jsonb))
      || case when staff then (select jsonb_build_object('requester',i.discord_username,'robloxUsername',i.roblox_username)
        from public.player_identities i where i.auth_user_id=c.reporter) else '{}'::jsonb end;
  end if;
  if p_request is null then raise invalid_parameter_value; end if;
  direction:=case when staff then 'staff' else 'requester' end;
  select * into previous from public.support_ticket_messages where id=p_request;
  if found then
    if previous.case_id=c.id and previous.author=p_actor and previous.author_kind=direction and previous.message=trim(p_message)
    then return jsonb_build_object('id',c.id); end if;
    raise unique_violation;
  end if;
  if c.status<>'open' then raise exception 'case_closed'; end if;
  if (select count(*) from public.support_ticket_messages where author=p_actor and created_at>now()-interval '1 minute')>=5
    or (not staff and (select count(*) from public.support_ticket_messages where author=p_actor and created_at>now()-interval '24 hours')>=30)
    or (select count(*) from public.support_ticket_messages where case_id=c.id)>=200 then raise sqlstate 'P0429'; end if;
  insert into public.support_ticket_messages(id,case_id,author,author_kind,message) values(p_request,c.id,p_actor,direction,trim(p_message));
  insert into public.league_audit(actor,action,details) values(account.discord_user_id,'support_reply',jsonb_build_object('case',c.id,'direction',direction));
  return jsonb_build_object('id',c.id);
end $$;
revoke all on function public.support_ticket_command(jsonb,uuid,text,uuid,text,text,text,uuid) from public,anon,authenticated;
grant execute on function public.support_ticket_command(jsonb,uuid,text,uuid,text,text,text,uuid) to service_role;
