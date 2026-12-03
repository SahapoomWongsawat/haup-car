import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { CalendarCheck, CarFront } from 'lucide-react';
import { SubmitBookingButton } from '@/components/booking/submit-booking-button';
import { Banner, Field, inputClass } from '@/components/forms/field';
import { Link, redirect } from '@/i18n/navigation';
import { createBookingAction } from '@/actions/booking.actions';
import { requireUser } from '@/lib/auth/session';
import { parseSearch, searchQuery } from '@/lib/search-params';
import { formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { getBookingReadiness } from '@/services/booking.service';
import { getCar, getQuote } from '@/services/car.service';

export const dynamic = 'force-dynamic';

type Props = {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export default async function BookingReviewPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  const rawSearch = await searchParams;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  const state = parseSearch(rawSearch, nowMs());
  // Keep the chosen period in `next` so the customer lands back here with the same dates after signing in.
  const nextQuery = new URLSearchParams(searchQuery(state)).toString();
  await requireUser(locale, `/${locale}/cars/${id}/book${nextQuery ? `?${nextQuery}` : ''}`);
  if (!state.hasPeriod || !state.pickupAt || !state.returnAt) return redirect({ href: `/cars/${id}`, locale });

  const [t, quoteText, errors, car, quote, readiness] = await Promise.all([
    getTranslations({ locale, namespace: 'booking' }),
    getTranslations({ locale, namespace: 'quote' }),
    getTranslations({ locale, namespace: 'errors' }),
    getCar(id),
    getQuote(id, state.pickupAt, state.returnAt),
    getBookingReadiness(),
  ]);
  if (!car) notFound();
  const detailHref = { pathname: `/cars/${id}`, query: searchQuery(state) } as const;
  const ready = readiness.emailVerified && readiness.hasPhone;

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <Link href={detailHref} className="text-sm font-medium text-brand-secondary hover:underline">← {car.name}</Link>
      <header className="rounded-card bg-brand-navy p-5 text-white shadow-soft sm:p-7">
        <p className="mb-2 flex items-center gap-2 text-xs font-semibold text-white/65"><CalendarCheck className="size-4" aria-hidden />{t('summaryTitle')}</p>
        <h1 className="text-2xl font-bold">{t('reviewTitle')}</h1>
        <p className="mt-1 text-sm text-white/70">{t('reviewSubtitle')}</p>
      </header>

      {quote ? quote.available ? (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <section className="space-y-4 rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6">
            <div className="flex items-start gap-3 border-b border-brand-primary/10 pb-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-primary"><CarFront className="size-5" aria-hidden /></span>
              <div><h2 className="font-semibold text-brand-primary">{car.name}</h2><p className="text-sm text-ink/60">{car.year} · {car.brand} {car.model}</p></div>
            </div>
            <dl className="grid gap-4 sm:grid-cols-2">
              <div><dt className="text-xs text-ink/60">{t('pickup')}</dt><dd className="mt-1 font-medium">{formatDateTime(state.pickupAt)}</dd></div>
              <div><dt className="text-xs text-ink/60">{t('return')}</dt><dd className="mt-1 font-medium">{formatDateTime(state.returnAt)}</dd></div>
              <div><dt className="text-xs text-ink/60">{t('rentalDays')}</dt><dd className="mt-1 font-medium">{quoteText('daysValue', { count: quote.days ?? 0 })}</dd></div>
              <div><dt className="text-xs text-ink/60">{t('pricePerDay')}</dt><dd className="mt-1 font-medium">{formatTHB(quote.pricePerDay, locale === 'en' ? 'en' : 'th')}</dd></div>
            </dl>
            <p className="rounded-lg bg-brand-light/70 p-3 text-xs leading-relaxed text-brand-primary">{t('priceNotice')}</p>
          </section>

          <aside className="h-fit space-y-4 rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6">
            <h2 className="font-semibold text-brand-primary">{t('summaryTitle')}</h2>
            {quote.total !== null ? <div className="flex justify-between border-t border-brand-primary/10 pt-3 text-base font-bold text-brand-primary"><span>{t('total')}</span><span>{formatTHB(quote.total, locale === 'en' ? 'en' : 'th')}</span></div> : null}
            {quote.deposit !== null ? <div className="flex justify-between text-sm"><span className="text-ink/70">{t('deposit')}</span><span>{formatTHB(quote.deposit, locale === 'en' ? 'en' : 'th')}</span></div> : null}
            <form action={createBookingAction} className="space-y-4">
              <input type="hidden" name="locale" value={locale} />
              <input type="hidden" name="carId" value={id} />
              <input type="hidden" name="pickupDate" value={state.pickupDate} />
              <input type="hidden" name="pickupTime" value={state.pickupTime} />
              <input type="hidden" name="returnDate" value={state.returnDate} />
              <input type="hidden" name="returnTime" value={state.returnTime} />
              {!readiness.emailVerified ? <Banner kind="error">{t('verifyEmailFirst')}</Banner> : null}
              {!readiness.hasPhone ? (
                <Banner kind="error">
                  {t('addPhoneFirst')} <Link href="/profile" className="font-semibold underline">{t('goToProfile')}</Link>
                </Banner>
              ) : null}
              <Field label={t('noteLabel')} htmlFor="booking-note" hint={t('noteHint')}>
                <textarea id="booking-note" name="note" rows={3} maxLength={1000} className={`${inputClass} h-auto min-h-24 resize-y py-2`} />
              </Field>
              <SubmitBookingButton label={t('confirm')} pendingLabel={t('sending')} disabled={!ready} />
            </form>
          </aside>
        </div>
      ) : <Banner kind="error">{quoteText('unavailable')}</Banner> : <Banner kind="error">{errors('UNKNOWN')}</Banner>}
    </main>
  );
}
