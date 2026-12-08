-- Document review queue exposes only the customer identity and document metadata needed by reviewers.
create or replace function admin_list_customer_documents()
returns table (
  id uuid,
  user_id uuid,
  customer_name text,
  customer_email text,
  type document_type,
  side text,
  status document_status,
  expiry_date date,
  created_at timestamptz,
  review_note text,
  storage_path text,
  reviewed_at timestamptz,
  reviewer_name text
)
language plpgsql security definer set search_path = public as $$
begin
  perform _require('document.review');
  return query
  select d.id, d.user_id,
    nullif(trim(concat_ws(' ', nullif(p.first_name,''), nullif(p.last_name,''))), ''),
    u.email::text,
    d.type, d.side, d.status, d.expiry_date, d.created_at, d.review_note, d.storage_path,
    d.reviewed_at,
    nullif(trim(concat_ws(' ', nullif(r.first_name,''), nullif(r.last_name,''))), '')
  from customer_documents d
  join profiles p on p.id=d.user_id
  join auth.users u on u.id=d.user_id
  left join profiles r on r.id=d.reviewed_by
  order by d.created_at desc
  limit 200;
end $$;
revoke all on function admin_list_customer_documents() from public, anon;
grant execute on function admin_list_customer_documents() to authenticated;
