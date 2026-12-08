-- HAUP CAR :: 0001 schema, constraints, reference data
-- All timestamps are timestamptz (UTC in DB). Business timezone: Asia/Bangkok.

create extension if not exists btree_gist;
create extension if not exists pgcrypto;

-- ───────────── Enums ─────────────
create type booking_status  as enum ('pending','approved','rejected','cancelled','completed');
create type payment_status  as enum ('unpaid','deposit_paid','partially_paid','paid','refund_pending','refunded');
create type payment_method  as enum ('cash','bank_transfer','promptpay','other');
create type payment_kind    as enum ('payment','refund');
create type review_status   as enum ('pending','confirmed','rejected');
create type car_status      as enum ('active','inactive');
create type maintenance_status as enum ('scheduled','in_progress','completed','cancelled');
create type block_kind      as enum ('booking','maintenance');
create type document_type   as enum ('driving_license','identity','other');
create type document_status as enum ('pending','approved','rejected');
create type inspection_type as enum ('pickup','return');

-- ───────────── Generic updated_at trigger ─────────────
create function set_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;

-- ───────────── RBAC ─────────────
create table roles (
  key text primary key,
  name_th text not null,
  name_en text not null
);
create table permissions (
  key text primary key,
  description text
);
create table role_permissions (
  role_key text not null references roles(key) on delete cascade,
  permission_key text not null references permissions(key) on delete cascade,
  primary key (role_key, permission_key)
);

create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  first_name text not null default '',
  last_name  text not null default '',
  phone text,
  locale text not null default 'th' check (locale in ('th','en')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create trigger trg_profiles_updated before update on profiles for each row execute function set_updated_at();

create table user_roles (
  user_id uuid primary key references profiles(id) on delete cascade,
  role_key text not null references roles(key) default 'customer',
  assigned_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);
create index on user_roles(role_key);

create table user_permission_overrides (
  user_id uuid not null references profiles(id) on delete cascade,
  permission_key text not null references permissions(key) on delete cascade,
  granted boolean not null,
  primary key (user_id, permission_key)
);

-- ───────────── Settings & content ─────────────
create table system_settings (
  key text primary key,
  value jsonb not null,
  description text,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);
create table website_settings (
  key text primary key,
  value jsonb not null,
  is_public boolean not null default true,
  updated_by uuid references profiles(id),
  updated_at timestamptz not null default now()
);

-- ───────────── Cars ─────────────
create table car_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name_th text not null,
  name_en text not null,
  sort_order int not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table cars (
  id uuid primary key default gen_random_uuid(),
  brand text not null,
  model text not null,
  name text not null,
  year int not null check (year between 1990 and 2100),
  license_plate text not null,
  category_id uuid not null references car_categories(id),
  transmission text not null check (transmission in ('auto','manual')),
  fuel_type text not null check (fuel_type in ('petrol','diesel','hybrid','ev','lpg')),
  seats int not null check (seats between 1 and 60),
  color text,
  daily_price numeric(12,2) not null check (daily_price >= 0),
  buffer_minutes int check (buffer_minutes between 0 and 1440),  -- null = use system default
  description_th text, description_en text,
  features_th jsonb not null default '[]', features_en jsonb not null default '[]',
  conditions_th text, conditions_en text,
  status car_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index cars_plate_uq on cars (license_plate) where deleted_at is null;
create index on cars (category_id) where deleted_at is null;
create trigger trg_cars_updated before update on cars for each row execute function set_updated_at();

create table car_images (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars(id) on delete cascade,
  storage_path text not null,
  sort_order int not null default 0,
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index car_images_one_primary on car_images (car_id) where is_primary;
create index on car_images (car_id, sort_order);

create table pricing_rules (
  id uuid primary key default gen_random_uuid(),
  car_id uuid references cars(id) on delete cascade,      -- null = applies to category/all
  category_id uuid references car_categories(id) on delete cascade,
  name text not null,
  rule_type text not null check (rule_type in ('multiplier','fixed_daily','discount_percent')),
  value numeric(12,4) not null,
  valid_during daterange,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

-- ───────────── Bookings ─────────────
create table booking_counters (
  counter_date date primary key,
  last_value int not null default 0
);

create table bookings (
  id uuid primary key default gen_random_uuid(),
  booking_number text not null unique,
  user_id uuid not null references profiles(id),
  car_id uuid not null references cars(id),
  pickup_at timestamptz not null,
  return_at timestamptz not null,
  buffer_minutes int not null default 0 check (buffer_minutes >= 0),
  days int not null check (days >= 1),
  price_per_day numeric(12,2) not null check (price_per_day >= 0),
  total_price numeric(12,2) not null check (total_price >= 0),
  deposit_amount numeric(12,2) not null default 0 check (deposit_amount >= 0),
  status booking_status not null default 'pending',
  payment_status payment_status not null default 'unpaid',
  customer_note text,
  admin_note text,
  rejection_reason text,
  cancellation_reason text,
  cancelled_by uuid references profiles(id),
  approved_by uuid references profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (return_at > pickup_at),
  check (deposit_amount <= total_price)
);
create index on bookings (user_id, created_at desc);
create index on bookings (car_id, pickup_at);
create index on bookings (status, created_at desc);
create trigger trg_bookings_updated before update on bookings for each row execute function set_updated_at();

create table maintenance_periods (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars(id),
  start_at timestamptz not null,
  end_at timestamptz not null,
  description text not null,
  status maintenance_status not null default 'scheduled',
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_at > start_at)
);
create trigger trg_maint_updated before update on maintenance_periods for each row execute function set_updated_at();

-- Unified lock table: ONE exclusion constraint covers bookings AND maintenance.
create table car_blocks (
  id uuid primary key default gen_random_uuid(),
  car_id uuid not null references cars(id),
  kind block_kind not null,
  booking_id uuid unique references bookings(id) on delete cascade,
  maintenance_id uuid unique references maintenance_periods(id) on delete cascade,
  period tstzrange not null,            -- [pickup, return + buffer)
  active boolean not null default true,
  check ((kind = 'booking' and booking_id is not null and maintenance_id is null)
      or (kind = 'maintenance' and maintenance_id is not null and booking_id is null)),
  check (not isempty(period)),
  constraint car_blocks_no_overlap
    exclude using gist (car_id with =, period with &&) where (active)
);

create table booking_status_history (
  id bigint generated always as identity primary key,
  booking_id uuid not null references bookings(id) on delete cascade,
  from_status booking_status,
  to_status booking_status not null,
  changed_by uuid references profiles(id),
  reason text,
  created_at timestamptz not null default now()
);
create index on booking_status_history (booking_id, created_at);

create table booking_revisions (
  id bigint generated always as identity primary key,
  booking_id uuid not null references bookings(id) on delete cascade,
  changed_by uuid references profiles(id),
  old_data jsonb not null,
  new_data jsonb not null,
  reason text not null,
  created_at timestamptz not null default now()
);

-- ───────────── Payments ─────────────
create table payments (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  kind payment_kind not null default 'payment',
  amount numeric(12,2) not null check (amount > 0),
  method payment_method not null,
  paid_at timestamptz not null,
  review review_status not null default 'pending',
  slip_path text,
  note text,
  submitted_by_customer boolean not null default false,
  recorded_by uuid references profiles(id),
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on payments (booking_id);
create trigger trg_payments_updated before update on payments for each row execute function set_updated_at();

create table payment_history (
  id bigint generated always as identity primary key,
  payment_id uuid not null references payments(id),
  action text not null,
  old_data jsonb,
  new_data jsonb,
  reason text,
  changed_by uuid references profiles(id),
  created_at timestamptz not null default now()
);

-- ───────────── Notifications ─────────────
create table notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type text not null,                      -- i18n key suffix, e.g. booking_approved
  payload jsonb not null default '{}',     -- params for translation, never PII of others
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notifications (user_id, created_at desc);
create index on notifications (user_id) where read_at is null;

create table notification_logs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid references notifications(id) on delete set null,
  channel text not null check (channel in ('email','line')),
  recipient_user_id uuid references profiles(id) on delete set null,
  template text not null,
  idempotency_key text not null unique,    -- prevents duplicate sends on retry
  status text not null default 'queued' check (status in ('queued','sending','sent','failed')),
  attempts int not null default 0,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on notification_logs (status, created_at);

-- ───────────── Documents & inspections ─────────────
create table customer_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  type document_type not null,
  storage_path text not null,
  mime_type text not null check (mime_type in ('image/jpeg','image/png','application/pdf')),
  size_bytes int not null check (size_bytes > 0 and size_bytes <= 10485760),
  status document_status not null default 'pending',
  reviewed_by uuid references profiles(id),
  reviewed_at timestamptz,
  review_note text,
  created_at timestamptz not null default now()
);
create index on customer_documents (user_id);

create table rental_inspections (
  id uuid primary key default gen_random_uuid(),
  booking_id uuid not null references bookings(id),
  type inspection_type not null,
  mileage int check (mileage >= 0),
  fuel_level text,
  notes text,
  inspected_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  unique (booking_id, type)
);
create table rental_inspection_images (
  id uuid primary key default gen_random_uuid(),
  inspection_id uuid not null references rental_inspections(id) on delete cascade,
  storage_path text not null,
  created_at timestamptz not null default now()
);

-- ───────────── Audit (append-only) ─────────────
create table admin_activity_logs (
  id bigint generated always as identity primary key,
  user_id uuid references profiles(id),
  role_key text,
  action text not null,
  entity_type text not null,
  entity_id text,
  old_value jsonb,
  new_value jsonb,
  reason text,
  ip_address inet,
  created_at timestamptz not null default now()
);
create index on admin_activity_logs (entity_type, entity_id);
create index on admin_activity_logs (user_id, created_at desc);

create function forbid_mutation() returns trigger language plpgsql as $$
begin raise exception '% is append-only', tg_table_name using errcode = 'HC403'; end $$;

create trigger trg_audit_immutable before update or delete on admin_activity_logs
  for each row execute function forbid_mutation();
create trigger trg_status_hist_immutable before update or delete on booking_status_history
  for each row execute function forbid_mutation();
create trigger trg_revisions_immutable before update or delete on booking_revisions
  for each row execute function forbid_mutation();
create trigger trg_payment_hist_immutable before update or delete on payment_history
  for each row execute function forbid_mutation();
create trigger trg_payments_no_delete before delete on payments
  for each row execute function forbid_mutation();

-- ───────────── Reference data (needed in production, NOT dev seed) ─────────────
insert into roles(key,name_th,name_en) values
 ('super_admin','ผู้ดูแลสูงสุด','Super Admin'),
 ('admin','ผู้ดูแลระบบ','Admin'),
 ('staff','พนักงาน','Staff'),
 ('customer','ลูกค้า','Customer');

insert into permissions(key) values
 ('car.view'),('car.manage'),('pricing.manage'),
 ('booking.view'),('booking.edit'),('booking.approve'),('booking.cancel'),('booking.handover'),
 ('customer.view'),('customer.edit'),('document.review'),
 ('payment.view'),('payment.record'),('payment.review'),('payment.refund'),
 ('maintenance.view'),('maintenance.manage'),('calendar.view'),
 ('report.view'),('audit.view'),('notification.manage'),('chat.manage'),('content.manage'),
 ('staff.manage'),('settings.manage');

-- super_admin gets everything (also hard-wired in has_permission)
insert into role_permissions select 'super_admin', key from permissions;
-- admin: everything except staff/settings/audit (grant individually via overrides)
insert into role_permissions select 'admin', key from permissions
  where key not in ('staff.manage','settings.manage','audit.view');
insert into role_permissions(role_key, permission_key) values
 ('staff','car.view'),('staff','booking.view'),('staff','booking.handover'),
 ('staff','customer.view'),('staff','document.review'),
 ('staff','payment.view'),('staff','payment.record'),
 ('staff','maintenance.view'),('staff','calendar.view'),('staff','chat.manage');

insert into system_settings(key,value,description) values
 ('booking.buffer_minutes','120','Default cleaning buffer between rentals (minutes)'),
 ('booking.deposit_percent','30','Deposit as % of total price'),
 ('booking.customer_cancel_hours_before','24','Customers may self-cancel only if pickup is at least N hours away'),
 ('booking.min_lead_minutes','60','Minimum minutes between now and pickup'),
 ('booking.pending_expiry_enabled','false','Auto-expire pending bookings (off by default)'),
 ('booking.pending_expiry_hours','48','Hours before pending expires, if enabled');

insert into car_categories(slug,name_th,name_en,sort_order) values
 ('economy','ประหยัด','Economy',1),('sedan','ซีดาน','Sedan',2),('suv','เอสยูวี','SUV',3),
 ('mpv','เอ็มพีวี','MPV',4),('luxury','หรูหรา','Luxury',5),('pickup','กระบะ','Pickup',6),('van','รถตู้','Van',7);
