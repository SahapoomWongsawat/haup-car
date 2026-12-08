import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { requirePermission } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { PageHeading } from '@/components/layout/page-heading';
import { inputClass } from '@/components/forms/field';
import { Button, buttonVariants } from '@/components/ui/button';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const get = (v: string | string[] | undefined, fallback: string) => Array.isArray(v) ? v[0] ?? fallback : v ?? fallback;
const validDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(`${v}T00:00:00Z`));
type Summary = { granularity: string; can_see_money: boolean; bookings: Record<string, number>; customers_new: number; money: { received: number; refunded: number; outstanding: number } | null; series: { label: string; bookings: number; completed: number; received: number | null }[]; top_cars: { id: string; name: string; bookings: number }[] };

export default async function AdminReportsPage({ params, searchParams }: Props) {
  const { locale } = await params; setRequestLocale(locale);
  await requirePermission('report.view', locale, `/${locale}/admin/reports`);
  const [t, sp, supabase] = await Promise.all([getTranslations({ locale, namespace: 'adminReports' }), searchParams, createClient()]);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Bangkok' }).format(new Date());
  const defaultFrom = `${today.slice(0, 8)}01`;
  const from = get(sp.from, defaultFrom); const to = get(sp.to, today);
  const acceptable = validDate(from) && validDate(to) && from <= to;
  const fromIso = `${from}T00:00:00+07:00`; const toIso = `${to}T23:59:59.999+07:00`;
  const { data, error } = acceptable ? await supabase.rpc('admin_report_summary', { p_from: fromIso, p_to: toIso }) : { data: null, error: new Error('Invalid date range') };
  const summary = data as unknown as Summary | null;
  const money = (amount: number) => new Intl.NumberFormat(locale === 'th' ? 'th-TH' : 'en-US', { style: 'currency', currency: 'THB', maximumFractionDigits: 2 }).format(amount);
  return <main className="space-y-5"><PageHeading title={t('title')} subtitle={t('subtitle')} actions={acceptable ? <Link href={`/admin/reports/export?from=${from}&to=${to}` as never} className={buttonVariants({ variant: 'secondary', size: 'sm' })}>{t('export')}</Link> : undefined}/>
    <form method="get" className="flex flex-wrap items-end gap-3 rounded-card bg-surface p-4 shadow-soft"><div><label htmlFor="report-from" className="mb-1 block text-xs font-semibold">{t('from')}</label><input id="report-from" name="from" type="date" value={from} required className={inputClass}/></div><div><label htmlFor="report-to" className="mb-1 block text-xs font-semibold">{t('to')}</label><input id="report-to" name="to" type="date" value={to} required className={inputClass}/></div><Button type="submit">{t('apply')}</Button></form>
    {error || !summary ? <p role="alert" className="rounded-xl border border-red-300 bg-red-50 p-4 font-semibold text-red-900">{t('loadError')}</p> : <>
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[[t('bookings'),summary.bookings.total],[t('newCustomers'),summary.customers_new],[t('completed'),summary.bookings.completed],[t('cancelled'),summary.bookings.cancelled]].map(([label,value])=><article key={label} className="rounded-card bg-surface p-5 shadow-soft"><p className="text-sm text-ink/60">{label}</p><p className="mt-2 text-2xl font-bold text-brand-primary">{Number(value).toLocaleString(locale)}</p></article>)}</section>
      {summary.money ? <section className="grid gap-3 sm:grid-cols-3">{[[t('received'),summary.money.received],[t('refunded'),summary.money.refunded],[t('outstanding'),summary.money.outstanding]].map(([label,value])=><article key={label} className="rounded-card bg-brand-light p-5"><p className="text-sm">{label}</p><p className="mt-2 text-xl font-bold">{money(Number(value))}</p></article>)}</section> : null}
      <section className="rounded-card bg-surface p-5 shadow-soft"><h2 className="font-semibold">{t('trend')}</h2><div className="mt-3 overflow-x-auto"><table className="w-full min-w-[500px] text-left text-sm"><thead><tr className="border-b text-xs text-ink/60"><th className="p-3">{t('period')}</th><th className="p-3">{t('bookings')}</th><th className="p-3">{t('completed')}</th>{summary.can_see_money ? <th className="p-3">{t('received')}</th> : null}</tr></thead><tbody>{summary.series.map(row=><tr key={row.label} className="border-b border-brand-primary/10"><td className="p-3">{row.label}</td><td className="p-3">{row.bookings}</td><td className="p-3">{row.completed}</td>{summary.can_see_money ? <td className="p-3">{money(row.received ?? 0)}</td> : null}</tr>)}</tbody></table></div></section>
      <section className="rounded-card bg-surface p-5 shadow-soft"><h2 className="font-semibold">{t('topCars')}</h2>{summary.top_cars.length ? <ol className="mt-3 space-y-2">{summary.top_cars.map((car,i)=><li key={car.id} className="flex justify-between border-b border-brand-primary/10 py-2"><span>{i+1}. {car.name}</span><strong>{t('bookingCount',{count:car.bookings})}</strong></li>)}</ol> : <p className="mt-3 text-sm text-ink/60">{t('empty')}</p>}</section>
    </>}
  </main>;
}
