import { getTranslations } from 'next-intl/server';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/components/forms/field';
import { categoryName, asLocale } from '@/lib/car-format';
import type { SearchState } from '@/lib/search-params';
import { TIME_OPTIONS, bangkokDateString } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import type { Category } from '@/services/car.service';

/** Plain GET form (works without JavaScript): /{locale}/cars?pickupDate=…&category=… */
export async function SearchForm({ locale, state, categories }: { locale: string; state: SearchState; categories: Category[] }) {
  const t = await getTranslations({ locale, namespace: 'search' });
  const today = bangkokDateString(nowMs());
  const l = asLocale(locale);
  const label = 'mb-1 block text-xs font-medium text-ink/70';
  return (
    <form method="get" action={`/${locale}/cars`} className="rounded-card bg-surface p-4 text-ink shadow-soft sm:p-5">
      <p className="mb-3 font-semibold text-brand-primary">{t('title')}</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <div><label htmlFor="pickupDate" className={label}>{t('pickupDate')}</label><input id="pickupDate" name="pickupDate" type="date" min={today} defaultValue={state.pickupDate} required className={inputClass} /></div>
        <div><label htmlFor="pickupTime" className={label}>{t('pickupTime')}</label>
          <select id="pickupTime" name="pickupTime" defaultValue={state.pickupTime} className={inputClass}>{TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="returnDate" className={label}>{t('returnDate')}</label><input id="returnDate" name="returnDate" type="date" min={today} defaultValue={state.returnDate} required className={inputClass} /></div>
        <div><label htmlFor="returnTime" className={label}>{t('returnTime')}</label>
          <select id="returnTime" name="returnTime" defaultValue={state.returnTime} className={inputClass}>{TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}</select></div>
        <div><label htmlFor="category" className={label}>{t('category')}</label>
          <select id="category" name="category" defaultValue={state.category ?? ''} className={inputClass}>
            <option value="">{t('allCategories')}</option>
            {categories.map((c) => <option key={c.id} value={c.slug}>{categoryName(c, l)}</option>)}
          </select></div>
        <div className="flex items-end"><Button type="submit" className="w-full">{t('submit')}</Button></div>
      </div>
    </form>
  );
}
