import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { CarCard } from '@/components/cars/car-card';
import { SearchForm } from '@/components/cars/search-form';
import { Promotions } from '@/components/homepage/promotions';
import { RentalSteps } from '@/components/homepage/rental-steps';
import { Reviews } from '@/components/homepage/reviews';
import { SectionHeading, type TextItem } from '@/components/homepage/section-heading';
import { WhyChoose } from '@/components/homepage/why-choose';
import { LoadError } from '@/components/layout/notice';
import { buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { asLocale, categoryName } from '@/lib/car-format';
import { parseSearch } from '@/lib/search-params';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getCategories, getPrimaryImages, listCars, listPopularCars } from '@/services/car.service';
import { getContactInfo, listPromotions, listReviews } from '@/services/content.service';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  return { title: { absolute: t('title') }, description: t('description') };
}

export default async function HomePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = asLocale(locale);
  const [t, tc] = await Promise.all([getTranslations('home'), getTranslations('common')]);
  const state = parseSearch({}, nowMs());

  const [cats, cars, popular, promos, reviews, contact] = await Promise.all([
    settle(getCategories(), []),
    settle(listCars({ limit: 6, newestFirst: true }), []),
    settle(listPopularCars(6), []),
    settle(listPromotions(3), []),
    settle(listReviews(3), []),
    getContactInfo(),
  ]);
  const imageIds = [...new Set([...cars.value, ...popular.value].map((car) => car.id))];
  const images = await settle(getPrimaryImages(imageIds), {});
  const catById = new Map(cats.value.map((c) => [c.id, c]));

  return (
    <main>
      <section
        className="bg-linear-to-br from-brand-navy via-brand-primary to-brand-secondary text-white"
      >
        <div className="mx-auto max-w-7xl px-4 pb-24 pt-16 sm:px-6 sm:pb-28 sm:pt-24">
          <p className="mb-3 text-sm font-medium tracking-wide text-white/80">{t('eyebrow')}</p>
          <h1 className="max-w-2xl text-4xl font-bold leading-tight sm:text-5xl">{t('title')}</h1>
          <p className="mt-4 max-w-xl text-lg text-white/85">{t('subtitle')}</p>
        </div>
      </section>

      <section className="mx-auto -mt-14 max-w-7xl px-4 sm:px-6" aria-label={t('searchTitle')}>
        <SearchForm locale={locale} state={state} categories={cats.value} />
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeading title={t('featuredTitle')} subtitle={t('featuredSubtitle')} />
        {cars.failed ? <LoadError locale={locale} /> : cars.value.length === 0 ? (
          <p className="rounded-card bg-surface p-8 text-center text-ink/70 shadow-soft">{t('featuredEmpty')}</p>
        ) : (
          <>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {cars.value.map((c) => <CarCard key={c.id} car={c} locale={locale} imageUrl={images.value[c.id]} category={categoryName(catById.get(c.category_id), l)} query={{}} />)}
            </div>
            <div className="mt-8 text-center"><Link href="/cars" className={buttonVariants({ variant: 'outline' })}>{tc('viewAll')}</Link></div>
          </>
        )}
      </section>

      {popular.value.length > 0 ? (
        <section className="bg-canvas">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
            <SectionHeading title={t('popularTitle')} subtitle={t('popularSubtitle')} />
            {popular.failed ? <LoadError locale={locale} /> : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                {popular.value.map((car) => <CarCard key={car.id} car={car} locale={locale} imageUrl={images.value[car.id]} category={categoryName(catById.get(car.category_id), l)} query={{}} />)}
              </div>
            )}
          </div>
        </section>
      ) : null}

      <WhyChoose title={t('whyTitle')} items={t.raw('why') as TextItem[]} />
      <RentalSteps title={t('processTitle')} items={t.raw('steps') as TextItem[]} />
      <Promotions title={t('promotionsTitle')} subtitle={t('promotionsSubtitle')} items={promos.value} locale={l} />
      <Reviews title={t('reviewsTitle')} subtitle={t('reviewsSubtitle')} items={reviews.value} locale={l} ratingLabel={(rating: number) => t('ratingLabel', { rating })} />

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="rounded-card bg-brand-light p-8 text-center">
          <h2 className="text-2xl font-bold text-brand-primary">{t('contactTitle')}</h2>
          <p className="mx-auto mt-2 max-w-xl text-ink/70">{t('contactBody')}</p>
          {contact.phone ? <p className="mt-2 font-medium text-brand-primary">{contact.phone}</p> : null}
          <Link href="/contact" className={`${buttonVariants()} mt-5`}>{t('contactCta')}</Link>
        </div>
      </section>
    </main>
  );
}