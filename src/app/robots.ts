import type { MetadataRoute } from 'next';
import { routing } from '@/i18n/routing';

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '');
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: [
        ...routing.locales.flatMap((l) => [`/${l}/admin`, `/${l}/booking-confirmation`, `/${l}/bookings`, `/${l}/profile`]),
        '/api/',
        '/auth/',
      ] }],
    sitemap: base ? `${base}/sitemap.xml` : undefined,
  };
}
