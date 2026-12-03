import type { MetadataRoute } from 'next';
import { createClient } from '@supabase/supabase-js';
import { routing } from '@/i18n/routing';

export const dynamic = 'force-dynamic';
const PAGES = ['', '/cars', '/about', '/faq', '/contact', '/terms', '/privacy'];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  if (!base) return [];
  const urls: MetadataRoute.Sitemap = [];
  const add = (path: string) => {
    for (const l of routing.locales) {
      urls.push({ url: `${base}/${l}${path}`, alternates: { languages: Object.fromEntries(routing.locales.map((x) => [x, `${base}/${x}${path}`])) } });
    }
  };
  PAGES.forEach(add);
  try {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL; const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      const { data } = await createClient(url, key, { auth: { persistSession: false } }).from('public_cars').select('id');
      (data ?? []).forEach((c: { id: string }) => add(`/cars/${c.id}`));
    }
  } catch { /* sitemap still lists static pages */ }
  return urls;
}
