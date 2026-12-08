import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';
import { getAccess } from '@/lib/auth/access';
import { UserMenuClient } from './user-menu-client';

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
    <UserMenuClient locale={locale} label={label} initial={label.charAt(0).toUpperCase()} isStaff={a.isStaffMember} labels={{ bookings: t('bookings'), notifications: t('notifications'), profile: t('profile'), admin: t('admin'), logout: t('logout') }} />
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
