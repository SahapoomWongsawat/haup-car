import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError, type ActionResult } from '@/lib/errors';

export const CUSTOMER_PAGE_SIZE = 20;
export type AdminCustomer = {
  id: string; first_name: string; last_name: string; phone: string | null; email: string; email_verified: boolean; is_active: boolean;
  created_at: string; bookings_count: number; open_bookings: number; last_booking_at: string | null; total_paid: number | null; total_count: number;
};
const map = (r: Record<string, unknown>): AdminCustomer => ({
  ...(r as unknown as AdminCustomer), bookings_count: Number(r.bookings_count), open_bookings: Number(r.open_bookings), total_count: Number(r.total_count),
  total_paid: r.total_paid === null || r.total_paid === undefined ? null : Number(r.total_paid), // null = caller lacks payment.view
});

export async function listCustomers(opts: { q?: string; page: number }) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_customers', { p_search: opts.q ?? null, p_limit: CUSTOMER_PAGE_SIZE, p_offset: (opts.page - 1) * CUSTOMER_PAGE_SIZE });
  if (error) throw new Error(mapDbError(error));
  const rows = ((data ?? []) as Record<string, unknown>[]).map(map);
  const total = rows[0]?.total_count ?? 0;
  return { rows, total, pages: Math.max(1, Math.ceil(total / CUSTOMER_PAGE_SIZE)) };
}

export async function getCustomer(id: string): Promise<AdminCustomer | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_list_customers', { p_id: id, p_limit: 1, p_offset: 0 });
  if (error) throw new Error(mapDbError(error));
  const row = ((data ?? []) as Record<string, unknown>[])[0];
  return row ? map(row) : null;
}

export async function updateCustomer(id: string, v: { firstName: string; lastName: string; phone: string; reason: string }): Promise<ActionResult> {
  const supabase = await createClient();
  const { error } = await supabase.rpc('admin_update_customer', { p_id: id, p_first_name: v.firstName, p_last_name: v.lastName, p_phone: v.phone || null, p_reason: v.reason });
  return error ? { ok: false, error: mapDbError(error) } : { ok: true, data: undefined };
}
