import 'server-only';
import { createClient } from '@/lib/supabase/server';

export type Promotion = { id: string; title_th: string; title_en: string; description_th: string | null; description_en: string | null };
export type Review = { id: string; author_name: string; rating: number; comment_th: string | null; comment_en: string | null };

/** RLS only exposes active promotions inside their start/end window, so no date filtering is needed here. */
export async function listPromotions(limit = 3): Promise<Promotion[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('promotions').select('id,title_th,title_en,description_th,description_en')
    .order('sort_order').order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error('DB_ERROR');
  return (data ?? []) as Promotion[];
}

/** RLS only exposes published reviews. */
export async function listReviews(limit = 3): Promise<Review[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from('reviews').select('id,author_name,rating,comment_th,comment_en')
    .order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error('DB_ERROR');
  return (data ?? []) as Review[];
}
export type ContactInfo = {
  phone: string | null;
  email: string | null;
  line: string | null;
  address_th: string | null;
  address_en: string | null;
  hours_th: string | null;
  hours_en: string | null;
};

export async function getContactInfo(): Promise<ContactInfo> {
  // TODO: read from website_settings once the schema is confirmed
  return { phone: null, email: null, line: null, address_th: null, address_en: null, hours_th: null, hours_en: null };
}