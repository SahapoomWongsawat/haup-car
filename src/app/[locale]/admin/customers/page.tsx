import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Search } from 'lucide-react';
import { Pagination } from '@/components/cars/pagination';
import { Banner, inputClass } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { PageHeading } from '@/components/layout/page-heading';
import { Button, buttonVariants } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requirePermission } from '@/lib/auth/session';
import { asLocale } from '@/lib/car-format';
import { formatDate, formatTHB } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { listCustomers } from '@/services/admin-customer.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminCustomersPage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission('customer.view', locale, `/${locale}/admin/customers`);
  const sp = await searchParams;
  const q = one(sp.q)?.trim().slice(0, 80) || undefined;
  const rawPage = Number(one(sp.page)); const page = Number.isInteger(rawPage) && rawPage >= 1 && rawPage <= 10_000 ? rawPage : 1;
  const t = await getTranslations({ locale, namespace: 'adminCustomers' });
  const res = await settle(listCustomers({ q, page }), null);
  const data = res.value; const l = asLocale(locale);
  const th = 'whitespace-nowrap p-3 text-xs font-semibold uppercase text-ink/60';
  return (
    <div className="min-w-0 space-y-5">
      <PageHeading title={t('title')} subtitle={t('subtitle')} />
      <form method="get" className="flex flex-col gap-3 rounded-card bg-surface p-4 shadow-soft sm:flex-row sm:items-end" role="search">
        <div className="flex-1"><label htmlFor="c-q" className="mb-1 block text-xs font-semibold text-ink/70">{t('searchLabel')}</label>
          <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/40" aria-hidden /><input id="c-q" name="q" defaultValue={q} maxLength={80} placeholder={t('searchPlaceholder')} className={`${inputClass} pl-10`} /></div></div>
        <Button type="submit">{t('apply')}</Button>
        <Link href="/admin/customers" className={buttonVariants({ variant: 'ghost' })}>{t('reset')}</Link>
      </form>
      {res.failed || !data ? <LoadError locale={locale} /> : (<>
        <p className="text-sm text-ink/60" data-testid="count">{t('count', { count: data.total })}</p>
        {data.rows.length === 0 ? <Banner kind="info">{t('none')}</Banner> : (
          <div className="overflow-x-auto rounded-card bg-surface shadow-soft">
            <table className="w-full min-w-240 text-left text-sm">
              <thead className="border-b border-brand-primary/10"><tr>
                <th className={th}>{t('col.name')}</th><th className={th}>{t('col.phone')}</th><th className={th}>{t('col.email')}</th><th className={th}>{t('col.bookings')}</th>
                <th className={th}>{t('col.open')}</th><th className={th}>{t('col.paid')}</th><th className={th}>{t('col.joined')}</th><th className={th}>{t('col.status')}</th><th className={th} />
              </tr></thead>
              <tbody>{data.rows.map((c) => (
                <tr key={c.id} className="border-b border-brand-primary/5 last:border-0 hover:bg-brand-light/40" data-testid="customer-row">
                  <td className="p-3 font-medium">{`${c.first_name} ${c.last_name}`.trim() || '—'}</td>
                  <td className="whitespace-nowrap p-3">{c.phone ?? '—'}</td>
                  <td className="max-w-56 break-all p-3">{c.email}</td>
                  <td className="p-3">{c.bookings_count}</td><td className="p-3">{c.open_bookings}</td>
                  <td className="whitespace-nowrap p-3">{c.total_paid === null ? '—' : formatTHB(c.total_paid, l)}</td>
                  <td className="whitespace-nowrap p-3 text-xs text-ink/60">{formatDate(c.created_at)}</td>
                  <td className="p-3"><span className={c.is_active ? 'text-success' : 'text-danger'}>{c.is_active ? t('active') : t('suspended')}</span></td>
                  <td className="p-3"><Link href={`/admin/customers/${c.id}`} className="font-semibold text-brand-secondary hover:underline">{t('view')}</Link></td>
                </tr>))}</tbody>
            </table>
          </div>)}
        <Pagination locale={locale} page={Math.min(page, data.pages)} pages={data.pages} pathname="/admin/customers" query={q ? { q } : {}} />
      </>)}
    </div>
  );
}
