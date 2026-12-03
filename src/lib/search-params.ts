import { z } from 'zod';
import { addDaysToDate, bangkokDateString, bangkokToUtcIso } from '@/lib/utils/datetime';

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const slug = z.string().regex(/^[a-z][a-z-]{0,29}$/);
const transmissionSchema = z.enum(['auto', 'manual']);
const fuelSchema = z.string().regex(/^[a-z_]{1,20}$/);

export type SearchState = {
  pickupDate: string; pickupTime: string; returnDate: string; returnTime: string;
  category?: string;
  /** Set only when all four date/time fields are present and valid. */
  pickupAt?: string; returnAt?: string;
  /** 'INVALID_PERIOD' when return <= pickup. */
  error?: 'INVALID_PERIOD';
  /** true if the visitor actually supplied a period (vs. our defaults). */
  hasPeriod: boolean;
  // Listing filters (all optional, all validated server-side).
  q?: string;
  transmission?: 'auto' | 'manual';
  fuel?: string;
  seats?: number;
  minPrice?: number;
  maxPrice?: number;
  page: number;
};

type Raw = Record<string, string | string[] | undefined>;
const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/** Empty string / garbage / out-of-range -> undefined (never 0, which would silently filter everything). */
function num(v: string | string[] | undefined, min: number, max: number, int = false): number | undefined {
  const s = first(v)?.trim();
  if (!s) return undefined;
  const n = Number(s);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) return undefined;
  return n;
}

/** Defaults: pick-up tomorrow 09:00, return 3 days later 09:00 (Bangkok). */
export function defaultPeriod(nowMs: number) {
  const today = bangkokDateString(nowMs);
  return { pickupDate: addDaysToDate(today, 1), pickupTime: '09:00', returnDate: addDaysToDate(today, 4), returnTime: '09:00' };
}

export function parseSearch(raw: Raw, nowMs: number): SearchState {
  const d = defaultPeriod(nowMs);
  const pd = date.safeParse(first(raw.pickupDate)); const pt = time.safeParse(first(raw.pickupTime));
  const rd = date.safeParse(first(raw.returnDate)); const rt = time.safeParse(first(raw.returnTime));
  const cat = slug.safeParse(first(raw.category));
  const tr = transmissionSchema.safeParse(first(raw.transmission));
  const fu = fuelSchema.safeParse(first(raw.fuel));
  let minPrice = num(raw.minPrice, 0, 1_000_000); let maxPrice = num(raw.maxPrice, 0, 1_000_000);
  if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) [minPrice, maxPrice] = [maxPrice, minPrice];
  const state: SearchState = {
    pickupDate: pd.success ? pd.data : d.pickupDate, pickupTime: pt.success ? pt.data : d.pickupTime,
    returnDate: rd.success ? rd.data : d.returnDate, returnTime: rt.success ? rt.data : d.returnTime,
    category: cat.success ? cat.data : undefined, hasPeriod: false,
    q: first(raw.q)?.trim().slice(0, 60) || undefined,
    transmission: tr.success ? tr.data : undefined,
    fuel: fu.success ? fu.data : undefined,
    seats: num(raw.seats, 1, 50, true),
    minPrice, maxPrice,
    page: num(raw.page, 1, 1000, true) ?? 1,
  };
  if (pd.success && pt.success && rd.success && rt.success) {
    try {
      const a = bangkokToUtcIso(pd.data, pt.data); const b = bangkokToUtcIso(rd.data, rt.data);
      if (new Date(b) > new Date(a)) { state.pickupAt = a; state.returnAt = b; state.hasPeriod = true; }
      else state.error = 'INVALID_PERIOD';
    } catch { state.error = 'INVALID_PERIOD'; }
  }
  return state;
}

/** Query string that carries the chosen period/category between pages (never includes anything private). */
export function searchQuery(s: SearchState, opts: { includeCategory?: boolean } = {}): Record<string, string> {
  const q: Record<string, string> = {};
  if (s.hasPeriod) Object.assign(q, { pickupDate: s.pickupDate, pickupTime: s.pickupTime, returnDate: s.returnDate, returnTime: s.returnTime });
  if (opts.includeCategory && s.category) q.category = s.category;
  return q;
}

/** Everything the listing page needs to rebuild its own URL (period + category + filters, without `page`). */
export function listingQuery(s: SearchState): Record<string, string> {
  const q = searchQuery(s, { includeCategory: true });
  if (s.q) q.q = s.q;
  if (s.transmission) q.transmission = s.transmission;
  if (s.fuel) q.fuel = s.fuel;
  if (s.seats !== undefined) q.seats = String(s.seats);
  if (s.minPrice !== undefined) q.minPrice = String(s.minPrice);
  if (s.maxPrice !== undefined) q.maxPrice = String(s.maxPrice);
  return q;
}