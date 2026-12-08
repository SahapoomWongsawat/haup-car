-- Qualify chat_messages columns to avoid collisions with RETURNS TABLE output variables.
create or replace function public.admin_list_chat_conversations()
returns table(
  id uuid,
  customer_id uuid,
  customer_name text,
  assigned_staff_id uuid,
  assigned_staff_name text,
  status text,
  created_at timestamptz,
  last_message_at timestamptz,
  last_message text
)
language plpgsql security definer set search_path=public as $$
begin
  perform public._require('chat.manage');
  return query
  select c.id,
    c.customer_id,
    coalesce(nullif(trim(concat_ws(' ',cp.first_name,cp.last_name)),''),'Customer'),
    c.assigned_staff_id,
    case when ap.id is null then null else nullif(trim(concat_ws(' ',ap.first_name,ap.last_name)),'') end,
    c.status,
    c.created_at,
    c.last_message_at,
    latest.body
  from public.chat_conversations c
  join public.profiles cp on cp.id=c.customer_id
  left join public.profiles ap on ap.id=c.assigned_staff_id
  left join lateral (
    select cm.body
    from public.chat_messages cm
    where cm.conversation_id=c.id
    order by cm.created_at desc,cm.id desc
    limit 1
  ) latest on true
  order by (c.status='open') desc,
    (c.status='open' and c.assigned_staff_id is null) desc,
    c.last_message_at desc
  limit 500;
end $$;

revoke all on function public.admin_list_chat_conversations() from public,anon;
grant execute on function public.admin_list_chat_conversations() to authenticated;
