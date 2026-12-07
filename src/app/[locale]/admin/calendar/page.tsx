import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { rescheduleFromCalendarAction } from '@/actions/admin-calendar.actions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { Button, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { availableBookingActions, utcToBangkokLocalInput } from '@/lib/admin-bookings';
import { getAccess } from '@/lib/auth/access';
import { requirePermission } from '@/lib/auth/session';
import { CALENDAR_STATUS_FILTERS, CALENDAR_VIEWS, calendarQueryString, eventMatchesFilter, layoutEvent, parseCalendarFilters, resolveCalendarRange, type CalendarEvent } from '@/lib/calendar-range';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { formatDateTime } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getAdminBooking } from '@/services/admin-booking.service';
import { listAdminCars, listAdminCategories } from '@/services/admin-car.service';
import { getCalendarEvents } from '@/services/admin-calendar.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

const KIND_STYLE: Record<CalendarEvent['kind'], string> = {
  pending: 'bg-warning text-white', approved: 'bg-success text-white', maintenance: 'bg-ink/45 text-white',
  cancelled: 'border border-danger/50 bg-danger/10 text-danger',
};

export default async function AdminCalendarPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission('calendar.view', locale, `/${locale}/admin/calendar`);
  const access = await getAccess();
  const sp = await searchParams;
  const range = resolveCalendarRange(sp, nowMs());
  const filters = parseCalendarFilters(sp);
  const canSeeBookings = access.permissions.includes('booking.view');

  const [t, te] = await Promise.all([getTranslations({ locale, namespace: 'adminCalendar' }), getTranslations({ locale, namespace: 'errors' })]);
  const [carsRes, catsRes, evRes] = await Promise.all([
    settle(listAdminCars(), []), settle(listAdminCategories(), []),
    settle(getCalendarEvents({ from: range.from, to: range.to, carId: filters.car, includeCancelled: filters.status === 'cancelled', canSeeBookings }), null),
  ]);
  const tr = t as unknown as (k: string, v?: Record<string, string | number>) => string;
  if (evRes.failed || !evRes.value) return <div className="space-y-5"><PageHeading title={t('title')} subtitle={t('subtitle')} /><LoadError locale={locale} /></div>;

  const events = evRes.value.filter((e) => eventMatchesFilter(e, filters.status));
  const withEvents = new Set(events.map((e) => e.carId));
  const cars = carsRes.value.filter((c) => (!c.deleted_at || withEvents.has(c.id)) && (!filters.car || c.id === filters.car) && (!filters.category || c.category_id === filters.category));
  const isDay = range.view === 'day';
  const cols = isDay ? 24 : range.days.length;
  const colLabel = (i: number) => (isDay ? String(i).padStart(2, '0') : range.days[i]!.slice(8));
  const weekday = new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' });
  const title = new Intl.DateTimeFormat(locale === 'th' ? 'th-TH-u-ca-gregory' : 'en-GB', { timeZone: 'UTC', year: 'numeric', month: 'long', ...(range.view === 'month' ? {} : { day: 'numeric' }) }).format(new Date(`${range.fromDate}T00:00:00Z`));
  const q = (over: Parameters<typeof calendarQueryString>[2]) => `/admin/calendar?${calendarQueryString(range, filters, over)}`;

  // selected booking (side panel)
  const selected = filters.event && canSeeBookings ? await settle(getAdminBooking(filters.event, { withPayments: false }), null) : null;
  const sel = selected?.value ?? null;
  const selActions = sel ? availableBookingActions({ status: sel.booking.status, pickupAt: sel.booking.pickup_at }, access.permissions, nowMs()) : null;
  const err = one(sp.error);
  const lab = 'mb-1 block text-xs font-semibold text-ink/70';
  const gridBg = { backgroundImage: 'linear-gradient(to right, rgba(16,36,62,0.08) 1px, transparent 1px)', backgroundSize: `${100 / cols}% 100%` } as const;

  return (
    <div className="min-w-0 space-y-5">
      <PageHeading title={t('title')} subtitle={t('subtitle')} />
      {one(sp.ok) ? <Banner kind="success">{t('ok')}</Banner> : null}
      {err && (APP_ERROR_CODES as readonly string[]).includes(err) ? <Banner kind="error">{te(err as AppErrorCode)}</Banner> : null}

      <section className="space-y-3 rounded-card bg-surface p-4 shadow-soft">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Link href={q({ date: range.prev, event: null }) as never} aria-label={t('prev')} className={buttonVariants({ variant: 'outline', size: 'sm' })}><ChevronLeft className="size-4" aria-hidden /></Link>
            <Link href={q({ date: range.today, event: null }) as never} className={buttonVariants({ variant: 'outline', size: 'sm' })}>{t('today')}</Link>
            <Link href={q({ date: range.next, event: null }) as never} aria-label={t('next')} className={buttonVariants({ variant: 'outline', size: 'sm' })}><ChevronRight className="size-4" aria-hidden /></Link>
            <h2 className="ml-2 text-lg font-bold text-brand-primary" data-testid="cal-title">{title}</h2>
          </div>
          <nav className="flex gap-1" aria-label="view">
            {CALENDAR_VIEWS.map((v) => <Link key={v} href={q({ view: v, event: null }) as never} aria-current={range.view === v ? 'page' : undefined}
              className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold ${range.view === v ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-primary/15 bg-white text-brand-primary hover:bg-brand-light'}`}>{tr(`view.${v}`)}</Link>)}
          </nav>
        </div>
        <form method="get" className="grid gap-2 sm:grid-cols-4 sm:items-end">
          <input type="hidden" name="view" value={range.view} /><input type="hidden" name="date" value={range.anchor} />
          <div><label htmlFor="k-car" className={lab}>{t('carLabel')}</label><SelectField id="k-car" name="car" defaultValue={filters.car ?? ''}><option value="">{t('allCars')}</option>{carsRes.value.filter((c) => !c.deleted_at).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</SelectField></div>
          <div><label htmlFor="k-cat" className={lab}>{t('categoryLabel')}</label><SelectField id="k-cat" name="category" defaultValue={filters.category ?? ''}><option value="">{t('allCategories')}</option>{catsRes.value.map((c) => <option key={c.id} value={c.id}>{locale === 'th' ? c.name_th : c.name_en}</option>)}</SelectField></div>
          <div><label htmlFor="k-st" className={lab}>{t('statusLabel')}</label><SelectField id="k-st" name="status" defaultValue={filters.status}>{CALENDAR_STATUS_FILTERS.filter((s) => s !== 'cancelled' || canSeeBookings).map((s) => <option key={s} value={s}>{tr(`status.${s}`)}</option>)}</SelectField></div>
          <Button type="submit">{t('apply')}</Button>
        </form>
        <ul className="flex flex-wrap items-center gap-3 text-xs" aria-label={t('legend')}>
          {(['pending', 'approved', 'maintenance', 'cancelled'] as const).map((k) => <li key={k} className="flex items-center gap-1.5"><span className={`inline-block h-3 w-5 rounded ${KIND_STYLE[k]}`} />{tr(`status.${k}`)}</li>)}
          <li className="text-ink/50">{t('legendNote')}</li>
        </ul>
      </section>

      {cars.length === 0 ? <Banner kind="info">{t('noCars')}</Banner> : (
        <div className="overflow-x-auto rounded-card bg-surface shadow-soft" data-testid="calendar">
          <div className="min-w-180">
            <div className="flex border-b border-brand-primary/10 text-center text-[11px] text-ink/60">
              <div className="w-36 shrink-0 p-2 text-left font-semibold">{t('colCar')}</div>
              <div className="flex flex-1">{Array.from({ length: cols }, (_, i) => (
                <div key={i} className={`flex-1 border-l border-brand-primary/10 py-1.5 ${!isDay && range.days[i] === range.today ? 'bg-brand-light font-bold text-brand-primary' : ''}`}>
                  {colLabel(i)}{!isDay && range.view === 'week' ? <span className="block">{weekday.format(new Date(`${range.days[i]}T00:00:00Z`))}</span> : null}
                </div>))}</div>
            </div>
            {cars.map((car) => {
              const mine = events.filter((e) => e.carId === car.id);
              return (
                <div key={car.id} className="flex border-b border-brand-primary/5 last:border-0" data-testid="car-row">
                  <div className="w-36 shrink-0 p-2 text-sm"><p className="truncate font-medium">{car.name}</p><p className="truncate text-[11px] text-ink/50">{car.license_plate}</p></div>
                  <div className="relative h-12 flex-1" style={gridBg}>
                    {mine.map((e) => {
                      const pos = layoutEvent(e.startAt, e.endAt, range.from, range.to);
                      if (!pos) return null;
                      const cancelled = e.kind === 'cancelled';
                      const style = { left: `${pos.left}%`, width: `${pos.width}%`, top: cancelled ? '58%' : '10%', height: cancelled ? '34%' : '78%' };
                      const cls = `absolute flex items-center overflow-hidden px-1.5 text-[11px] font-semibold leading-none ${KIND_STYLE[e.kind]} ${pos.clippedStart ? '' : 'rounded-l'} ${pos.clippedEnd ? '' : 'rounded-r'}`;
                      const label = e.kind === 'maintenance' ? t('maintenance') : (e.bookingNumber ?? '');
                      const tip = `${label} · ${formatDateTime(e.startAt)} → ${formatDateTime(e.endAt)}${e.customerName && canSeeBookings ? ` · ${e.customerName}` : ''}`;
                      return e.bookingId && canSeeBookings
                        ? <Link key={e.key} href={q({ event: e.bookingId }) as never} title={tip} data-testid="cal-event" data-kind={e.kind} className={cls} style={style}>{pos.width > 9 ? label : ''}</Link>
                        : <span key={e.key} title={tip} data-testid="cal-event" data-kind={e.kind} className={cls} style={style}>{pos.width > 9 ? label : ''}</span>;
                    })}
                  </div>
                </div>);
            })}
          </div>
        </div>)}
      {events.length === 0 && cars.length > 0 ? <p className="text-sm text-ink/60">{t('empty')}</p> : null}

      {sel ? (
        <section className="rounded-card border border-brand-secondary/30 bg-surface p-5 shadow-soft" aria-labelledby="p-h" data-testid="event-panel">
          <div className="flex items-start justify-between gap-3">
            <div><h2 id="p-h" className="font-semibold text-brand-primary">{t('panelTitle')}</h2><p className="mt-1 font-bold" data-testid="panel-number">{sel.booking.booking_number}</p></div>
            <Link href={q({ event: null }) as never} className="text-sm text-ink/60 hover:underline">{t('closePanel')}</Link>
          </div>
          <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
            <div><dt className="text-xs text-ink/60">{t('customer')}</dt><dd className="font-medium">{`${sel.customer.first_name} ${sel.customer.last_name}`.trim() || '—'}<br /><span className="text-xs text-ink/60">{sel.customer.phone ?? ''}</span></dd></div>
            <div><dt className="text-xs text-ink/60">{t('carLabel')}</dt><dd className="font-medium">{sel.car.name}</dd></div>
            <div><dt className="text-xs text-ink/60">{t('period')}</dt><dd className="font-medium">{formatDateTime(sel.booking.pickup_at)}<br />→ {formatDateTime(sel.booking.return_at)}</dd></div>
          </dl>
          <Link href={`/admin/bookings/${sel.booking.id}`} className="mt-3 inline-block text-sm font-semibold text-brand-secondary hover:underline">{t('open')}</Link>
          {selActions?.edit ? (
            <form action={rescheduleFromCalendarAction} className="mt-4 grid gap-3 border-t border-brand-primary/10 pt-4 sm:grid-cols-2">
              <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={sel.booking.id} /><input type="hidden" name="carId" value={sel.booking.car_id} />
              <input type="hidden" name="view" value={range.view} /><input type="hidden" name="date" value={range.anchor} />
              {filters.car ? <input type="hidden" name="car" value={filters.car} /> : null}{filters.category ? <input type="hidden" name="category" value={filters.category} /> : null}<input type="hidden" name="status" value={filters.status} />
              <h3 className="font-semibold text-brand-primary sm:col-span-2">{t('moveTitle')}</h3><p className="text-xs text-ink/60 sm:col-span-2">{t('moveHelp')}</p>
              <div><label htmlFor="mv-p" className={lab}>{t('pickup')}</label><input id="mv-p" type="datetime-local" name="pickup" required defaultValue={utcToBangkokLocalInput(sel.booking.pickup_at)} className={inputClass} /></div>
              <div><label htmlFor="mv-r" className={lab}>{t('return')}</label><input id="mv-r" type="datetime-local" name="return" required defaultValue={utcToBangkokLocalInput(sel.booking.return_at)} className={inputClass} /></div>
              <div className="sm:col-span-2"><label htmlFor="mv-why" className={lab}>{t('reason')}</label><input id="mv-why" name="reason" required maxLength={500} className={inputClass} /></div>
              <div className="sm:col-span-2"><ConfirmSubmitButton confirmMessage={t('moveConfirm')}>{t('move')}</ConfirmSubmitButton></div>
            </form>) : <p className="mt-3 text-xs text-ink/55">{t('notMovable')}</p>}
        </section>) : null}
    </div>
  );
}
