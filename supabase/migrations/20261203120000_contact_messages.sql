create table public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  email text not null check (char_length(email) between 3 and 254),
  phone text check (phone is null or char_length(phone) <= 30),
  message text not null check (char_length(message) between 10 and 2000),
  locale text not null default 'th' check (locale in ('th','en')),
  ip_hash text,
  status text not null default 'new' check (status in ('new','read','archived')),
  created_at timestamptz not null default now()
);
create index contact_messages_ip_idx on public.contact_messages (ip_hash, created_at desc);

alter table public.contact_messages enable row level security;
revoke all on public.contact_messages from anon, authenticated; -- no direct access, no public policies

create or replace function public.submit_contact_message(
  p_name text, p_email text, p_phone text, p_message text, p_locale text, p_ip_hash text
) returns uuid language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if p_ip_hash is not null and (
    select count(*) from public.contact_messages
    where ip_hash = p_ip_hash and created_at > now() - interval '10 minutes'
  ) >= 3 then
    raise exception 'RATE_LIMITED';
  end if;
  insert into public.contact_messages (name, email, phone, message, locale, ip_hash)
  values (p_name, p_email, nullif(p_phone, ''), p_message, p_locale, p_ip_hash)
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.submit_contact_message(text,text,text,text,text,text) from public;
grant execute on function public.submit_contact_message(text,text,text,text,text,text) to anon, authenticated;