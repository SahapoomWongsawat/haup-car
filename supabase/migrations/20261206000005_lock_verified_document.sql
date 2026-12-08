-- Verified identity records are immutable to customers; replacements require a staff-side process.
create or replace function block_duplicate_pending_customer_document() returns trigger
language plpgsql security definer set search_path=public as $$
declare v_lock_key bigint;
begin
  v_lock_key := hashtextextended(new.user_id::text || ':' || new.type::text || ':' || new.side, 0);
  perform pg_advisory_xact_lock(v_lock_key);
  if exists (
    select 1 from customer_documents
    where user_id=new.user_id and type=new.type and side=new.side and status='pending'
  ) then
    raise exception 'DOCUMENT_ALREADY_PENDING' using errcode='HC409';
  end if;
  if auth.uid()=new.user_id and exists (
    select 1 from customer_documents
    where user_id=new.user_id and type=new.type and side=new.side and status='approved'
  ) then
    raise exception 'DOCUMENT_LOCKED_AFTER_VERIFICATION' using errcode='HC409';
  end if;
  return new;
end $$;
