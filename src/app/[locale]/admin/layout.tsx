import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Header } from '@/components/layout/header';
import { getAccess } from '@/lib/auth/access';
import type { Permission } from '@/lib/permissions/keys';
import { requireUser } from '@/lib/auth/session';
import { AdminNav, type AdminNavGroup, type AdminNavItem } from '@/components/admin/admin-nav';
import { LiveRefresh } from '@/components/live/live-refresh';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requireUser(locale, `/${locale}/admin/dashboard`);
  const access = await getAccess();
  if (!access.isStaffMember) notFound(); // customers & suspended users: pretend /admin does not exist
  const t = await getTranslations('admin');
  const can = (p: Permission) => access.permissions.includes(p);
  const item = (href: string, label: string, icon: AdminNavItem['icon'], show: boolean) => ({ href, label, icon, show });
  // Grouped by the job the staff member is doing; empty groups disappear.
  const groups: AdminNavGroup[] = [
    { key: 'overview', label: t('groups.overview'), items: [
      item('/admin/dashboard', t('dashboard'), 'dashboard', true),
      item('/admin/reports', t('reports'), 'reports', can('report.view')),
    ] },
    { key: 'rentals', label: t('groups.rentals'), items: [
      item('/admin/bookings', t('bookings'), 'bookings', can('booking.view')),
      item('/admin/calendar', t('calendar'), 'calendar', can('calendar.view')),
      item('/admin/documents', t('documents'), 'documents', can('document.review')),
    ] },
    { key: 'customers', label: t('groups.customers'), items: [
      item('/admin/customers', t('customers'), 'customers', can('customer.view')),
      item('/admin/notifications', t('notifications'), 'notifications', can('notification.manage')),
    ] },
    { key: 'fleet', label: t('groups.fleet'), items: [
      item('/admin/cars', t('cars'), 'cars', can('car.view')),
      item('/admin/maintenance', t(can('maintenance.manage') ? 'maintenance.manage' : 'maintenance.view'), 'maintenance', can('maintenance.view')),
    ] },
    { key: 'system', label: t('groups.system'), items: [
      item('/admin/staff', t('staff'), 'staff', can('staff.manage')),
      item('/admin/audit', t('audit'), 'audit', can('audit.view')),
    ] },
  ]
    .map((g) => ({ ...g, items: g.items.filter((n) => n.show).map(({ href, label, icon }) => ({ href, label, icon })) }))
    .filter((g) => g.items.length > 0);
  return (
    <>
      <LiveRefresh name="admin" tables={[{ table: 'bookings' }, { table: 'payments' }, { table: 'customer_documents' }, { table: 'maintenance_periods' }, { table: 'cars' }, { table: 'notifications', filter: `user_id=eq.${access.user?.id}` }]} />
      <div className="print:hidden"><Header locale={locale} /></div>
      <div className="mx-auto flex max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 md:flex-row md:gap-8 md:py-8">
        <aside className="md:w-60 md:shrink-0 print:hidden">
          <div className="rounded-card border border-brand-primary/10 bg-surface p-2 shadow-soft md:sticky md:top-24 md:p-3">
            <p className="hidden px-3 pb-3 pt-2 text-base font-bold text-brand-navy md:block">{t('title')}</p>
            <AdminNav groups={groups} label={t('title')} />
          </div>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </>
  );
}
