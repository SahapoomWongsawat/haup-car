import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { mapDbError } from '@/lib/errors';
import type { DashboardData } from '@/lib/dashboard-range';

export async function getDashboard(fromIso: string, toIso: string): Promise<DashboardData> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_dashboard', { p_from: fromIso, p_to: toIso });
  if (error) throw new Error(mapDbError(error));
  return data as DashboardData;
}
