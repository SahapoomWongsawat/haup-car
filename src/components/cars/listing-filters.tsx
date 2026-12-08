import { getTranslations } from 'next-intl/server';
import { RotateCcw, Search, SlidersHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inputClass, SelectField } from '@/components/forms/field';
import { Link } from '@/i18n/navigation';
import { categoryName, asLocale } from '@/lib/car-format';
import { listingQuery, searchQuery, type SearchState } from '@/lib/search-params';
import type { Category } from '@/services/car.service';

const FUELS = ['petrol', 'diesel', 'hybrid', 'ev', 'lpg'] as const;
const SEATS = [2, 4, 5, 7, 9];

/** Car-type chips (plain links, work without JavaScript). Sit directly above the results. */
export async function CategoryChips({ locale, state, categories }: { locale: string; state: SearchState; categories: Category[] }) {
  const t = await getTranslations({ locale, namespace: 'cars' });
  const l = asLocale(locale);
  const base = listingQuery(state);
  const chip = (active: boolean) =>
    `shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition-colors ${active ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-primary/15 bg-white text-brand-primary hover:border-brand-secondary/40 hover:bg-brand-light'}`;
  const withCategory = (slug?: string) => {
    const q = { ...base };
    delete q.category;
    if (slug) q.category = slug;
    return q;
  };
  return (
    <nav aria-label={t('categoryLabel')} className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&::-webkit-scrollbar]:hidden">
      <Link href={{ pathname: '/cars', query: withCategory() }} className={chip(!state.category)} aria-current={!state.category ? 'true' : undefined}>{t('categoryAll')}</Link>
      {categories.map((c) => (
        <Link key={c.id} href={{ pathname: '/cars', query: withCategory(c.slug) }} className={chip(state.category === c.slug)} aria-current={state.category === c.slug ? 'true' : undefined}>{categoryName(c, l)}</Link>
      ))}
    </nav>
  );
}

/** Spec + price filters as a plain GET form in a side panel. Everything lives in the URL. */
export async function FilterPanel({ locale, state, activeCount }: { locale: string; state: SearchState; activeCount: number }) {
  const [t, tc] = await Promise.all([getTranslations({ locale, namespace: 'cars' }), getTranslations({ locale, namespace: 'car' })]);
  const label = 'mb-1.5 block text-xs font-semibold text-ink/65';
  const group = 'space-y-3 border-t border-brand-primary/10 pt-4';
  return (
    <form method="get" action={`/${locale}/cars`} className="rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft">
      {Object.entries({ ...searchQuery(state), ...(state.category ? { category: state.category } : {}) }).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <p className="mb-4 flex items-center gap-2 text-sm font-bold text-brand-navy">
        <SlidersHorizontal className="size-4 text-brand-secondary" aria-hidden />{t('filtersTitle')}
        {activeCount > 0 ? <span className="grid size-5 place-items-center rounded-full bg-brand-secondary text-[11px] font-bold text-white">{activeCount}</span> : null}
      </p>
      <div className="space-y-4">
        <div>
          <label htmlFor="q" className={label}>{t('searchLabel')}</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-ink/40" aria-hidden />
            <input id="q" name="q" type="search" maxLength={60} defaultValue={state.q ?? ''} placeholder={t('searchPlaceholder')} className={`${inputClass} pl-10`} />
          </div>
        </div>
        <div className={group}>
          <div>
            <label htmlFor="transmission" className={label}>{t('transmissionLabel')}</label>
            <SelectField id="transmission" name="transmission" defaultValue={state.transmission ?? ''}>
              <option value="">{t('allTransmissions')}</option>
              <option value="auto">{tc('transmission.auto')}</option>
              <option value="manual">{tc('transmission.manual')}</option>
            </SelectField>
          </div>
          <div>
            <label htmlFor="fuel" className={label}>{t('fuelLabel')}</label>
            <SelectField id="fuel" name="fuel" defaultValue={state.fuel ?? ''}>
              <option value="">{t('allFuels')}</option>
              {FUELS.map((f) => <option key={f} value={f}>{tc(`fuel.${f}`)}</option>)}
            </SelectField>
          </div>
          <div>
            <label htmlFor="seats" className={label}>{t('seatsLabel')}</label>
            <SelectField id="seats" name="seats" defaultValue={state.seats ? String(state.seats) : ''}>
              <option value="">{t('anySeats')}</option>
              {SEATS.map((n) => <option key={n} value={n}>{t('seatsMin', { count: n })}</option>)}
            </SelectField>
          </div>
        </div>
        <div className={`${group} grid grid-cols-2 gap-3`}>
          <div>
            <label htmlFor="minPrice" className={label}>{t('minPrice')}</label>
            <input id="minPrice" name="minPrice" type="number" inputMode="numeric" min={0} max={1000000} step={100} defaultValue={state.minPrice ?? ''} className={inputClass} />
          </div>
          <div>
            <label htmlFor="maxPrice" className={label}>{t('maxPrice')}</label>
            <input id="maxPrice" name="maxPrice" type="number" inputMode="numeric" min={0} max={1000000} step={100} defaultValue={state.maxPrice ?? ''} className={inputClass} />
          </div>
        </div>
      </div>
      <div className="mt-5 flex flex-col gap-3">
        <Button type="submit" className="w-full"><Search className="size-4" aria-hidden />{t('apply')}</Button>
        {activeCount > 0 || state.hasPeriod || state.category ? (
          <Link href="/cars" className="inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-ink/60 transition-colors hover:text-danger"><RotateCcw className="size-4" aria-hidden />{t('clear')}</Link>
        ) : null}
      </div>
    </form>
  );
}
