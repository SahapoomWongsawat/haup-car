import { getTranslations } from 'next-intl/server';
import { CalendarDays, CarFront, Clock, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { inputClass, SelectField } from '@/components/forms/field';
import { categoryName, asLocale } from '@/lib/car-format';
import type { SearchState } from '@/lib/search-params';
import { TIME_OPTIONS, bangkokDateString } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import type { Category } from '@/services/car.service';

/** Plain GET form (works without JavaScript): /{locale}/cars?pickupDate=…&category=… */
export async function SearchForm({ locale, state, categories, compact = false }: { locale: string; state: SearchState; categories: Category[]; compact?: boolean }) {
  const t = await getTranslations({ locale, namespace: 'search' });
  const today = bangkokDateString(nowMs());
  const l = asLocale(locale);
  const label = 'mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink/65';
  const ic = 'size-3.5 text-brand-secondary';
  return (
    <form method="get" action={`/${locale}/cars`} className={compact ? 'rounded-card border border-brand-primary/10 bg-surface p-4 text-ink shadow-soft sm:p-5' : 'relative rounded-card border border-white bg-white/95 backdrop-blur p-5 text-ink shadow-lift ring-1 ring-brand-primary/5 sm:p-7'}>
      {compact ? (state.category ? <input type="hidden" name="category" value={state.category} /> : null) : <p className="mb-4 flex items-center gap-2 text-base font-bold text-brand-primary sm:text-lg"><span className="grid size-8 place-items-center rounded-lg bg-brand-light"><Search className="size-4 text-brand-secondary" aria-hidden /></span>{t('title')}</p>}
      <div className={`grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4 ${compact ? 'lg:grid-cols-5' : 'lg:grid-cols-6'}`}>
        <div><label htmlFor="pickupDate" className={label}><CalendarDays className={ic} aria-hidden />{t('pickupDate')}</label><input id="pickupDate" name="pickupDate" type="date" min={today} defaultValue={state.pickupDate} required className={inputClass} /></div>
        <div><label htmlFor="pickupTime" className={label}><Clock className={ic} aria-hidden />{t('pickupTime')}</label>
          <SelectField id="pickupTime" name="pickupTime" defaultValue={state.pickupTime}>{TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}</SelectField></div>
        <div><label htmlFor="returnDate" className={label}><CalendarDays className={ic} aria-hidden />{t('returnDate')}</label><input id="returnDate" name="returnDate" type="date" min={today} defaultValue={state.returnDate} required className={inputClass} /></div>
        <div><label htmlFor="returnTime" className={label}><Clock className={ic} aria-hidden />{t('returnTime')}</label>
          <SelectField id="returnTime" name="returnTime" defaultValue={state.returnTime}>{TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}</SelectField></div>
        {compact ? null : <div className="col-span-2 lg:col-span-1"><label htmlFor="category" className={label}><CarFront className={ic} aria-hidden />{t('category')}</label>
          <SelectField id="category" name="category" defaultValue={state.category ?? ''}>
            <option value="">{t('allCategories')}</option>
            {categories.map((c) => <option key={c.id} value={c.slug}>{categoryName(c, l)}</option>)}
          </SelectField></div>}
        <div className="col-span-2 flex items-end lg:col-span-1"><Button type="submit" size="lg" className="h-12 w-full"><Search className="size-4" aria-hidden />{t('submit')}</Button></div>
      </div>
    </form>
  );
}
