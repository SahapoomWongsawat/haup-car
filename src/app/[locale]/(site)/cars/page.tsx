import type { Metadata } from 'next';
import { LiveRefresh } from '@/components/live/live-refresh';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { SearchX } from 'lucide-react';
import { CarCard } from '@/components/cars/car-card';
import { CategoryChips, FilterPanel } from '@/components/cars/listing-filters';
import { Pagination } from '@/components/cars/pagination';
import { SearchForm } from '@/components/cars/search-form';
import { Banner } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { asLocale, categoryName } from '@/lib/car-format';
import { listingQuery, parseSearch, searchQuery } from '@/lib/search-params';
import { formatDateTime } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getCategories, getPrimaryImages, listCarsPaged, type CarFilters } from '@/services/car.service';

export const dynamic = 'force-dynamic'; // availability must always be live

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return {
    title: (await getTranslations({ locale, namespace: 'cars' }))('title'),
    // Needs `metadataBase` set in the root layout so these resolve to absolute URLs.
    alternates: { languages: { th: '/th/cars', en: '/en/cars' } },
  };
}

export default async function CarsPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = asLocale(locale);
  const state = parseSearch(await searchParams, nowMs());
  const [t, ts] = await Promise.all([getTranslations('cars'), getTranslations('search')]);

  const PAGE_SIZE = 12;
  const filters: CarFilters = { q: state.q, transmission: state.transmission, fuel: state.fuel, seats: state.seats, minPrice: state.minPrice, maxPrice: state.maxPrice };
  const activeCount = Object.values(filters).filter((v) => v !== undefined).length;

  // An invalid period must never fall through to "all cars", which would look like
  // "all of these are free for your dates". Skip the query entirely in that case.
  const empty = { value: { items: [], total: 0 } as Awaited<ReturnType<typeof listCarsPaged>>, failed: false };
  const [cats, res] = await Promise.all([
    settle(getCategories(), []),
    state.error ? Promise.resolve(empty) : settle(listCarsPaged({ pickupAt: state.pickupAt, returnAt: state.returnAt, categorySlug: state.category, filters, page: state.page, pageSize: PAGE_SIZE }), { items: [], total: 0 }),
  ]);
  const cars = res.value.items;
  const pages = Math.max(1, Math.ceil(res.value.total / PAGE_SIZE));
  const images = await settle(getPrimaryImages(cars.map((c) => c.id)), {});
  const catById = new Map(cats.value.map((c) => [c.id, c]));
  const query = searchQuery(state);

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-10">
      <LiveRefresh name="cars-list" pollMs={30000} />
      <PageHeading title={t('title')} subtitle={t('subtitle')} />
      <SearchForm locale={locale} state={state} categories={cats.value} compact />
      <div className="mt-6 grid gap-6 lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-8">
      <aside className="lg:sticky lg:top-24">
        <FilterPanel locale={locale} state={state} activeCount={activeCount} />
      </aside>
      <div className="min-w-0 space-y-5">
        <CategoryChips locale={locale} state={state} categories={cats.value} />
        {state.error ? (
          <div className="mb-4">
            <Banner kind="error">{ts('invalidPeriod')}</Banner>
            <Link href="/cars" className={`${buttonVariants({ variant: 'outline' })} mt-4`}>{t('clear')}</Link>
          </div>
        ) : res.failed ? <LoadError locale={locale} /> : (
          <>
            <p className="mb-5 text-sm font-medium text-ink/65" aria-live="polite">
              {state.hasPeriod ? t('countForPeriod', { count: res.value.total, from: formatDateTime(state.pickupAt!), to: formatDateTime(state.returnAt!) }) : t('count', { count: res.value.total })}
            </p>
            {cars.length === 0 ? (
              <div className="enter rounded-card border border-dashed border-brand-primary/20 bg-surface px-6 py-14 text-center">
                <span className="mx-auto mb-4 grid size-14 place-items-center rounded-2xl bg-brand-light text-brand-secondary"><SearchX className="size-7" aria-hidden /></span>
                <p className="text-lg font-semibold text-brand-primary">{t('none')}</p>
                <p className="mt-1 text-sm text-ink/65">{t('noneHint')}</p>
                <Link href="/cars" className={`${buttonVariants({ variant: 'outline' })} mt-5`}>{t('clear')}</Link>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                {cars.map((c, i) => (
                  <div key={c.id} className="enter" style={{ '--i': Math.min(i, 8) } as React.CSSProperties}>
                    <CarCard car={c} locale={locale} imageUrl={images.value[c.id]} category={categoryName(catById.get(c.category_id), l)} query={query} />
                  </div>
                ))}
              </div>
            )}
            <Pagination locale={locale} page={Math.min(state.page, pages)} pages={pages} query={listingQuery(state)} />
          </>
        )}
      </div>
      </div>
    </main>
  );
}
