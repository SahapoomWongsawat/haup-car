import type { Metadata } from 'next';
import { LiveRefresh } from '@/components/live/live-refresh';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { Armchair, CalendarDays, Fuel, Palette, Settings2 } from 'lucide-react';
import { AvailabilityCalendar } from '@/components/cars/availability-calendar';
import { Gallery } from '@/components/cars/gallery';
import { QuotePanel } from '@/components/cars/quote-panel';
import { LoadError } from '@/components/layout/notice';
import { Link } from '@/i18n/navigation';
import { getAccess } from '@/lib/auth/access';
import { parseBookingError } from '@/lib/booking-error';
import { monthRange, parseMonthParam } from '@/lib/calendar';
import { asLocale, carConditions, carDescription, carFeatures, categoryName } from '@/lib/car-format';
import { parseSearch, searchQuery } from '@/lib/search-params';
import { formatTHB } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getAvailability, getCar, getCarImages, getCategories, getQuote } from '@/services/car.service';

export const dynamic = 'force-dynamic'; // never serve stale availability or prices

type P = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { locale, id } = await params;
  if (!z.uuid().safeParse(id).success) return {};
  const car = await settle(getCar(id), null);
  if (!car.value) return {};
  const l = asLocale(locale);
  return { title: car.value.name, description: carDescription(car.value, l).slice(0, 160) || undefined, openGraph: { title: car.value.name } };
}

export default async function CarDetailPage({ params, searchParams }: P) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  const l = asLocale(locale);
  const sp = await searchParams;
  const now = nowMs();
  const state = parseSearch(sp, now);
  const ym = parseMonthParam(Array.isArray(sp.month) ? sp.month[0] : sp.month, now);

  const carRes = await settle(getCar(id), null);
  if (carRes.failed) return <main className="mx-auto max-w-3xl px-4 py-10"><LoadError locale={locale} /></main>;
  const car = carRes.value;
  if (!car) notFound();

  const { fromIso, toIso } = monthRange(ym);
  const [images, cats, blocks, quote, access] = await Promise.all([
    settle(getCarImages(id), []), settle(getCategories(), []), settle(getAvailability(id, fromIso, toIso), []),
    state.pickupAt && state.returnAt ? settle(getQuote(id, state.pickupAt, state.returnAt), null) : Promise.resolve({ value: null, failed: false }),
    getAccess(),
  ]);
  const [t, tc, tq] = await Promise.all([getTranslations('car'), getTranslations('common'), getTranslations('quote')]);
  const category = categoryName(cats.value.find((c) => c.id === car.category_id), l);
  const description = carDescription(car, l); const conditions = carConditions(car, l); const features = carFeatures(car, l);
  const query = searchQuery(state);
  const qs = new URLSearchParams(query).toString();
  const currentUrl = `/${locale}/cars/${id}${qs ? `?${qs}` : ''}`;
  const spec = 'flex items-center gap-2 rounded-xl bg-canvas px-3 py-2 text-sm';
  const card = 'rounded-card bg-surface p-6 shadow-soft';
  void tq;

  return (
    <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <LiveRefresh name={`car-${id}`} pollMs={30000} />
      <Link href={{ pathname: '/cars', query }} className="text-sm text-brand-secondary hover:underline">← {(await getTranslations('nav'))('cars')}</Link>
      <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-6">
          <Gallery images={images.value} name={car.name} />
          <div className={card}>
            {category ? <p className="text-sm font-medium text-brand-secondary">{category}</p> : null}
            <h1 className="text-3xl font-bold text-brand-primary">{car.name}</h1>
            <p className="mt-1 text-2xl font-bold text-brand-primary">{formatTHB(car.daily_price, l)} <span className="text-sm font-normal text-ink/60">{tc('perDay')}</span></p>
            <ul className="mt-4 flex flex-wrap gap-2">
              <li className={spec}><CalendarDays className="size-4" aria-hidden />{t('year', { year: car.year })}</li>
              <li className={spec}><Settings2 className="size-4" aria-hidden />{t(`transmission.${car.transmission}`)}</li>
              <li className={spec}><Fuel className="size-4" aria-hidden />{t(`fuel.${car.fuel_type}`)}</li>
              <li className={spec}><Armchair className="size-4" aria-hidden />{t('seats', { count: car.seats })}</li>
              {car.color ? <li className={spec}><Palette className="size-4" aria-hidden />{t('color', { color: car.color })}</li> : null}
            </ul>
            <h2 className="mb-2 mt-6 font-semibold">{t('details')}</h2>
            <p className="whitespace-pre-line text-sm text-ink/80">{description || t('noDescription')}</p>
            {features.length ? <><h2 className="mb-2 mt-6 font-semibold">{t('features')}</h2><ul className="flex flex-wrap gap-2">{features.map((f) => <li key={f} className="rounded-lg bg-brand-light px-3 py-1 text-sm text-brand-primary">{f}</li>)}</ul></> : null}
            {conditions ? <><h2 className="mb-2 mt-6 font-semibold">{t('conditions')}</h2><p className="whitespace-pre-line text-sm text-ink/80">{conditions}</p></> : null}
          </div>
          <div className={card}>
            <h2 className="mb-4 font-semibold">{t('availability')}</h2>
            {blocks.failed ? <LoadError locale={locale} /> : <AvailabilityCalendar locale={locale} ym={ym} blocks={blocks.value} basePath={`/cars/${id}`} query={query} />}
          </div>
        </div>
        <QuotePanel locale={locale} carId={id} state={state} quote={quote.value} loadFailed={quote.failed} signedIn={!!access.user} currentUrl={currentUrl} bookingError={parseBookingError(sp.bookingError)} />
      </div>
    </main>
  );
}
