import { getTranslations } from 'next-intl/server';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';

/** Compact page list: 1 … 4 5 6 … 20 */
function pageList(page: number, pages: number): (number | 'gap')[] {
  const keep = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  const out: (number | 'gap')[] = [];
  let prev = 0;
  for (const n of [...keep].sort((a, b) => a - b)) {
    if (n - prev > 1) out.push('gap');
    out.push(n);
    prev = n;
  }
  return out;
}

export async function Pagination({ locale, page, pages, query, pathname = '/cars' }: { locale: string; page: number; pages: number; query: Record<string, string>; pathname?: '/cars' | '/bookings' | '/notifications' | '/admin/bookings' | '/admin/customers' }) {
  if (pages <= 1) return null;
  const t = await getTranslations({ locale, namespace: 'cars' });
  const href = (n: number) => ({ pathname, query: n > 1 ? { ...query, page: String(n) } : query });
  const box = 'grid size-10 place-items-center rounded-xl border text-sm font-semibold transition-all duration-200';
  const idle = 'border-brand-primary/15 bg-white text-brand-primary hover:-translate-y-0.5 hover:border-brand-secondary/40 hover:bg-brand-light';
  return (
    <nav aria-label={t('pagination')} className="mt-10 flex flex-col items-center gap-3">
      <ul className="flex flex-wrap items-center justify-center gap-2">
        <li>
          {page > 1 ? <Link href={href(page - 1)} rel="prev" aria-label={t('prevPage')} className={`${box} ${idle}`}><ChevronLeft className="size-4" aria-hidden /></Link>
            : <span className={`${box} cursor-not-allowed border-transparent text-ink/25`} aria-hidden><ChevronLeft className="size-4" /></span>}
        </li>
        {pageList(page, pages).map((n, i) => (
          <li key={`${n}-${i}`}>
            {n === 'gap' ? <span className="px-1 text-ink/40" aria-hidden>…</span> : (
              <Link href={href(n)} aria-label={t('goToPage', { page: n })} aria-current={n === page ? 'page' : undefined}
                className={`${box} ${n === page ? 'border-brand-primary bg-brand-primary text-white shadow-md shadow-brand-primary/25' : idle}`}>{n}</Link>
            )}
          </li>
        ))}
        <li>
          {page < pages ? <Link href={href(page + 1)} rel="next" aria-label={t('nextPage')} className={`${box} ${idle}`}><ChevronRight className="size-4" aria-hidden /></Link>
            : <span className={`${box} cursor-not-allowed border-transparent text-ink/25`} aria-hidden><ChevronRight className="size-4" /></span>}
        </li>
      </ul>
      <p className="text-xs text-ink/55">{t('pageOf', { page, pages })}</p>
    </nav>
  );
}
