import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CarCard } from '@/components/cars/car-card';
import { SearchForm } from '@/components/cars/search-form';
import { Banner } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { asLocale, categoryName } from '@/lib/car-format';
import { parseSearch, searchQuery } from '@/lib/search-params';
import { formatDateTime } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getCategories, getPrimaryImages, listCars } from '@/services/car.service';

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

  // An invalid period must never fall through to "all cars", which would look like
  // "all of these are free for your dates". Skip the query entirely in that case.
  const empty = { value: [] as Awaited<ReturnType<typeof listCars>>, failed: false };
  const [cats, res] = await Promise.all([
    settle(getCategories(), []),
    state.error ? Promise.resolve(empty) : settle(listCars({ pickupAt: state.pickupAt, returnAt: state.returnAt, categorySlug: state.category }), []),
  ]);
  const images = await settle(getPrimaryImages(res.value.map((c) => c.id)), {});
  const catById = new Map(cats.value.map((c) => [c.id, c]));
  const query = searchQuery(state);

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-bold text-brand-primary">{t('title')}</h1>
      <p className="mb-6 text-ink/70">{t('subtitle')}</p>
      <SearchForm locale={locale} state={state} categories={cats.value} />
      <div className="mt-8">
        {state.error ? (
          <div className="mb-4">
            <Banner kind="error">{ts('invalidPeriod')}</Banner>
            <Link href="/cars" className={`${buttonVariants({ variant: 'outline' })} mt-4`}>{t('clear')}</Link>
          </div>
        ) : res.failed ? <LoadError locale={locale} /> : (
          <>
            <p className="mb-4 text-sm text-ink/70">
              {state.hasPeriod ? t('countForPeriod', { count: res.value.length, from: formatDateTime(state.pickupAt!), to: formatDateTime(state.returnAt!) }) : t('count', { count: res.value.length })}
            </p>
            {res.value.length === 0 ? (
              <div className="rounded-card bg-surface p-8 text-center shadow-soft"><p className="font-semibold text-brand-primary">{t('none')}</p><p className="mt-1 text-sm text-ink/70">{t('noneHint')}</p>
                <Link href="/cars" className={`${buttonVariants({ variant: 'outline' })} mt-4`}>{t('clear')}</Link></div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {res.value.map((c) => <CarCard key={c.id} car={c} locale={locale} imageUrl={images.value[c.id]} category={categoryName(catById.get(c.category_id), l)} query={query} />)}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}