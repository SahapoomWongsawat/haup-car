-- HAUP CAR :: promotions, reviews, contact settings seed

create table promotions (
  id uuid primary key default gen_random_uuid(),
  title_th text not null,
  title_en text not null,
  description_th text,
  description_en text,
  image_path text,
  link_url text check (link_url is null or link_url ~ '^(/($|[^/\\])|https://)'),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (starts_at is null or ends_at is null or ends_at > starts_at)
);
create index on promotions (sort_order) where is_active;
create trigger trg_promotions_updated before update on promotions
  for each row execute function set_updated_at();

create table reviews (
  id uuid primary key default gen_random_uuid(),
  display_name text not null check (char_length(display_name) between 1 and 100),
  rating int not null check (rating between 1 and 5),
  body_th text,
  body_en text,
  car_id uuid references cars(id) on delete set null,
  is_published boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (coalesce(body_th, '') <> '' or coalesce(body_en, '') <> '')
);
create index on reviews (sort_order) where is_published;
create trigger trg_reviews_updated before update on reviews
  for each row execute function set_updated_at();

-- RLS (new tables get Supabase default grants, so reset them first)
alter table promotions enable row level security;
alter table reviews enable row level security;
revoke all on promotions, reviews from anon, authenticated;
grant select on promotions, reviews to anon, authenticated;
grant insert, update, delete on promotions, reviews to authenticated;

create policy promotions_read on promotions for select using (
  has_permission('content.manage')
  or (is_active and (starts_at is null or starts_at <= now()) and (ends_at is null or ends_at > now())));
create policy promotions_write on promotions for all to authenticated
  using (has_permission('content.manage')) with check (has_permission('content.manage'));

create policy reviews_read on reviews for select using (is_published or has_permission('content.manage'));
create policy reviews_write on reviews for all to authenticated
  using (has_permission('content.manage')) with check (has_permission('content.manage'));

-- Contact info: placeholders only. Fill real values in Studio or the admin UI later.
insert into website_settings(key, value, is_public) values
  ('contact', jsonb_build_object('phone','','email','','line_id','','address_th','','address_en','',
                                 'hours_th','','hours_en','','map_url',''), true)
on conflict (key) do nothing;

-- Defence in depth: contact_messages is written only from the server (service role)
revoke all on contact_messages from anon, authenticated;