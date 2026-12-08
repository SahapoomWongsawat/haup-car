alter table profiles add column if not exists customer_type text not null default 'thai'
  check (customer_type in ('thai','foreign'));

grant update (customer_type) on profiles to authenticated;
create or replace function lock_customer_type_with_documents() returns trigger language plpgsql as $$
begin
  if new.customer_type is distinct from old.customer_type and exists(select 1 from customer_documents where user_id=old.id) then
    raise exception 'CUSTOMER_TYPE_LOCKED' using errcode='HC403';
  end if;
  return new;
end $$;
create trigger trg_customer_type_lock before update of customer_type on profiles for each row execute function lock_customer_type_with_documents();

alter table customer_documents
  add column if not exists side text not null default 'front' check (side in ('front','back')),
  add column if not exists expiry_date date,
  add column if not exists issuing_country text,
  add column if not exists version integer not null default 1;

create or replace function validate_customer_document_kind() returns trigger language plpgsql security definer set search_path=public as $$
declare v_type text;
begin
  select customer_type into v_type from profiles where id=new.user_id for update;
  if v_type='thai' and new.type not in ('driving_license','identity') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  if v_type='foreign' and new.type not in ('driving_license','passport') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  if new.type='passport' and new.side<>'front' then raise exception 'INVALID_DOCUMENT_SIDE' using errcode='HC422'; end if;
  if new.type not in ('driving_license','identity','passport') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  return new;
end $$;
create trigger trg_customer_document_kind before insert or update of user_id,type,side on customer_documents for each row execute function validate_customer_document_kind();

create table if not exists document_access_logs (
  id bigint generated always as identity primary key,
  document_id uuid not null references customer_documents(id) on delete cascade,
  accessed_by uuid not null references profiles(id),
  accessed_at timestamptz not null default now(),
  purpose text not null check (purpose in ('owner_view','staff_review'))
);
alter table document_access_logs enable row level security;
revoke all on document_access_logs from anon, authenticated;

create or replace function documents_complete(p_user uuid, p_return timestamptz, p_require_verified boolean default false)
returns boolean language sql stable security definer set search_path = public as $$
  select case
    when (select customer_type from profiles where id = p_user) = 'thai' then
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='back' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='identity' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='identity' and side='back' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date)
    when (select customer_type from profiles where id = p_user) = 'foreign' then
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='driving_license' and side='back' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date) and
      exists(select 1 from customer_documents where user_id=p_user and type='passport' and side='front' and status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved') and expiry_date >= (p_return at time zone 'Asia/Bangkok')::date)
    else false end
$$;

create or replace function log_document_access(p_document uuid)
returns void language plpgsql security definer set search_path=public as $$
declare v_owner uuid;
begin
  select user_id into v_owner from customer_documents where id=p_document;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  if auth.uid() is distinct from v_owner and not has_permission('document.review') then raise exception 'FORBIDDEN' using errcode='HC403'; end if;
  insert into document_access_logs(document_id,accessed_by,purpose)
  values(p_document,auth.uid(),case when auth.uid()=v_owner then 'owner_view' else 'staff_review' end);
end $$;
grant execute on function log_document_access(uuid) to authenticated;

create or replace function create_booking(p_car_id uuid, p_pickup timestamptz, p_return timestamptz, p_note text default null)
returns bookings language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_prof profiles%rowtype; v_calc record; v_b bookings;
begin
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode = 'HC401'; end if;
  select * into v_prof from profiles where id = v_uid and is_active and deleted_at is null;
  if not found then raise exception 'ACCOUNT_DISABLED' using errcode = 'HC403'; end if;
  if not exists (select 1 from auth.users where id = v_uid and email_confirmed_at is not null) then raise exception 'EMAIL_NOT_VERIFIED' using errcode = 'HC403'; end if;
  if coalesce(trim(v_prof.phone), '') = '' then raise exception 'PROFILE_INCOMPLETE' using errcode = 'HC422'; end if;
  if p_return <= p_pickup then raise exception 'INVALID_PERIOD' using errcode = 'HC422'; end if;
  if p_pickup < now() + make_interval(mins => setting_numeric('booking.min_lead_minutes', 60)::int) then raise exception 'PICKUP_TOO_SOON' using errcode = 'HC422'; end if;
  if p_return - p_pickup > interval '90 days' then raise exception 'PERIOD_TOO_LONG' using errcode = 'HC422'; end if;
  if not documents_complete(v_uid,p_return,false) then raise exception 'DOCUMENTS_INCOMPLETE' using errcode = 'HC422'; end if;
  if not is_car_public(p_car_id) then raise exception 'CAR_NOT_FOUND' using errcode = 'HC404'; end if;
  select * into v_calc from calc_booking_price(p_car_id, p_pickup, p_return);
  begin
    insert into bookings(booking_number,user_id,car_id,pickup_at,return_at,buffer_minutes,days,price_per_day,total_price,deposit_amount,customer_note)
    values(next_booking_number(),v_uid,p_car_id,p_pickup,p_return,v_calc.out_buffer,v_calc.out_days,v_calc.out_price_per_day,v_calc.out_total,v_calc.out_deposit,left(p_note,1000)) returning * into v_b;
  exception when exclusion_violation then raise exception 'BOOKING_CONFLICT' using errcode='HC409'; end;
  insert into booking_status_history(booking_id,from_status,to_status,changed_by) values(v_b.id,null,'pending',v_uid);
  perform _notify(v_uid,'booking_created',jsonb_build_object('booking_id',v_b.id,'booking_number',v_b.booking_number));
  perform _notify_admins('admin_new_booking',jsonb_build_object('booking_id',v_b.id,'booking_number',v_b.booking_number));
  return v_b;
end $$;

create or replace function approve_booking(p_id uuid,p_note text default null)
returns bookings language plpgsql security definer set search_path=public as $$
declare v bookings; v_new bookings;
begin
  perform _require('booking.approve');
  select * into v from bookings where id=p_id for update;
  if not found then raise exception 'BOOKING_NOT_FOUND' using errcode='HC404'; end if;
  if v.status <> 'pending' then raise exception 'INVALID_STATUS' using errcode='HC422'; end if;
  if not documents_complete(v.user_id,v.return_at,true) then raise exception 'DOCUMENTS_NOT_VERIFIED' using errcode='HC422'; end if;
  if not exists(select 1 from car_blocks where booking_id=v.id and active) then raise exception 'BOOKING_CONFLICT' using errcode='HC409'; end if;
  update bookings set status='approved',approved_by=auth.uid(),approved_at=now(),admin_note=coalesce(p_note,admin_note) where id=p_id returning * into v_new;
  insert into booking_status_history(booking_id,from_status,to_status,changed_by,reason) values(p_id,'pending','approved',auth.uid(),p_note);
  perform _audit('booking.approve','booking',p_id::text,jsonb_build_object('status','pending'),jsonb_build_object('status','approved'),p_note);
  perform _notify(v.user_id,'booking_approved',jsonb_build_object('booking_id',p_id,'booking_number',v.booking_number));
  return v_new;
end $$;

create or replace function review_customer_document(p_id uuid,p_approved boolean,p_reason text default null)
returns void language plpgsql security definer set search_path=public as $$
declare v_user uuid; v_doc customer_documents;
begin
  perform _require('document.review');
  select * into v_doc from customer_documents where id=p_id for update;
  if not found then raise exception 'NOT_FOUND' using errcode='HC404'; end if;
  v_user := v_doc.user_id;
  update customer_documents set status=case when p_approved then 'approved'::document_status else 'rejected'::document_status end,
    reviewed_by=auth.uid(),reviewed_at=now(),review_note=case when p_approved then null else left(coalesce(p_reason,''),500) end
  where id=p_id;
  perform _audit(case when p_approved then 'document.verify' else 'document.reject' end,'customer_document',p_id::text,
    jsonb_build_object('status',v_doc.status),jsonb_build_object('status',case when p_approved then 'approved' else 'rejected' end,'review_note',case when p_approved then null else p_reason end),p_reason);
  if not p_approved then perform _notify(v_user,'document_rejected',jsonb_build_object('document_id',p_id,'reason',p_reason)); end if;
end $$;
grant execute on function documents_complete(uuid,timestamptz,boolean) to authenticated;
grant execute on function review_customer_document(uuid,boolean,text) to authenticated;

create policy docs_delete_own on customer_documents for delete to authenticated using (user_id=auth.uid() and status='rejected');
grant delete on customer_documents to authenticated;
