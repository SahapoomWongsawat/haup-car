import { getTranslations, setRequestLocale } from 'next-intl/server';
import { AlertCircle, CarFront, Gauge, Users, Wallet } from 'lucide-react';
import { BarChart, HBars } from '@/components/admin/bar-chart';
import { inputClass } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requirePermission } from '@/lib/auth/session';
import { asLocale } from '@/lib/car-format';
import { DASHBOARD_RANGES, resolveDashboardRange } from '@/lib/dashboard-range';
import { formatTHB } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { settle } from '@/lib/utils/safe';
import { getDashboard } from '@/services/admin-dashboard.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

function Stat({ label, value, hint, tone = 'default', icon }: { label: string; value: string; hint?: string; tone?: 'default' | 'warn'; icon?: React.ReactNode }) {
  return (
    <div className="rounded-card border border-brand-primary/10 bg-surface p-4 shadow-soft" data-testid="stat">
      <div className="flex items-center justify-between text-xs text-ink/60"><span>{label}</span>{icon}</div>
      <p className={`mt-1 text-2xl font-bold ${tone === 'warn' ? 'text-warning' : 'text-brand-primary'}`}>{value}</p>
      {hint ? <p className="mt-1 text-[11px] leading-snug text-ink/50">{hint}</p> : null}
    </div>
  );
}

export default async function AdminDashboard({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission('booking.view', locale, `/${locale}/admin/dashboard`);
  const range = resolveDashboardRange(await searchParams, nowMs());
  const t = await getTranslations({ locale, namespace: 'adminDashboard' });
  const res = await settle(getDashboard(range.from, range.to), null);
  const d = res.value; const l = asLocale(locale);
  const thb = (n: number) => formatTHB(n, l);
  const tabs = DASHBOARD_RANGES.filter((r) => r !== 'custom');
  const chip = 'rounded-full border px-3.5 py-1.5 text-sm font-semibold transition-colors';
  const card = 'rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft';
  const tr = t as unknown as (k: string, v?: Record<string, string | number>) => string;

  return (
    <div className="min-w-0 space-y-6">
      <PageHeading title={t('title')} subtitle={t('subtitle')} />
      <section className="space-y-3 rounded-card bg-surface p-4 shadow-soft" aria-label="period">
        <nav className="flex flex-wrap gap-2">
          {tabs.map((r) => (
            <Link key={r} href={`/admin/dashboard?range=${r}`} aria-current={range.key === r ? 'page' : undefined}
              className={`${chip} ${range.key === r ? 'border-brand-primary bg-brand-primary text-white' : 'border-brand-primary/15 bg-white text-brand-primary hover:bg-brand-light'}`}>{tr(`range.${r}`)}</Link>
          ))}
        </nav>
        <form method="get" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="range" value="custom" />
          <div><label htmlFor="d-from" className="mb-1 block text-xs font-semibold text-ink/70">{t('from')}</label><input id="d-from" type="date" name="from" defaultValue={range.fromDate} className={inputClass} /></div>
          <div><label htmlFor="d-to" className="mb-1 block text-xs font-semibold text-ink/70">{t('to')}</label><input id="d-to" type="date" name="to" defaultValue={range.toDate} className={inputClass} /></div>
          <Button type="submit" variant={range.key === 'custom' ? 'primary' : 'outline'}>{t('apply')}</Button>
        </form>
        <p className="text-xs text-ink/55" data-testid="period">{t('period', { from: range.fromDate, to: range.toDate })}</p>
      </section>

      {res.failed || !d ? <LoadError locale={locale} /> : (<>
        {d.pending_all_time > 0 ? (
          <Link href="/admin/bookings?status=pending&sort=created_at&dir=asc" className="flex items-center justify-between gap-3 rounded-card border border-warning/30 bg-warning/10 p-4 text-sm hover:bg-warning/15">
            <span className="flex items-center gap-2 font-semibold text-warning"><AlertCircle className="size-5" aria-hidden />{t('pendingAll')}: <span data-testid="pending-all">{d.pending_all_time}</span></span>
            <span className="font-semibold text-brand-secondary">{t('reviewPending')} →</span>
          </Link>) : null}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="fleet and customers">
          <Stat label={t('cars.total')} value={String(d.cars.total)} icon={<CarFront className="size-4" aria-hidden />} />
          <Stat label={t('cars.available')} value={String(d.cars.available)} />
          <Stat label={t('cars.unavailable')} value={String(d.cars.unavailable)} />
          <Stat label={t('utilization')} value={`${d.utilization_pct}%`} hint={t('utilizationHelp')} icon={<Gauge className="size-4" aria-hidden />} />
          <Stat label={t('customers.total')} value={String(d.customers.total)} icon={<Users className="size-4" aria-hidden />} />
          <Stat label={t('customers.new')} value={String(d.customers.new)} />
        </section>

        <section aria-label="bookings"><div className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
          <Stat label={t('bookings.total')} value={String(d.bookings.total)} />
          <Stat label={t('bookings.pending')} value={String(d.bookings.pending)} tone={d.bookings.pending > 0 ? 'warn' : 'default'} />
          <Stat label={t('bookings.approved')} value={String(d.bookings.approved)} />
          <Stat label={t('bookings.completed')} value={String(d.bookings.completed)} />
          <Stat label={t('bookings.cancelled')} value={String(d.bookings.cancelled)} />
          <Stat label={t('bookings.rejected')} value={String(d.bookings.rejected)} />
        </div></section>

        {d.money ? (
          <section className="grid gap-3 sm:grid-cols-3" aria-label="money">
            <Stat label={t('money.received')} value={thb(d.money.received)} hint={t('money.receivedHelp')} icon={<Wallet className="size-4" aria-hidden />} />
            <Stat label={t('money.booked')} value={thb(d.money.booked)} hint={t('money.bookedHelp')} />
            <Stat label={t('money.outstanding')} value={thb(d.money.outstanding)} hint={t('money.outstandingHelp')} tone={d.money.outstanding > 0 ? 'warn' : 'default'} />
          </section>) : <p className="text-sm text-ink/60">{t('money.hidden')}</p>}

        <div className="grid gap-5 lg:grid-cols-2">
          {d.money ? <section className={card}><h2 className="mb-3 font-semibold text-brand-primary">{d.granularity === 'month' ? t('charts.revenueMonth') : t('charts.revenueDay')}</h2>
            <BarChart title={t('charts.revenue')} data={d.series.map((s) => ({ label: s.label, value: s.revenue ?? 0 }))} format={thb} /></section> : null}
          <section className={card}><h2 className="mb-3 font-semibold text-brand-primary">{t('charts.bookings')}</h2>
            <BarChart title={t('charts.bookings')} data={d.series.map((s) => ({ label: s.label, value: s.bookings }))} format={(n) => String(n)} /></section>
          <section className={card}><h2 className="mb-3 font-semibold text-brand-primary">{t('charts.popularTypes')}</h2>
            {d.categories.length === 0 ? <p className="text-sm text-ink/60">{t('charts.empty')}</p> : <HBars data={d.categories.map((c) => ({ label: locale === 'th' ? c.name_th : c.name_en, value: c.count }))} format={(n) => t('charts.times', { count: n })} />}</section>
          <section className={card}><h2 className="mb-3 font-semibold text-brand-primary">{t('charts.topCars')}</h2>
            {d.top_cars.length === 0 ? <p className="text-sm text-ink/60">{t('charts.empty')}</p> : <HBars data={d.top_cars.map((c) => ({ label: c.name, value: c.count }))} format={(n) => t('charts.times', { count: n })} />}</section>
        </div>
      </>)}
    </div>
  );
}
