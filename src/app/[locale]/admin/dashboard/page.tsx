import { getTranslations, setRequestLocale } from 'next-intl/server';
import { getAccess } from '@/lib/auth/access';
import { PageHeading } from '@/components/layout/page-heading';

export default async function AdminDashboard({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const a = await getAccess();
  const t = await getTranslations('admin');
  const tr = await getTranslations('roles');
  const tp = await getTranslations('permissions');
  return (
    <div className="space-y-6">
      <PageHeading title={t('welcome', { name: a.firstName || a.user?.email || '' })} />
      <section className="rounded-card bg-surface p-6 shadow-soft">
        <p className="text-sm text-ink/60">{t('yourRole')}</p>
        <p className="mt-1 inline-block rounded-lg bg-brand-light px-3 py-1 font-semibold text-brand-primary">{a.role ? tr(a.role) : '-'}</p>
        <h2 className="mt-6 font-semibold">{t('yourPermissions')}</h2>
        <ul className="mt-3 flex flex-wrap gap-2">
          {a.permissions.map((p) => <li key={p} className="rounded-lg bg-canvas px-3 py-1 text-sm">{tp(p)}</li>)}
        </ul>
      </section>
      <p className="text-sm text-ink/60">{t('soon')}</p>
    </div>
  );
}
