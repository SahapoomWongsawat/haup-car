import { getTranslations } from 'next-intl/server';
import { AccountTabsClient } from './account-tabs-client';

/** Shared switcher for the signed-in customer area: bookings, notifications, profile. */
export async function AccountTabs({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'nav' });
  return (
    <AccountTabsClient
      label={t('accountMenu')}
      items={[
        { href: '/bookings', key: 'bookings', label: t('bookings') },
        { href: '/notifications', key: 'notifications', label: t('notifications') },
        { href: '/profile', key: 'profile', label: t('profile') },
      ]}
    />
  );
}
