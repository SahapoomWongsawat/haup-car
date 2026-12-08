-- Consent evidence and encrypted identity metadata. Plain document numbers are never stored.
alter table customer_documents add column if not exists doc_number_ciphertext text;
alter table customer_documents add column if not exists doc_number_masked text;
alter table customer_documents add column if not exists issuing_country text;

create table if not exists customer_document_consents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  document_id uuid not null references customer_documents(id) on delete cascade,
  consent_version text not null,
  consent_locale text not null check (consent_locale in ('th','en')),
  consent_text_snapshot text not null,
  consented_at timestamptz not null default now(),
  unique(document_id)
);
create index if not exists customer_document_consents_user_idx on customer_document_consents(user_id, consented_at desc);
alter table customer_document_consents enable row level security;
revoke all on customer_document_consents from anon, authenticated;

create or replace function block_document_consent_mutation() returns trigger language plpgsql as $$
begin raise exception 'CONSENT_RECORD_IMMUTABLE' using errcode='HC403'; end $$;
create trigger trg_document_consent_immutable before update or delete on customer_document_consents
for each row execute function block_document_consent_mutation();

insert into system_settings(key,value,description)
values ('documents.consent_enforced_at',to_jsonb(clock_timestamp()::text),'Consent requirement start timestamp; legacy documents are grandfathered')
on conflict (key) do nothing;

create or replace function block_duplicate_pending_customer_document() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_lock_key bigint;
begin
  v_lock_key := hashtextextended(new.user_id::text || ':' || new.type::text || ':' || new.side, 0);
  perform pg_advisory_xact_lock(v_lock_key);
  if exists (select 1 from customer_documents where user_id=new.user_id and type=new.type and side=new.side and status='pending') then
    raise exception 'DOCUMENT_ALREADY_PENDING' using errcode='HC409';
  end if;
  if exists (select 1 from customer_documents where user_id=new.user_id and type=new.type and side=new.side and status='approved') then
    raise exception 'DOCUMENT_LOCKED_AFTER_VERIFICATION' using errcode='HC409';
  end if;
  return new;
end $$;

create or replace function register_customer_document_for_user(
  p_user_id uuid,
  p_type document_type,
  p_storage_path text,
  p_mime_type text,
  p_size_bytes integer,
  p_expiry_date date,
  p_issuing_country text,
  p_doc_number_ciphertext text,
  p_doc_number_masked text,
  p_consent_version text,
  p_consent_locale text
)
returns uuid language plpgsql security definer set search_path=public as $$
declare
  v_uid uuid := p_user_id;
  v_customer_type text;
  v_doc_id uuid;
  v_country text := nullif(upper(trim(p_issuing_country)), '');
  v_consent_text text;
begin
  if auth.role() is distinct from 'service_role' then raise exception 'FORBIDDEN' using errcode='HC403'; end if;
  if v_uid is null then raise exception 'NOT_AUTHENTICATED' using errcode='HC401'; end if;
  if p_consent_version <> 'identity-docs-2026-12-08-v1' or p_consent_locale not in ('th','en') then
    raise exception 'INVALID_DOCUMENT_METADATA' using errcode='HC422';
  end if;
  if p_storage_path not like v_uid::text || '/%' or p_mime_type not in ('image/jpeg','image/png','application/pdf')
     or p_size_bytes < 1 or p_size_bytes > 5242880 or p_expiry_date is null
     or coalesce(length(trim(p_doc_number_ciphertext)),0) < 20 or p_doc_number_ciphertext not like 'v1.%'
     or coalesce(length(trim(p_doc_number_masked)),0) < 4 then
    raise exception 'INVALID_DOCUMENT_METADATA' using errcode='HC422';
  end if;
  if v_country is not null and v_country !~ '^[A-Z]{2}$' then raise exception 'INVALID_DOCUMENT_METADATA' using errcode='HC422'; end if;
  select customer_type into v_customer_type from profiles where id=v_uid and is_active and deleted_at is null for update;
  if not found then raise exception 'ACCOUNT_DISABLED' using errcode='HC403'; end if;
  if p_type not in ('driving_license','identity','passport') then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  if (v_customer_type='thai' and p_type not in ('driving_license','identity'))
     or (v_customer_type='foreign' and p_type not in ('driving_license','passport')) then raise exception 'INVALID_DOCUMENT_TYPE' using errcode='HC422'; end if;
  if v_customer_type='foreign' and p_type in ('driving_license','passport') and v_country is null then raise exception 'INVALID_DOCUMENT_METADATA' using errcode='HC422'; end if;

  v_consent_text := case p_consent_locale
    when 'th' then 'ข้าพเจ้ายินยอมให้ HAUP CAR เก็บ ใช้ และตรวจสอบเอกสารยืนยันตัวตนและข้อมูลที่เกี่ยวข้อง เพื่อพิจารณาสิทธิ์การเช่ารถ ป้องกันการทุจริต และดำเนินการตามสัญญาเช่า โดยจัดเก็บเอกสารเป็นส่วนตัวและให้เข้าถึงได้เฉพาะเจ้าหน้าที่ที่ได้รับอนุญาต'
    else 'I consent to HAUP CAR collecting, using, and verifying my identity documents and related information to assess rental eligibility, prevent fraud, and administer the rental. Documents are stored privately and accessible only to authorized staff.'
  end;

  insert into customer_documents(user_id,type,side,storage_path,mime_type,size_bytes,status,expiry_date,issuing_country,doc_number_ciphertext,doc_number_masked)
  values(v_uid,p_type,'front',p_storage_path,p_mime_type,p_size_bytes,'pending',p_expiry_date,v_country,p_doc_number_ciphertext,p_doc_number_masked)
  returning id into v_doc_id;
  insert into customer_document_consents(user_id,document_id,consent_version,consent_locale,consent_text_snapshot)
  values(v_uid,v_doc_id,p_consent_version,p_consent_locale,v_consent_text);
  return v_doc_id;
end $$;

revoke insert on customer_documents from authenticated;
revoke all on function register_customer_document_for_user(uuid,document_type,text,text,integer,date,text,text,text,text,text) from public, anon, authenticated;
grant execute on function register_customer_document_for_user(uuid,document_type,text,text,integer,date,text,text,text,text,text) to service_role;

create or replace function customer_document_eligible(p_user uuid,p_type document_type,p_return timestamptz,p_require_verified boolean)
returns boolean language sql stable security definer set search_path=public as $$
  select exists (
    select 1 from customer_documents d
    left join customer_document_consents c on c.document_id=d.id and c.user_id=d.user_id
    where d.user_id=p_user and d.type=p_type and d.side='front'
      and d.status in (case when p_require_verified then 'approved'::document_status else 'pending'::document_status end,'approved')
      and d.expiry_date >= (p_return at time zone 'Asia/Bangkok')::date
      and (d.created_at < coalesce((select (value #>> '{}')::timestamptz from system_settings where key='documents.consent_enforced_at'),now())
           or c.id is not null)
  )
$$;

create or replace function documents_complete(p_user uuid,p_return timestamptz,p_require_verified boolean default false)
returns boolean language sql stable security definer set search_path=public as $$
  select case
    when (select customer_type from profiles where id=p_user)='thai' then
      customer_document_eligible(p_user,'driving_license',p_return,p_require_verified)
      and customer_document_eligible(p_user,'identity',p_return,p_require_verified)
    when (select customer_type from profiles where id=p_user)='foreign' then
      customer_document_eligible(p_user,'driving_license',p_return,p_require_verified)
      and customer_document_eligible(p_user,'passport',p_return,p_require_verified)
    else false end
$$;
revoke all on function customer_document_eligible(uuid,document_type,timestamptz,boolean) from public, anon, authenticated;
revoke all on function documents_complete(uuid,timestamptz,boolean) from public, anon, authenticated;

drop function if exists admin_list_customer_documents();
create function admin_list_customer_documents()
returns table (
  id uuid, user_id uuid, customer_name text, customer_email text, type document_type, side text,
  status document_status, expiry_date date, issuing_country text, doc_number_masked text,
  created_at timestamptz, review_note text, storage_path text, reviewed_at timestamptz,
  reviewer_name text, consented_at timestamptz, consent_version text
)
language plpgsql security definer set search_path=public as $$
begin
  perform _require('document.review');
  return query
  select d.id,d.user_id,nullif(trim(concat_ws(' ',nullif(p.first_name,''),nullif(p.last_name,''))),''),u.email::text,
    d.type,d.side,d.status,d.expiry_date,d.issuing_country,d.doc_number_masked,d.created_at,d.review_note,d.storage_path,
    d.reviewed_at,nullif(trim(concat_ws(' ',nullif(r.first_name,''),nullif(r.last_name,''))),''),c.consented_at,c.consent_version
  from customer_documents d join profiles p on p.id=d.user_id join auth.users u on u.id=d.user_id
    left join profiles r on r.id=d.reviewed_by left join customer_document_consents c on c.document_id=d.id
  order by d.created_at desc limit 200;
end $$;
revoke all on function admin_list_customer_documents() from public,anon;
grant execute on function admin_list_customer_documents() to authenticated;
