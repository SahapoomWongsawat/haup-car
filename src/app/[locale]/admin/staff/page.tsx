import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Banner, inputClass } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { requirePermission } from '@/lib/auth/session';
import { getAccess } from '@/lib/auth/access';
import { formatDateTime } from '@/lib/utils/datetime';
import { listStaff } from '@/services/staff.service';
import { grantRoleAction } from '@/actions/staff.actions';

export default async function StaffPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  await requirePermission('staff.manage', locale, `/${locale}/admin/staff`);
  const [t, tr, te] = await Promise.all([getTranslations('staff'), getTranslations('roles'), getTranslations('errors')]);
  const [rows, access] = await Promise.all([listStaff(), getAccess()]);
  const assignable = access.role === 'super_admin' ? ['admin', 'staff', 'super_admin'] : ['admin', 'staff'];
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold text-brand-primary">{t('title')}</h1><p className="text-sm text-ink/70">{t('subtitle')}</p></div>
      {sp.ok ? <Banner kind="success">{t('ok')}</Banner> : null}
      {sp.error ? <Banner kind="error">{te(sp.error as never)}</Banner> : null}

      <section className="rounded-card bg-surface p-6 shadow-soft">
        <h2 className="font-semibold">{t('add')}</h2>
        <p className="mb-4 text-sm text-ink/60">{t('addHelp')}</p>
        <form action={grantRoleAction} className="flex flex-col gap-3 sm:flex-row">
          <input type="hidden" name="locale" value={locale} />
          <input name="email" type="email" required placeholder={t('email')} aria-label={t('email')} className={inputClass} />
          <select name="role" aria-label={t('role')} className={`${inputClass} sm:w-48`}>{assignable.map((r) => <option key={r} value={r}>{tr(r)}</option>)}</select>
          <Button type="submit">{t('addSubmit')}</Button>
        </form>
      </section>

      <section className="overflow-x-auto rounded-card bg-surface shadow-soft">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-brand-primary/10 text-xs uppercase text-ink/60">
            <tr><th className="p-4">{t('name')}</th><th className="p-4">{t('email')}</th><th className="p-4">{t('role')}</th><th className="p-4">{t('status')}</th><th className="p-4">{t('lastLogin')}</th><th className="p-4" /></tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.user_id} className="border-b border-brand-primary/5 last:border-0">
                <td className="p-4 font-medium">{`${r.first_name} ${r.last_name}`.trim() || '-'}</td>
                <td className="p-4">{r.email}</td>
                <td className="p-4">{tr(r.role_key as never)}</td>
                <td className="p-4"><span className={r.is_active ? 'text-success' : 'text-danger'}>{r.is_active ? t('active') : t('suspended')}</span></td>
                <td className="p-4">{r.last_sign_in_at ? formatDateTime(r.last_sign_in_at) : t('never')}</td>
                <td className="p-4"><Link href={`/admin/staff/${r.user_id}`} className="font-medium text-brand-secondary hover:underline">{t('manage')}</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
}
