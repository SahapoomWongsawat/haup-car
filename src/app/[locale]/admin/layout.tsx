import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Header } from '@/components/layout/header';
import { getAccess } from '@/lib/auth/access';
import { requireUser } from '@/lib/auth/session';
import { AdminNav } from '@/components/admin/admin-nav';
import { LiveRefresh } from '@/components/live/live-refresh';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser(locale, `/${locale}/admin/dashboard`);
  const access = await getAccess();
  if (!access.isStaffMember) notFound(); // customers & suspended users: pretend /admin does not exist
  const t = await getTranslations('admin');
  const nav = [
    { href: '/admin/dashboard', label: t('dashboard'), show: true },
    { href: '/admin/bookings', label: t('bookings'), show: access.permissions.includes('booking.view') },
    { href: '/admin/calendar', label: t('calendar'), show: access.permissions.includes('calendar.view') },
    { href: '/admin/maintenance', label: t(access.permissions.includes('maintenance.manage') ? 'maintenance.manage' : 'maintenance.view'), show: access.permissions.includes('maintenance.view') },
    { href: '/admin/customers', label: t('customers'), show: access.permissions.includes('customer.view') },
    { href: '/admin/documents', label: t('documents'), show: access.permissions.includes('document.review') },
    { href: '/admin/notifications', label: t('notifications'), show: access.permissions.includes('notification.manage') },
    { href: '/admin/reports', label: t('reports'), show: access.permissions.includes('report.view') },
    { href: '/admin/audit', label: t('audit'), show: access.permissions.includes('audit.view') },
    { href: '/admin/cars', label: t('cars'), show: access.permissions.includes('car.view') },
    { href: '/admin/staff', label: t('staff'), show: access.permissions.includes('staff.manage') },
  ].filter((n) => n.show);
  return (
    <>
      <LiveRefresh name="admin" tables={[{ table: 'bookings' }, { table: 'payments' }, { table: 'customer_documents' }, { table: 'maintenance_periods' }, { table: 'cars' }, { table: 'notifications', filter: `user_id=eq.${access.user?.id}` }]} />
      <div className="print:hidden"><Header locale={locale} /></div>
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row">
        <aside className="md:w-56 md:shrink-0 print:hidden">
          <div className="rounded-card border border-brand-primary/10 bg-surface p-2 shadow-soft md:sticky md:top-24">
            <p className="px-3 pb-2 pt-2 text-xs font-semibold text-ink/50">{t('title')}</p>
            <AdminNav items={nav.map(({ href, label }) => ({ href, label }))} />
          </div>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </>
  );
}
