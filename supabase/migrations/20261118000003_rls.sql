-- HAUP CAR :: 0003 Row Level Security
-- Rule: every table has RLS ON. Clients never write bookings/payments/notifications directly; they call RPCs.
-- Service role bypasses RLS and must only be used from server-only code.

do $$
declare t text;
begin
  for t in select tablename from pg_tables where schemaname = 'public' loop
    execute format('alter table %I enable row level security', t);
  end loop;
end $$;

-- Start from zero table privileges for client roles, then grant only what policies need.
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Views (owner-rights views: expose only safe columns / own rows)
grant select on public_cars to anon, authenticated;
grant select on my_booking_cars to authenticated;

-- ───────────── Reference / public ─────────────
grant select on roles, permissions, role_permissions to authenticated;
create policy roles_read on roles for select to authenticated using (true);
create policy permissions_read on permissions for select to authenticated using (true);
create policy role_permissions_read on role_permissions for select to authenticated using (true);

grant select on car_categories to anon, authenticated;
create policy categories_public on car_categories for select using (is_active or has_permission('car.view'));
grant insert, update on car_categories to authenticated;
create policy categories_ins on car_categories for insert to authenticated with check (has_permission('car.manage'));
create policy categories_upd on car_categories for update to authenticated using (has_permission('car.manage')) with check (has_permission('car.manage'));

grant select on website_settings to anon, authenticated;
create policy website_public on website_settings for select using (is_public or has_permission('content.manage'));
grant insert, update on website_settings to authenticated;
create policy website_ins on website_settings for insert to authenticated with check (has_permission('content.manage'));
create policy website_upd on website_settings for update to authenticated using (has_permission('content.manage')) with check (has_permission('content.manage'));

grant select, insert, update on system_settings to authenticated;
create policy system_settings_sel on system_settings for select to authenticated using (has_permission('settings.manage'));
create policy system_settings_ins on system_settings for insert to authenticated with check (has_permission('settings.manage'));
create policy system_settings_upd on system_settings for update to authenticated using (has_permission('settings.manage')) with check (has_permission('settings.manage'));

-- ───────────── Profiles / roles ─────────────
grant select on profiles to authenticated;
grant update (first_name, last_name, phone, locale) on profiles to authenticated;   -- column-level: cannot touch is_active/id
create policy profiles_sel on profiles for select to authenticated using (id = auth.uid() or has_permission('customer.view'));
create policy profiles_upd_own on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

grant select, insert, update, delete on user_roles to authenticated;
create policy user_roles_sel on user_roles for select to authenticated using (user_id = auth.uid() or has_permission('staff.manage'));
create policy user_roles_ins on user_roles for insert to authenticated with check (has_permission('staff.manage') and user_id <> auth.uid());
create policy user_roles_upd on user_roles for update to authenticated using (has_permission('staff.manage') and user_id <> auth.uid()) with check (has_permission('staff.manage') and user_id <> auth.uid());
create policy user_roles_del on user_roles for delete to authenticated using (has_permission('staff.manage') and user_id <> auth.uid());

grant select, insert, update, delete on user_permission_overrides to authenticated;
create policy overrides_sel on user_permission_overrides for select to authenticated using (user_id = auth.uid() or has_permission('staff.manage'));
create policy overrides_write on user_permission_overrides for all to authenticated
  using (has_permission('staff.manage') and user_id <> auth.uid())
  with check (has_permission('staff.manage') and user_id <> auth.uid());

-- ───────────── Cars (public sees ONLY via public_cars view / RPC; base table needs permission) ─────────────
grant select, insert, update on cars to authenticated;                 -- no DELETE: archive via deleted_at
create policy cars_sel on cars for select to authenticated using (has_permission('car.view'));
create policy cars_ins on cars for insert to authenticated with check (has_permission('car.manage'));
create policy cars_upd on cars for update to authenticated using (has_permission('car.manage')) with check (has_permission('car.manage'));

grant select on car_images to anon, authenticated;
grant insert, update, delete on car_images to authenticated;
create policy car_images_sel on car_images for select using (is_car_public(car_id) or has_permission('car.view'));
create policy car_images_ins on car_images for insert to authenticated with check (has_permission('car.manage'));
create policy car_images_upd on car_images for update to authenticated using (has_permission('car.manage')) with check (has_permission('car.manage'));
create policy car_images_del on car_images for delete to authenticated using (has_permission('car.manage'));

grant select, insert, update, delete on pricing_rules to authenticated;
create policy pricing_sel on pricing_rules for select to authenticated using (has_permission('pricing.manage') or has_permission('car.view'));
create policy pricing_write on pricing_rules for all to authenticated using (has_permission('pricing.manage')) with check (has_permission('pricing.manage'));

-- ───────────── Bookings (read only for clients; writes via RPC) ─────────────
grant select on bookings to authenticated;
create policy bookings_sel on bookings for select to authenticated using (user_id = auth.uid() or has_permission('booking.view'));

grant select on booking_status_history, booking_revisions to authenticated;
create policy status_hist_sel on booking_status_history for select to authenticated using (owns_booking(booking_id) or has_permission('booking.view'));
-- revisions contain admin-internal edits: staff only (customers see status history + updated booking)
create policy revisions_sel on booking_revisions for select to authenticated using (has_permission('booking.view'));

-- car_blocks: no client access at all (public reads go through get_car_availability)
grant select on maintenance_periods to authenticated;
create policy maint_sel on maintenance_periods for select to authenticated using (has_permission('maintenance.view'));

-- ───────────── Payments ─────────────
grant select on payments, payment_history to authenticated;
create policy payments_sel on payments for select to authenticated using (owns_booking(booking_id) or has_permission('payment.view'));
create policy payment_hist_sel on payment_history for select to authenticated
  using (has_permission('payment.view') or exists (select 1 from payments p where p.id = payment_id and owns_booking(p.booking_id)));

-- ───────────── Notifications ─────────────
grant select on notifications to authenticated;
grant update (read_at) on notifications to authenticated;
create policy notif_sel on notifications for select to authenticated using (user_id = auth.uid());
create policy notif_upd on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on notification_logs to authenticated;
create policy notif_logs_sel on notification_logs for select to authenticated using (has_permission('notification.manage'));

-- ───────────── Documents ─────────────
grant select, insert on customer_documents to authenticated;
grant update (status, reviewed_by, reviewed_at, review_note) on customer_documents to authenticated;
create policy docs_sel on customer_documents for select to authenticated using (user_id = auth.uid() or has_permission('document.review'));
create policy docs_ins on customer_documents for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and reviewed_by is null and storage_path like auth.uid()::text || '/%');
create policy docs_upd on customer_documents for update to authenticated using (has_permission('document.review')) with check (has_permission('document.review'));

grant select, insert, update on rental_inspections to authenticated;
grant select, insert, delete on rental_inspection_images to authenticated;
create policy insp_sel on rental_inspections for select to authenticated using (owns_booking(booking_id) or has_permission('booking.handover'));
create policy insp_ins on rental_inspections for insert to authenticated with check (has_permission('booking.handover') and inspected_by = auth.uid());
create policy insp_upd on rental_inspections for update to authenticated using (has_permission('booking.handover')) with check (has_permission('booking.handover'));
create policy insp_img_sel on rental_inspection_images for select to authenticated
  using (exists (select 1 from rental_inspections i where i.id = inspection_id and (owns_booking(i.booking_id) or has_permission('booking.handover'))));
create policy insp_img_ins on rental_inspection_images for insert to authenticated with check (has_permission('booking.handover'));
create policy insp_img_del on rental_inspection_images for delete to authenticated using (has_permission('booking.handover'));

-- ───────────── Audit: read-only, permission-gated; writes only via _audit() ─────────────
grant select on admin_activity_logs to authenticated;
create policy audit_sel on admin_activity_logs for select to authenticated using (has_permission('audit.view'));

-- booking_counters, car_blocks: RLS on, no policies => inaccessible to clients.
