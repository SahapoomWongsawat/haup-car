-- Keep the customer send RPC restricted to active customer accounts as roles change over time.
create or replace function public.customer_send_chat_message(p_conversation_id uuid,p_body text)
returns uuid language plpgsql security definer set search_path=public as $$
declare v_uid uuid:=auth.uid(); v_name text; v_id uuid; v_body text:=trim(coalesce(p_body,''));
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode='HC401'; end if;
  if not exists(select 1 from public.user_roles r join public.profiles p on p.id=r.user_id
    where r.user_id=v_uid and r.role_key='customer' and p.is_active and p.deleted_at is null) then
    raise exception 'FORBIDDEN' using errcode='HC403';
  end if;
  if char_length(v_body)<1 or char_length(v_body)>4000 then raise exception 'INVALID_CHAT_MESSAGE' using errcode='HC422'; end if;
  perform 1 from public.chat_conversations where id=p_conversation_id and customer_id=v_uid and status='open' for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  select coalesce(nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''),'Customer') into v_name
    from public.profiles p where p.id=v_uid and p.is_active and p.deleted_at is null;
  if v_name is null then raise exception 'ACCOUNT_DISABLED' using errcode='HC403'; end if;
  insert into public.chat_messages(conversation_id,sender_user_id,sender_role,sender_name,body)
    values(p_conversation_id,v_uid,'customer',v_name,v_body) returning id into v_id;
  update public.chat_conversations set last_message_at=now(),updated_at=now() where id=p_conversation_id;
  return v_id;
end $$;

revoke all on function public.customer_send_chat_message(uuid,text) from public,anon;
grant execute on function public.customer_send_chat_message(uuid,text) to authenticated;
