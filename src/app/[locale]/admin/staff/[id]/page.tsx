import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft } from 'lucide-react';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { Link } from '@/i18n/navigation';
import { PageHeading } from '@/components/layout/page-heading';
import { getAccess } from '@/lib/auth/access';
import { requirePermission } from '@/lib/auth/session';
import { PERMISSIONS } from '@/lib/permissions/keys';
import { getOverrides, getRoleDefaults, getUserById } from '@/services/staff.service';
import { savePermissionsAction, setActiveAction, setRoleAction } from '@/actions/staff.actions';

export default async function StaffMemberPage({ params, searchParams }: { params: Promise<{ locale: string; id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const { locale, id } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  await requirePermission('staff.manage', locale, `/${locale}/admin/staff/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [t, tr, tp, te] = await Promise.all([getTranslations('staff'), getTranslations('roles'), getTranslations('permissions'), getTranslations('errors')]);
  const [member, access] = await Promise.all([getUserById(id), getAccess()]);
  if (!member) notFound();
  const [overrides, defaults] = await Promise.all([getOverrides(id), getRoleDefaults(member.role_key)]);
  const isSelf = member.user_id === access.user?.id;
  const roles = access.role === 'super_admin' ? ['super_admin', 'admin', 'staff', 'customer'] : ['admin', 'staff', 'customer'];
  const card = 'rounded-card bg-surface p-6 shadow-soft';
  const memberName = `${member.first_name} ${member.last_name}`.trim() || member.email;
  const memberSummary = `${member.email} · ${tr(member.role_key as never)} · ${member.is_active ? t('active') : t('suspended')}`;
  return (
    <div className="space-y-6">
      <PageHeading title={memberName} subtitle={memberSummary} actions={<Button asChild variant="ghost" className="text-white hover:bg-white/10"><Link href="/admin/staff"><ArrowLeft className="size-4" aria-hidden />{t('back')}</Link></Button>} />
      {sp.ok ? <Banner kind="success">{t('ok')}</Banner> : null}
      {sp.error ? <Banner kind="error">{te(sp.error as never)}</Banner> : null}
      {isSelf ? <Banner kind="info">{t('selfNote')}</Banner> : null}

      <section className={card}>
        <h2 className="mb-3 font-semibold">{t('role')}</h2>
        <form action={setRoleAction} className="flex flex-col gap-3 sm:flex-row">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="userId" value={member.user_id} />
          <SelectField name="role" defaultValue={member.role_key} disabled={isSelf} wrapperClassName="sm:w-60">{roles.map((r) => <option key={r} value={r}>{tr(r as never)}</option>)}</SelectField>
          <Button type="submit" disabled={isSelf}>{t('saveRole')}</Button>
        </form>
      </section>

      <section className={card}>
        <form action={setActiveAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="userId" value={member.user_id} />
          <input type="hidden" name="active" value={member.is_active ? '0' : '1'} />
          {member.is_active ? <input name="reason" required disabled={isSelf} placeholder={t('reasonPlaceholder')} aria-label={t('reason')} className={inputClass} /> : null}
          <Button type="submit" variant={member.is_active ? 'danger' : 'primary'} disabled={isSelf}>{member.is_active ? t('suspend') : t('activate')}</Button>
        </form>
      </section>

      <section className={card}>
        <h2 className="font-semibold">{t('permissions')}</h2>
        <p className="mb-4 text-sm text-ink/60">{t('permissionsHelp')}</p>
        <form action={savePermissionsAction}>
          <input type="hidden" name="locale" value={locale} /><input type="hidden" name="userId" value={member.user_id} />
          <div className="divide-y divide-brand-primary/5">
            {PERMISSIONS.map((p) => {
              const v = overrides[p] === undefined ? 'inherit' : overrides[p] ? 'grant' : 'deny';
              return (
                <div key={p} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div><p className="text-sm font-medium">{tp(p)}</p><p className="text-xs text-ink/50">{p} · {t('roleDefault')}: {defaults.has(p) || member.role_key === 'super_admin' ? t('allowed') : t('notAllowed')}</p></div>
                  <SelectField name={`perm.${p}`} defaultValue={v} disabled={isSelf || member.role_key === 'super_admin'} aria-label={tp(p)} wrapperClassName="sm:w-44">
                    <option value="inherit">{t('inherit')}</option><option value="grant">{t('grant')}</option><option value="deny">{t('deny')}</option>
                  </SelectField>
                </div>
              );
            })}
          </div>
          <Button type="submit" className="mt-4" disabled={isSelf || member.role_key === 'super_admin'}>{t('savePermissions')}</Button>
        </form>
      </section>
    </div>
  );
}
