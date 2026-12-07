import { addDaysToDate, bangkokDateString, bangkokToUtcIso } from '@/lib/utils/datetime';

export const DASHBOARD_RANGES = ['today', 'week', 'month', 'year', 'custom'] as const;
export type DashboardRangeKey = (typeof DASHBOARD_RANGES)[number];
export type DashboardRange = { key: DashboardRangeKey; from: string; to: string; fromDate: string; toDate: string };

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay(); // 0 = Sunday
const MAX_DAYS = 366;

/**
 * Dashboard period in Bangkok calendar days. `fromDate`/`toDate` are inclusive labels; `from`/`to` are the UTC instants
 * the SQL uses ([from, to)). Weeks start on Monday. Bad/over-long custom input falls back to the current month.
 */
export function resolveDashboardRange(raw: Raw, nowMs: number): DashboardRange {
  const today = bangkokDateString(nowMs);
  const asked = first(raw.range);
  const key: DashboardRangeKey = (DASHBOARD_RANGES as readonly string[]).includes(asked ?? '') ? (asked as DashboardRangeKey) : 'month';
  const [y, m] = today.split('-') as [string, string];
  let start = `${y}-${m}-01`; let endIncl = addDaysToDate(`${y}-${m}-01`, 0);
  const monthEnd = (ym: string) => { const [yy, mm] = ym.split('-').map(Number) as [number, number]; return addDaysToDate(`${mm === 12 ? yy + 1 : yy}-${String(mm === 12 ? 1 : mm + 1).padStart(2, '0')}-01`, -1); };
  endIncl = monthEnd(`${y}-${m}`);
  if (key === 'today') { start = today; endIncl = today; }
  else if (key === 'week') { start = addDaysToDate(today, -((dow(today) + 6) % 7)); endIncl = addDaysToDate(start, 6); }
  else if (key === 'year') { start = `${y}-01-01`; endIncl = `${y}-12-31`; }
  else if (key === 'custom') {
    const f = first(raw.from); const t = first(raw.to);
    if (isDate(f) && isDate(t)) {
      const [a, b] = f <= t ? [f, t] : [t, f];
      const days = (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000 + 1;
      if (days <= MAX_DAYS) { start = a; endIncl = b; }
      else return resolveDashboardRange({}, nowMs);
    } else return resolveDashboardRange({}, nowMs);
  }
  return { key, fromDate: start, toDate: endIncl, from: bangkokToUtcIso(start, '00:00'), to: bangkokToUtcIso(addDaysToDate(endIncl, 1), '00:00') };
}

export type DashboardData = {
  granularity: 'day' | 'month'; can_see_money: boolean;
  cars: { total: number; available: number; unavailable: number };
  bookings: { total: number; pending: number; approved: number; rejected: number; cancelled: number; completed: number };
  pending_all_time: number;
  customers: { total: number; new: number };
  utilization_pct: number;
  money: { received: number; booked: number; outstanding: number } | null;
  series: { label: string; bookings: number; revenue: number | null }[];
  categories: { slug: string; name_th: string; name_en: string; count: number }[];
  top_cars: { id: string; name: string; count: number }[];
};
