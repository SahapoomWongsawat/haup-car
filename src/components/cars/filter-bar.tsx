import { getTranslations } from 'next-intl/server';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { searchQuery, type SearchState } from '@/lib/search-params';

// Must match the values stored in cars.fuel_type AND the keys under car.fuel.* in messages/*.json.
// Check with: select distinct fuel_type from cars;
const FUEL_TYPES = ['petrol', 'diesel', 'hybrid', 'ev', 'lpg'] as const;

const input = 'h-10 w-full rounded-xl border border-ink/15 bg-white px-3 text-sm';

/** Plain GET form: works without JS, and the URL stays shareable. */
export async function FilterBar({ locale, state }: { locale: string; state: SearchState }) {
  const [t, tc] = await Promise.all([getTranslations('filters'), getTranslations('car')]);
  const carry = searchQuery(state, { includeCategory: true }); // keep period + category when filtering
  return (
    <form method="get" action={`/${locale}/cars`} className="rounded-card bg-surface p-4 shadow-soft">
      {Object.entries(carry).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        <label className="text-sm lg:col-span-2">
          <span className="mb-1 block text-ink/70">{t('q')}</span>
          <input name="q" defaultValue={state.q ?? ''} maxLength={60} placeholder={t('qPlaceholder')} className={input} />
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-ink/70">{t('transmission')}</span>
          <select name="transmission" defaultValue={state.transmission ?? ''} className={input}>
            <option value="">{t('any')}</option>
            <option value="auto">{tc('transmission.auto')}</option>
            <option value="manual">{tc('transmission.manual')}</option>
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-ink/70">{t('fuel')}</span>
          <select name="fuel" defaultValue={state.fuel ?? ''} className={input}>
            <option value="">{t('any')}</option>
            {FUEL_TYPES.map((f) => <option key={f} value={f}>{tc(`fuel.${f}`)}</option>)}
          </select>
        </label>
        <label className="text-sm">
          <span className="mb-1 block text-ink/70">{t('seats')}</span>
          <input name="seats" type="number" min={1} max={50} step={1} inputMode="numeric" defaultValue={state.seats ?? ''} className={input} />
        </label>
        <div className="grid grid-cols-2 gap-2 text-sm">
          <label>
            <span className="mb-1 block text-ink/70">{t('minPrice')}</span>
            <input name="minPrice" type="number" min={0} step={100} inputMode="numeric" defaultValue={state.minPrice ?? ''} className={input} />
          </label>
          <label>
            <span className="mb-1 block text-ink/70">{t('maxPrice')}</span>
            <input name="maxPrice" type="number" min={0} step={100} inputMode="numeric" defaultValue={state.maxPrice ?? ''} className={input} />
          </label>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="submit" className={buttonVariants()}>{t('apply')}</button>
        <Link href={{ pathname: '/cars', query: carry }} className={buttonVariants({ variant: 'outline' })}>{t('reset')}</Link>
      </div>
    </form>
  );
}