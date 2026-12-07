import { addDaysToDate, bangkokDateString, bangkokToUtcIso } from '@/lib/utils/datetime';

export const CALENDAR_VIEWS = ['day', 'week', 'month'] as const;
export type CalendarView = (typeof CALENDAR_VIEWS)[number];
export const CALENDAR_STATUS_FILTERS = ['all', 'pending', 'approved', 'maintenance', 'cancelled'] as const;
export type CalendarStatusFilter = (typeof CALENDAR_STATUS_FILTERS)[number];

export type CalendarRange = {
  view: CalendarView; anchor: string; fromDate: string; toDate: string; // [fromDate, toDate) in Bangkok days
  days: string[]; from: string; to: string; // UTC instants of the window [from, to)
  prev: string; next: string; today: string; // anchors for navigation
};
type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const isDate = (v: string | undefined): v is string => !!v && /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().startsWith(v);
const dow = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const addMonths = (d: string, n: number) => { const [y, m] = d.split('-').map(Number) as [number, number]; const t = y * 12 + (m - 1) + n; return `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}-01`; };

/** Calendar window in Bangkok days. Weeks start Monday. Bad `view`/`date` fall back to month/today (URL is untrusted). */
export function resolveCalendarRange(raw: Raw, nowMs: number): CalendarRange {
  const today = bangkokDateString(nowMs);
  const v = first(raw.view);
  const view: CalendarView = (CALENDAR_VIEWS as readonly string[]).includes(v ?? '') ? (v as CalendarView) : 'month';
  const d = first(raw.date);
  const anchor = isDate(d) && d >= '2000-01-01' && d <= '2100-12-31' ? d : today;
  let fromDate: string, toDate: string, prev: string, next: string;
  if (view === 'day') { fromDate = anchor; toDate = addDaysToDate(anchor, 1); prev = addDaysToDate(anchor, -1); next = addDaysToDate(anchor, 1); }
  else if (view === 'week') { fromDate = addDaysToDate(anchor, -((dow(anchor) + 6) % 7)); toDate = addDaysToDate(fromDate, 7); prev = addDaysToDate(anchor, -7); next = addDaysToDate(anchor, 7); }
  else { fromDate = `${anchor.slice(0, 7)}-01`; toDate = addMonths(fromDate, 1); prev = addMonths(fromDate, -1); next = toDate; }
  const days: string[] = [];
  for (let x = fromDate; x < toDate; x = addDaysToDate(x, 1)) days.push(x);
  return { view, anchor, fromDate, toDate, days, from: bangkokToUtcIso(fromDate, '00:00'), to: bangkokToUtcIso(toDate, '00:00'), prev, next, today };
}

/** Position of an event inside the window, as percentages. Returns null if it does not overlap. Clipped to the window. */
export function layoutEvent(startIso: string, endIso: string, windowFromIso: string, windowToIso: string): { left: number; width: number; clippedStart: boolean; clippedEnd: boolean } | null {
  const ws = Date.parse(windowFromIso), we = Date.parse(windowToIso), s = Date.parse(startIso), e = Date.parse(endIso);
  if (!(we > ws) || !(e > s) || e <= ws || s >= we) return null;
  const cs = Math.max(s, ws), ce = Math.min(e, we), span = we - ws;
  return { left: ((cs - ws) / span) * 100, width: ((ce - cs) / span) * 100, clippedStart: s < ws, clippedEnd: e > we };
}

export type CalendarEvent = {
  key: string; carId: string; kind: 'pending' | 'approved' | 'maintenance' | 'cancelled'; bookingId: string | null;
  bookingNumber: string | null; customerName: string | null; startAt: string; endAt: string; note: string | null;
};
/** Does this event pass the status filter? ('all' = everything currently holding the calendar; cancelled only when asked for). */
export function eventMatchesFilter(e: CalendarEvent, f: CalendarStatusFilter): boolean {
  if (f === 'all') return e.kind !== 'cancelled';
  return e.kind === f;
}

export type CalendarFilters = { car?: string; category?: string; status: CalendarStatusFilter; event?: string };
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function parseCalendarFilters(raw: Raw): CalendarFilters {
  const car = first(raw.car), category = first(raw.category), status = first(raw.status), event = first(raw.event);
  return {
    car: car && uuidRe.test(car) ? car : undefined,
    category: category && uuidRe.test(category) ? category : undefined,
    status: (CALENDAR_STATUS_FILTERS as readonly string[]).includes(status ?? '') ? (status as CalendarStatusFilter) : 'all',
    event: event && uuidRe.test(event) ? event : undefined,
  };
}
/** Canonical query string so navigation links and post-action redirects keep the same view/filters. */
export function calendarQueryString(r: { view: CalendarView; anchor: string }, f: CalendarFilters, over: { view?: CalendarView; date?: string; event?: string | null } = {}): string {
  const p = new URLSearchParams();
  p.set('view', over.view ?? r.view); p.set('date', over.date ?? r.anchor);
  if (f.car) p.set('car', f.car); if (f.category) p.set('category', f.category); if (f.status !== 'all') p.set('status', f.status);
  const ev = over.event === undefined ? f.event : over.event; if (ev) p.set('event', ev);
  return p.toString();
}
