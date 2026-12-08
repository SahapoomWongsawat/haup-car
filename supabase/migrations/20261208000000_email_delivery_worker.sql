-- Email outbox worker: leased claims, bounded retries, provider idempotency and admin retry.
alter table public.notification_logs add column if not exists locked_at timestamptz;
alter table public.notification_logs add column if not exists next_attempt_at timestamptz;
alter table public.notification_logs add column if not exists provider_message_id text;

create index if not exists notification_logs_email_due_idx
  on public.notification_logs(channel, status, next_attempt_at, created_at)
  where channel='email';

create or replace function public.claim_email_notifications(p_limit integer default 20)
returns table (
  log_id uuid, idempotency_key text, recipient_email text, recipient_locale text,
  template text, payload jsonb
)
language plpgsql security definer set search_path=public as $$
begin
  if auth.role() is distinct from 'service_role' then raise exception 'FORBIDDEN' using errcode='HC403'; end if;

  update public.notification_logs
    set status='failed', locked_at=null, last_error=coalesce(last_error,'Delivery worker stopped before completion')
    where channel='email' and status='sending' and attempts>=8
      and coalesce(locked_at,'-infinity'::timestamptz) < now()-interval '15 minutes';

  return query
  with picked as (
    select l.id
    from public.notification_logs l
    where l.channel='email' and l.attempts < 8
      and ((l.status in ('queued','failed') and coalesce(l.next_attempt_at,'-infinity'::timestamptz) <= now())
        or (l.status='sending' and coalesce(l.locked_at,'-infinity'::timestamptz) < now()-interval '15 minutes'))
    order by l.created_at, l.id
    for update skip locked
    limit greatest(1,least(coalesce(p_limit,20),100))
  ), claimed as (
    update public.notification_logs l
      set status='sending', attempts=l.attempts+1, locked_at=now(), next_attempt_at=null
      from picked where l.id=picked.id
      returning l.id,l.idempotency_key,l.recipient_user_id,l.notification_id,l.template
  )
  select c.id,c.idempotency_key,u.email::text,case when p.locale='en' then 'en' else 'th' end,
    c.template,coalesce(n.payload,'{}'::jsonb)
  from claimed c
    left join auth.users u on u.id=c.recipient_user_id
    left join public.profiles p on p.id=c.recipient_user_id
    left join public.notifications n on n.id=c.notification_id;
end $$;

create or replace function public.finish_email_notification(
  p_log_id uuid, p_success boolean, p_error text default null, p_provider_message_id text default null
)
returns void language plpgsql security definer set search_path=public as $$
declare v_attempts integer;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'FORBIDDEN' using errcode='HC403'; end if;
  select attempts into v_attempts from public.notification_logs
    where id=p_log_id and channel='email' and status='sending' for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  if p_success then
    update public.notification_logs set status='sent',sent_at=now(),locked_at=null,next_attempt_at=null,last_error=null,
      provider_message_id=nullif(left(coalesce(p_provider_message_id,''),200),'') where id=p_log_id;
  else
    update public.notification_logs set status='failed',locked_at=null,
      last_error=left(coalesce(nullif(trim(p_error),''),'Email provider request failed'),500),
      next_attempt_at=case when v_attempts >= 8 then null else now()+make_interval(secs=>least(3600,30*(2^greatest(v_attempts-1,0))::integer)) end
      where id=p_log_id;
  end if;
end $$;

create or replace function public.admin_list_email_logs(p_limit integer default 100,p_offset integer default 0)
returns table (
  id uuid, recipient_email text, template text, status text, attempts integer,
  last_error text, created_at timestamptz, sent_at timestamptz, next_attempt_at timestamptz
)
language plpgsql security definer set search_path=public as $$
begin
  perform public._require('notification.manage');
  return query
  select l.id,u.email::text,l.template,l.status,l.attempts,l.last_error,l.created_at,l.sent_at,l.next_attempt_at
  from public.notification_logs l left join auth.users u on u.id=l.recipient_user_id
  where l.channel='email'
  order by case when l.status='failed' then 0 when l.status in ('queued','sending') then 1 else 2 end,l.created_at desc
  limit greatest(1,least(coalesce(p_limit,100),200)) offset greatest(0,least(coalesce(p_offset,0),10000));
end $$;

create or replace function public.retry_email_notification(p_log_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_status text;
begin
  perform public._require('notification.manage');
  select status into v_status from public.notification_logs where id=p_log_id and channel='email' for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  if v_status <> 'failed' then raise exception 'INVALID_STATUS' using errcode='HC422'; end if;
  update public.notification_logs set status='queued',attempts=0,next_attempt_at=null,locked_at=null,last_error=null where id=p_log_id;
  perform public._audit('notification.email.retry','notification_log',p_log_id::text,
    jsonb_build_object('status',v_status),jsonb_build_object('status','queued'),null);
end $$;

revoke all on function public.claim_email_notifications(integer) from public,anon,authenticated;
grant execute on function public.claim_email_notifications(integer) to service_role;
revoke all on function public.finish_email_notification(uuid,boolean,text,text) from public,anon,authenticated;
grant execute on function public.finish_email_notification(uuid,boolean,text,text) to service_role;
revoke all on function public.admin_list_email_logs(integer,integer) from public,anon;
grant execute on function public.admin_list_email_logs(integer,integer) to authenticated;
revoke all on function public.retry_email_notification(uuid) from public,anon;
grant execute on function public.retry_email_notification(uuid) to authenticated;
