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
import { ArrowRight, CarFront } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { HeroCar } from '@/components/homepage/hero-car';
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
  const [t, tc, tn, tcars] = await Promise.all([getTranslations('home'), getTranslations('common'), getTranslations('nav'), getTranslations('cars')]);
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
      <section className="relative isolate overflow-hidden bg-brand-navy text-white">
        <div className="absolute inset-0 -z-10 bg-linear-to-br from-brand-navy via-brand-primary to-brand-secondary/80" aria-hidden />
        <div className="bg-grid absolute inset-0 -z-10" aria-hidden />
        <div className="absolute -right-20 -top-24 -z-10 size-[28rem] rounded-full bg-brand-secondary/30 blur-3xl" aria-hidden />
        <div className="absolute -bottom-40 left-1/4 -z-10 size-96 rounded-full bg-gold/10 blur-3xl" aria-hidden />
        <div className="mx-auto grid max-w-7xl items-center gap-6 px-4 pb-32 pt-14 sm:px-6 sm:pb-36 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pt-24">
          <div>
            <p className="enter mb-5 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-sm font-medium text-white/90 backdrop-blur" style={{ '--i': 0 } as React.CSSProperties}>
              <span className="size-2 animate-pulse-ring rounded-full bg-gold" aria-hidden />{t('eyebrow')}
            </p>
            <h1 className="enter text-gradient max-w-2xl text-balance text-4xl font-bold leading-[1.2] tracking-tight sm:text-5xl lg:text-6xl" style={{ '--i': 1 } as React.CSSProperties}>{t('title')}</h1>
            <p className="enter mt-5 max-w-xl text-base leading-relaxed text-white/80 sm:text-lg" style={{ '--i': 2 } as React.CSSProperties}>{t('subtitle')}</p>
            <div className="enter mt-8 flex flex-wrap gap-3" style={{ '--i': 3 } as React.CSSProperties}>
              <Link href="/cars" className="inline-flex h-12 items-center gap-2 rounded-xl bg-white px-7 text-base font-semibold text-brand-primary shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:bg-brand-light">
                {tn('cars')}<ArrowRight className="size-4" aria-hidden />
              </Link>
              <Link href="/contact" className="inline-flex h-12 items-center rounded-xl border border-white/30 px-7 text-base font-semibold text-white transition-all hover:-translate-y-0.5 hover:bg-white/10">
                {tn('contact')}
              </Link>
            </div>
          </div>
          <HeroCar className="mx-auto w-full max-w-md sm:max-w-lg lg:max-w-none" />
        </div>
      </section>

      <section className="enter relative z-10 mx-auto -mt-24 max-w-7xl px-4 sm:-mt-28 sm:px-6" style={{ '--i': 4 } as React.CSSProperties} aria-label={t('searchTitle')}>
        <SearchForm locale={locale} state={state} categories={cats.value} />
      </section>

      {cats.value.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 sm:pt-16" aria-label={tcars('categoryLabel')}>
          <h2 className="mb-4 text-lg font-bold text-brand-navy sm:text-xl">{tcars('categoryLabel')}</h2>
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {cats.value.slice(0, 6).map((c) => (
              <li key={c.id}>
                <Link href={{ pathname: '/cars', query: { category: c.slug } }} className="group flex items-center gap-3 rounded-2xl border border-brand-primary/10 bg-surface px-4 py-3.5 shadow-soft transition-colors hover:border-brand-secondary/40 hover:bg-brand-light">
                  <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-light text-brand-secondary transition-colors group-hover:bg-white"><CarFront className="size-5" aria-hidden /></span>
                  <span className="min-w-0 truncate text-sm font-semibold text-brand-primary">{categoryName(c, l)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-16">
        <SectionHeading title={t('featuredTitle')} subtitle={t('featuredSubtitle')} />
        {cars.failed ? <LoadError locale={locale} /> : cars.value.length === 0 ? (
          <p className="rounded-card border border-dashed border-brand-primary/20 bg-surface p-10 text-center text-ink/70">{t('featuredEmpty')}</p>
        ) : (
          <>
            <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {cars.value.map((c) => <CarCard key={c.id} car={c} locale={locale} imageUrl={images.value[c.id]} category={categoryName(catById.get(c.category_id), l)} query={{}} />)}
            </div>
            <div className="mt-10 text-center"><Link href="/cars" className={buttonVariants({ variant: 'outline', size: 'lg' })}>{tc('viewAll')}<ArrowRight className="size-4" aria-hidden /></Link></div>
          </>
        )}
      </section>

      {popular.value.length > 0 ? (
        <section className="bg-linear-to-b from-brand-light/60 to-canvas">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
            <SectionHeading title={t('popularTitle')} subtitle={t('popularSubtitle')} />
            {popular.failed ? <LoadError locale={locale} /> : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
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

      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="reveal relative isolate overflow-hidden rounded-3xl bg-linear-to-br from-brand-navy via-brand-primary to-brand-secondary p-8 text-center text-white shadow-lift sm:p-14">
          <div className="bg-grid absolute inset-0 -z-10 opacity-60" aria-hidden />
          <div className="absolute -right-16 -top-16 -z-10 size-64 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <h2 className="text-2xl font-bold sm:text-4xl">{t('contactTitle')}</h2>
          <p className="mx-auto mt-3 max-w-xl text-white/80">{t('contactBody')}</p>
          {contact.phone ? <p className="mt-3 text-lg font-semibold text-gold">{contact.phone}</p> : null}
          <Link href="/contact" className="mt-7 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-8 text-base font-semibold text-brand-primary shadow-lg shadow-black/20 transition-all hover:-translate-y-0.5 hover:bg-brand-light">{t('contactCta')}<ArrowRight className="size-4" aria-hidden /></Link>
        </div>
      </section>
    </main>
  );
}