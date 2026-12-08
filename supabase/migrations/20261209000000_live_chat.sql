-- Live chat: private customer/staff threads, immutable message evidence, audited assignment/closure.
insert into public.permissions(key,description) values ('chat.manage','View and reply to live customer chats') on conflict (key) do nothing;
insert into public.role_permissions(role_key,permission_key) values
  ('super_admin','chat.manage'),('admin','chat.manage'),('staff','chat.manage') on conflict do nothing;

create table public.chat_conversations (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles(id),
  assigned_staff_id uuid references public.profiles(id),
  status text not null default 'open' check (status in ('open','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  closed_at timestamptz
);
create unique index chat_one_open_thread_per_customer on public.chat_conversations(customer_id) where status='open';
create index chat_conversations_queue_idx on public.chat_conversations(status,last_message_at desc);
create index chat_conversations_assignee_idx on public.chat_conversations(assigned_staff_id,status,last_message_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.chat_conversations(id),
  sender_user_id uuid not null references public.profiles(id),
  sender_role text not null check (sender_role in ('customer','staff','admin','super_admin')),
  sender_name text not null,
  body text not null check (char_length(body) between 1 and 4000),
  created_at timestamptz not null default now()
);
create index chat_messages_thread_idx on public.chat_messages(conversation_id,created_at,id);

alter table public.chat_conversations enable row level security;
alter table public.chat_messages enable row level security;
revoke all on public.chat_conversations,public.chat_messages from anon,authenticated;
grant select on public.chat_conversations,public.chat_messages to authenticated;
create policy chat_conversations_read on public.chat_conversations for select to authenticated
  using (customer_id=auth.uid() or public.has_permission('chat.manage'));
create policy chat_messages_read on public.chat_messages for select to authenticated
  using (exists(select 1 from public.chat_conversations c where c.id=conversation_id and (c.customer_id=auth.uid() or public.has_permission('chat.manage'))));

create or replace function public.keep_chat_message_immutable() returns trigger language plpgsql as $$
begin raise exception 'CHAT_MESSAGE_IMMUTABLE' using errcode='HC403'; end $$;
create trigger chat_messages_append_only before update or delete on public.chat_messages
  for each row execute function public.keep_chat_message_immutable();

create or replace function public.customer_start_chat()
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_id uuid;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode='HC401'; end if;
  if not exists(select 1 from public.user_roles r join public.profiles p on p.id=r.user_id
    where r.user_id=v_uid and r.role_key='customer' and p.is_active and p.deleted_at is null) then
    raise exception 'FORBIDDEN' using errcode='HC403';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(v_uid::text,0));
  select id into v_id from public.chat_conversations where customer_id=v_uid and status='open' for update;
  if v_id is null then
    insert into public.chat_conversations(customer_id) values(v_uid) returning id into v_id;
    perform public._audit('chat.open','chat_conversation',v_id::text,null,jsonb_build_object('status','open'),null);
  end if;
  return v_id;
end $$;

create or replace function public.customer_send_chat_message(p_conversation_id uuid,p_body text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_name text; v_id uuid; v_body text:=trim(coalesce(p_body,''));
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode='HC401'; end if;
  if char_length(v_body)<1 or char_length(v_body)>4000 then raise exception 'INVALID_CHAT_MESSAGE' using errcode='HC422'; end if;
  perform 1 from public.chat_conversations where id=p_conversation_id and customer_id=v_uid and status='open' for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  select coalesce(nullif(trim(concat_ws(' ',first_name,last_name)),''),'Customer') into v_name from public.profiles where id=v_uid and is_active and deleted_at is null;
  if v_name is null then raise exception 'ACCOUNT_DISABLED' using errcode='HC403'; end if;
  insert into public.chat_messages(conversation_id,sender_user_id,sender_role,sender_name,body)
    values(p_conversation_id,v_uid,'customer',v_name,v_body) returning id into v_id;
  update public.chat_conversations set last_message_at=now(),updated_at=now() where id=p_conversation_id;
  return v_id;
end $$;

create or replace function public.admin_list_chat_conversations()
returns table(id uuid,customer_id uuid,customer_name text,assigned_staff_id uuid,assigned_staff_name text,status text,created_at timestamptz,last_message_at timestamptz,last_message text)
language plpgsql security definer set search_path=public as $$
begin
  perform public._require('chat.manage');
  return query select c.id,c.customer_id,coalesce(nullif(trim(concat_ws(' ',cp.first_name,cp.last_name)),''),'Customer'),
    c.assigned_staff_id,case when ap.id is null then null else nullif(trim(concat_ws(' ',ap.first_name,ap.last_name)),'') end,
    c.status,c.created_at,c.last_message_at,m.body
  from public.chat_conversations c join public.profiles cp on cp.id=c.customer_id
  left join public.profiles ap on ap.id=c.assigned_staff_id
  left join lateral(select body from public.chat_messages where conversation_id=c.id order by created_at desc,id desc limit 1)m on true
  order by (c.status='open') desc,(c.status='open' and c.assigned_staff_id is null) desc,c.last_message_at desc limit 500;
end $$;

create or replace function public.admin_claim_chat(p_conversation_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_assignee uuid; v_status text;
begin
  perform public._require('chat.manage');
  select assigned_staff_id,status into v_assignee,v_status from public.chat_conversations where id=p_conversation_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  if v_status<>'open' then raise exception 'INVALID_STATUS' using errcode='HC422'; end if;
  if v_assignee is not null and v_assignee<>v_uid then raise exception 'CHAT_ALREADY_ASSIGNED' using errcode='HC409'; end if;
  if v_assignee is null then
    update public.chat_conversations set assigned_staff_id=v_uid,updated_at=now() where id=p_conversation_id;
    perform public._audit('chat.assign','chat_conversation',p_conversation_id::text,
      jsonb_build_object('assigned_staff_id',null),jsonb_build_object('assigned_staff_id',v_uid),null);
  end if;
end $$;

create or replace function public.admin_send_chat_message(p_conversation_id uuid,p_body text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_status text; v_assignee uuid; v_role text; v_name text; v_id uuid; v_body text:=trim(coalesce(p_body,''));
begin
  perform public._require('chat.manage');
  if char_length(v_body)<1 or char_length(v_body)>4000 then raise exception 'INVALID_CHAT_MESSAGE' using errcode='HC422'; end if;
  select c.status,c.assigned_staff_id,r.role_key,coalesce(nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),'HAUP CAR staff')
    into v_status,v_assignee,v_role,v_name
  from public.chat_conversations c join public.user_roles r on r.user_id=v_uid
    join public.profiles p on p.id=v_uid
  where c.id=p_conversation_id for update of c;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  if v_status<>'open' or v_assignee is distinct from v_uid then raise exception 'FORBIDDEN' using errcode='HC403'; end if;
  insert into public.chat_messages(conversation_id,sender_user_id,sender_role,sender_name,body)
    values(p_conversation_id,v_uid,v_role,v_name,v_body) returning id into v_id;
  update public.chat_conversations set last_message_at=now(),updated_at=now() where id=p_conversation_id;
  return v_id;
end $$;

create or replace function public.admin_close_chat(p_conversation_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_assignee uuid; v_status text;
begin
  perform public._require('chat.manage');
  select assigned_staff_id,status into v_assignee,v_status from public.chat_conversations where id=p_conversation_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  if v_status<>'open' then raise exception 'INVALID_STATUS' using errcode='HC422'; end if;
  if v_assignee is distinct from v_uid then raise exception 'FORBIDDEN' using errcode='HC403'; end if;
  update public.chat_conversations set status='closed',closed_at=now(),updated_at=now() where id=p_conversation_id;
  perform public._audit('chat.close','chat_conversation',p_conversation_id::text,
    jsonb_build_object('status','open','assigned_staff_id',v_assignee),jsonb_build_object('status','closed'),null);
end $$;

revoke all on function public.customer_start_chat() from public,anon;
grant execute on function public.customer_start_chat() to authenticated;
revoke all on function public.customer_send_chat_message(uuid,text) from public,anon;
grant execute on function public.customer_send_chat_message(uuid,text) to authenticated;
revoke all on function public.admin_list_chat_conversations() from public,anon;
grant execute on function public.admin_list_chat_conversations() to authenticated;
revoke all on function public.admin_claim_chat(uuid) from public,anon;
grant execute on function public.admin_claim_chat(uuid) to authenticated;
revoke all on function public.admin_send_chat_message(uuid,text) from public,anon;
grant execute on function public.admin_send_chat_message(uuid,text) to authenticated;
revoke all on function public.admin_close_chat(uuid) from public,anon;
grant execute on function public.admin_close_chat(uuid) to authenticated;
revoke all on function public.keep_chat_message_immutable() from public,anon,authenticated;

do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime') then
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_messages') then
      alter publication supabase_realtime add table public.chat_messages;
    end if;
    if not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='chat_conversations') then
      alter publication supabase_realtime add table public.chat_conversations;
    end if;
  end if;
end $$;
