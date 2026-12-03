import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { Header } from '@/components/layout/header';
import { Link } from '@/i18n/navigation';
import { getAccess } from '@/lib/auth/access';
import { requireUser } from '@/lib/auth/session';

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
    { href: '/admin/staff', label: t('staff'), show: access.permissions.includes('staff.manage') },
  ].filter((n) => n.show);
  return (
    <>
      <Header locale={locale} />
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 py-8 sm:px-6 md:flex-row">
        <aside className="md:w-56 md:shrink-0">
          <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wide text-ink/50">{t('title')}</p>
          <nav className="flex gap-1 md:flex-col">
            {nav.map((n) => (
              <Link key={n.href} href={n.href} className="rounded-xl px-3 py-2 text-sm font-medium text-brand-primary hover:bg-brand-light">{n.label}</Link>
            ))}
          </nav>
        </aside>
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </>
  );
}
