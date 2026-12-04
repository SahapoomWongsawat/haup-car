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
      <div className="hidden items-center gap-2 sm:flex">
        <Link href="/login" className={buttonVariants({ variant: 'ghost', size: 'sm' })}>{t('login')}</Link>
        <Link href="/register" className={buttonVariants({ size: 'sm' })}>{t('register')}</Link>
      </div>
    );
  const label = a.firstName || a.user.email || t('account');
  return (
    <details className="group relative">
      <summary className="flex h-10 cursor-pointer list-none items-center gap-2 rounded-xl border border-brand-primary/15 bg-white px-2.5 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-light [&::-webkit-details-marker]:hidden">
        <span className="grid size-6 place-items-center rounded-full bg-linear-to-br from-brand-secondary to-brand-primary text-xs font-bold text-white">{label.charAt(0).toUpperCase()}</span>
        <span className="hidden max-w-28 truncate sm:inline">{label}</span>
      </summary>
      <div className="absolute right-0 z-50 mt-2 w-56 origin-top-right animate-fade-in rounded-2xl border border-brand-primary/10 bg-white p-1.5 shadow-lift">
        <Link href="/bookings" className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-light">{t('bookings')}</Link>
        <Link href="/notifications" className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-light">{t('notifications')}</Link>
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

/** Guest-only auth links shown inside the mobile drawer (the header row has no room for them). */
export async function MobileAuthLinks({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'nav' });
  const a = await getAccess();
  if (a.user) return null;
  return (
    <div className="mt-auto grid grid-cols-2 gap-3 border-t border-brand-primary/10 pt-5 sm:hidden">
      <Link href="/login" className={buttonVariants({ variant: 'outline', size: 'md' })}>{t('login')}</Link>
      <Link href="/register" className={buttonVariants({ size: 'md' })}>{t('register')}</Link>
    </div>
  );
}
