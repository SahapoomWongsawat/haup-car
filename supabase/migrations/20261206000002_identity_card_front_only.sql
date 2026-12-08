-- Thai national ID cards are required on the front only; driving licences still require both sides.
create or replace function documents_complete(p_user uuid, p_return timestamptz, p_require_verified boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when (select customer_type from profiles where id = p_user) = 'thai' then
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='back' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='identity' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date)
    when (select customer_type from profiles where id = p_user) = 'foreign' then
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='back' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='passport' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date)
    else false end
$$;

create or replace function validate_customer_document_kind() returns trigger language plpgsql security definer set search_path=public as $$
declare v_type text;
begin
  select customer_type into v_type from profiles where id=new.user_id for update;
  if v_type='thai' and new.type not in ('driving_license','identity') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  if v_type='foreign' and new.type not in ('driving_license','passport') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  if new.type in ('passport','identity') and new.side<>'front' then raise exception 'INVALID_DOCUMENT_SIDE' using errcode='HC422'; end if;
  if new.type not in ('driving_license','identity','passport') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  return new;
end $$;
