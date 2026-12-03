import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import type { Block } from '@/lib/calendar';

export type Category = { id: string; slug: string; name_th: string; name_en: string };
export type PublicCar = {
  id: string; brand: string; model: string; name: string; year: number; category_id: string;
  transmission: 'auto' | 'manual'; fuel_type: string; seats: number; color: string | null; daily_price: number;
  description_th: string | null; description_en: string | null;
  features_th: string[]; features_en: string[]; conditions_th: string | null; conditions_en: string | null;
};
export type Quote = {
  available: boolean; reason: string | null; days: number | null; pricePerDay: number;
  total: number | null; deposit: number | null; bufferMinutes: number | null;
};
export type CarFilters = { q?: string; transmission?: 'auto' | 'manual'; fuel?: string; seats?: number; minPrice?: number; maxPrice?: number };

const CAR_COLUMNS = 'id,brand,model,name,year,category_id,transmission,fuel_type,seats,color,daily_price,description_th,description_en,features_th,features_en,conditions_th,conditions_en';

export const storageUrl = (path: string) => `${getPublicEnv().NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/car-images/${path}`;

/** Keep letters (any language), digits, spaces and hyphens only: safe to embed in a PostgREST .or() filter. */
const safeTerm = (s: string) => s.replace(/[^\p{L}\p{N}\s-]/gu, ' ').replace(/\s+/g, ' ').trim();

function matches(c: PublicCar, f: CarFilters): boolean {
  if (f.transmission && c.transmission !== f.transmission) return false;
  if (f.fuel && c.fuel_type !== f.fuel) return false;
  if (f.seats !== undefined && c.seats < f.seats) return false;
  const price = Number(c.daily_price);
  if (f.minPrice !== undefined && price < f.minPrice) return false;
  if (f.maxPrice !== undefined && price > f.maxPrice) return false;
  if (f.q) {
    const term = safeTerm(f.q).toLowerCase();
    if (term && !`${c.name} ${c.brand} ${c.model}`.toLowerCase().includes(term)) return false;
  }
  return true;
}

export async function getCategories(): Promise<Category[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('car_categories').select('id,slug,name_th,name_en').eq('is_active', true).order('sort_order');
  if (error) throw new Error('DB_ERROR');
  return (data ?? []) as Category[];
}

/**
 * Listing with filters + pagination.
 * - With a period: availability comes from the search_available_cars RPC (Pending/Approved/Maintenance/buffer are
 *   decided in the database); filters and paging are applied to that already-available set.
 * - Without a period: filters, ordering and paging run in SQL against the public_cars view.
 */
export async function listCarsPaged(opts: {
  pickupAt?: string; returnAt?: string; categorySlug?: string; filters?: CarFilters;
  page?: number; pageSize?: number; newestFirst?: boolean;
}): Promise<{ items: PublicCar[]; total: number }> {
  const supabase = await createClient();
  const f = opts.filters ?? {};
  const size = Math.min(Math.max(opts.pageSize ?? 12, 1), 100);
  const page = Math.max(opts.page ?? 1, 1);
  const from = (page - 1) * size;

  if (opts.pickupAt && opts.returnAt) {
    const { data, error } = await supabase.rpc('search_available_cars', { p_pickup: opts.pickupAt, p_return: opts.returnAt, p_category_slug: opts.categorySlug ?? null });
    if (error) throw new Error('DB_ERROR');
    const all = ((data ?? []) as PublicCar[]).filter((c) => matches(c, f)).sort((a, b) => Number(a.daily_price) - Number(b.daily_price) || a.id.localeCompare(b.id));
    return { items: all.slice(from, from + size), total: all.length };
  }

  let q = supabase.from('public_cars').select(CAR_COLUMNS, { count: 'exact' });
  if (opts.categorySlug) {
    const { data: cat } = await supabase.from('car_categories').select('id').eq('slug', opts.categorySlug).maybeSingle();
    if (!cat) return { items: [], total: 0 };
    q = q.eq('category_id', (cat as { id: string }).id);
  }
  if (f.transmission) q = q.eq('transmission', f.transmission);
  if (f.fuel) q = q.eq('fuel_type', f.fuel);
  if (f.seats !== undefined) q = q.gte('seats', f.seats);
  if (f.minPrice !== undefined) q = q.gte('daily_price', f.minPrice);
  if (f.maxPrice !== undefined) q = q.lte('daily_price', f.maxPrice);
  const term = f.q ? safeTerm(f.q) : '';
  if (term) q = q.or(`name.ilike.%${term}%,brand.ilike.%${term}%,model.ilike.%${term}%`);
  q = opts.newestFirst ? q.order('created_at', { ascending: false }) : q.order('daily_price');
  const { data, error, count } = await q.order('id').range(from, from + size - 1);
  if (error) {
    if (error.code === 'PGRST103') return { items: [], total: 0 }; // page beyond the last one
    throw new Error('DB_ERROR');
  }
  return { items: (data ?? []) as unknown as PublicCar[], total: count ?? 0 };
}

/** Backwards-compatible: first N cars (used by the homepage sections). */
export async function listCars(opts: { pickupAt?: string; returnAt?: string; categorySlug?: string; limit?: number; newestFirst?: boolean }): Promise<PublicCar[]> {
  const { limit, ...rest } = opts;
  return (await listCarsPaged({ ...rest, pageSize: limit ?? 100, page: 1 })).items;
}

export async function listPopularCars(limit = 6): Promise<PublicCar[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('popular_cars', { p_limit: limit });
  if (error) throw new Error('DB_ERROR');
  return (data ?? []) as unknown as PublicCar[];
}

export async function getCar(id: string): Promise<PublicCar | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('public_cars').select(CAR_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw new Error('DB_ERROR');
  return (data as unknown as PublicCar | null) ?? null;
}

/** First image (primary first, then by sort order) per car. */
export async function getPrimaryImages(carIds: string[]): Promise<Record<string, string>> {
  if (!carIds.length) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.from('car_images').select('car_id,storage_path,is_primary,sort_order').in('car_id', carIds)
    .order('is_primary', { ascending: false }).order('sort_order');
  if (error) throw new Error('DB_ERROR');
  const out: Record<string, string> = {};
  for (const r of (data ?? []) as { car_id: string; storage_path: string }[]) if (!out[r.car_id]) out[r.car_id] = storageUrl(r.storage_path);
  return out;
}

export async function getCarImages(carId: string): Promise<string[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('car_images').select('storage_path').eq('car_id', carId).order('is_primary', { ascending: false }).order('sort_order');
  if (error) throw new Error('DB_ERROR');
  return ((data ?? []) as { storage_path: string }[]).map((r) => storageUrl(r.storage_path));
}

/** Privacy-safe: time ranges + coarse kind only (see get_car_availability). */
export async function getAvailability(carId: string, fromIso: string, toIso: string): Promise<Block[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('get_car_availability', { p_car_id: carId, p_from: fromIso, p_to: toIso });
  if (error) throw new Error('DB_ERROR');
  return ((data ?? []) as { start_at: string; end_at: string; kind: Block['kind'] }[]).map((r) => ({ start: r.start_at, end: r.end_at, kind: r.kind }));
}

export async function getQuote(carId: string, pickupAt: string, returnAt: string): Promise<Quote | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('public_quote', { p_car_id: carId, p_pickup: pickupAt, p_return: returnAt });
  if (error) throw new Error('DB_ERROR');
  const r = ((data ?? []) as Record<string, unknown>[])[0];
  if (!r) return null;
  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return { available: r.out_available === true, reason: (r.out_reason as string | null) ?? null, days: n(r.out_days), pricePerDay: Number(r.out_price_per_day), total: n(r.out_total), deposit: n(r.out_deposit), bufferMinutes: n(r.out_buffer) };
}