import { getTranslations } from 'next-intl/server';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { Link } from '@/i18n/navigation';
import { asLocale } from '@/lib/car-format';
import type { AppErrorCode } from '@/lib/errors';
import { searchQuery, type SearchState } from '@/lib/search-params';
import { TIME_OPTIONS, bangkokDateString, formatTHB } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import type { Quote } from '@/services/car.service';

export async function QuotePanel({ locale, carId, state, quote, loadFailed, signedIn, currentUrl, bookingError }: {
  locale: string; carId: string; state: SearchState; quote: Quote | null; loadFailed: boolean; signedIn: boolean; currentUrl: string;
  /** Set when the last booking attempt was rejected (comes back as `?bookingError=CODE`). */
  bookingError?: AppErrorCode;
}) {
  const t = await getTranslations({ locale, namespace: 'quote' });
  const ts = await getTranslations({ locale, namespace: 'search' });
  const te = await getTranslations({ locale, namespace: 'errors' });
  const tb = await getTranslations({ locale, namespace: 'booking' });
  const l = asLocale(locale);
  const today = bangkokDateString(nowMs());
  const label = 'mb-1 block text-xs font-medium text-ink/70';
  return (
    <aside className="space-y-4 rounded-card bg-surface p-5 shadow-soft lg:sticky lg:top-20">
      <div><h2 className="font-semibold text-brand-primary">{t('title')}</h2><p className="text-xs text-ink/60">{t('help')}</p></div>
      <form method="get" action={`/${locale}/cars/${carId}`} className="grid grid-cols-2 gap-3">
        <div><label htmlFor="q-pd" className={label}>{ts('pickupDate')}</label><input id="q-pd" name="pickupDate" type="date" min={today} defaultValue={state.pickupDate} required className={inputClass} /></div>
        <div><label htmlFor="q-pt" className={label}>{ts('pickupTime')}</label><SelectField id="q-pt" name="pickupTime" defaultValue={state.pickupTime}>{TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}</SelectField></div>
        <div><label htmlFor="q-rd" className={label}>{ts('returnDate')}</label><input id="q-rd" name="returnDate" type="date" min={today} defaultValue={state.returnDate} required className={inputClass} /></div>
        <div><label htmlFor="q-rt" className={label}>{ts('returnTime')}</label><SelectField id="q-rt" name="returnTime" defaultValue={state.returnTime}>{TIME_OPTIONS.map((x) => <option key={x}>{x}</option>)}</SelectField></div>
        <Button type="submit" variant="secondary" className="col-span-2">{t('check')}</Button>
      </form>

      {bookingError ? (
        <Banner kind="error">
          {te(bookingError)}
          {bookingError === 'PROFILE_INCOMPLETE' || bookingError === 'DOCUMENTS_INCOMPLETE' ? <> <Link href="/profile" className="font-semibold underline">{tb('goToProfile')}</Link></> : null}
        </Banner>
      ) : null}
      {state.error ? <Banner kind="error">{ts('invalidPeriod')}</Banner> : null}
      {loadFailed ? <Banner kind="error">{te('UNKNOWN')}</Banner> : null}
      {quote ? (
        <div className="space-y-3 border-t border-brand-primary/10 pt-4">
          <p className={`flex items-center gap-2 font-medium ${quote.available ? 'text-success' : 'text-danger'}`}>
            {quote.available ? <CheckCircle2 className="size-5" aria-hidden /> : <XCircle className="size-5" aria-hidden />}
            {quote.available ? t('available') : quote.reason ? te(quote.reason as never) : t('unavailable')}
          </p>
          {quote.total !== null && quote.days !== null ? (
            <dl className="space-y-1.5 text-sm">
              <div className="flex justify-between"><dt className="text-ink/70">{t('days')}</dt><dd>{t('daysValue', { count: quote.days })}</dd></div>
              <div className="flex justify-between"><dt className="text-ink/70">{t('pricePerDay')}</dt><dd>{formatTHB(quote.pricePerDay, l)}</dd></div>
              <div className="flex justify-between border-t border-brand-primary/10 pt-2 text-base font-bold text-brand-primary"><dt>{t('total')}</dt><dd>{formatTHB(quote.total, l)}</dd></div>
              {quote.deposit !== null ? <div className="flex justify-between"><dt className="text-ink/70">{t('deposit')}</dt><dd>{formatTHB(quote.deposit, l)}</dd></div> : null}
            </dl>
          ) : null}
          {quote.available ? (
            signedIn ? (
              <Link href={{ pathname: `/cars/${carId}/book`, query: searchQuery(state) }} className={`${buttonVariants()} w-full`}>{t('continueBooking')}</Link>
            ) : (
              <Link href={{ pathname: '/login', query: { next: currentUrl } }} className={`${buttonVariants()} w-full`}>{t('loginToBook')}</Link>
            )
          ) : null}
          <p className="text-xs text-ink/50">{t('note')}</p>
        </div>
      ) : null}
    </aside>
  );
}
