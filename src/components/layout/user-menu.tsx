import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';
import { getAccess } from '@/lib/auth/access';
import { logoutAction } from '@/actions/auth.actions';

export async function UserMenu({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'nav' });
  const a = await getAccess();
  if (!a.user)
    return (
      <div className="flex items-center gap-2">
        <Link href="/login" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>{t('login')}</Link>
        <Link href="/register" className={buttonVariants({ size: 'sm' })}>{t('register')}</Link>
      </div>
    );
  const label = a.firstName || a.user.email || t('account');
  return (
    <details className="relative">
      <summary className="flex h-9 cursor-pointer list-none items-center gap-2 rounded-xl border border-brand-primary/15 bg-white px-3 text-sm font-medium text-brand-primary">
        <span className="grid size-6 place-items-center rounded-full bg-brand-light text-xs">{label.charAt(0).toUpperCase()}</span>
        <span className="max-w-28 truncate">{label}</span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-52 rounded-xl border border-brand-primary/10 bg-white p-1.5 shadow-soft">
        <Link href="/profile" className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-light">{t('profile')}</Link>
        {a.isStaffMember ? <Link href="/admin/dashboard" className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-light">{t('admin')}</Link> : null}
        <form action={logoutAction}>
          <input type="hidden" name="locale" value={locale} />
          <button type="submit" className="w-full rounded-lg px-3 py-2 text-left text-sm text-danger hover:bg-danger/10">{t('logout')}</button>
        </form>
      </div>
    </details>
  );
}
