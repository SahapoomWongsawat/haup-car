import { getTranslations } from 'next-intl/server';
import { getAccess } from '@/lib/auth/access';
import { settle } from '@/lib/utils/safe';
import { getUnreadCount, listMyNotifications } from '@/services/notification.service';
import { notificationTypeKey, notificationView } from '@/lib/notification-display';
import { NotificationBellClient, type NotificationPreview } from './notification-bell-client';

/** Server-rendered notification preview keeps private notification data out of shared caches. */
export async function NotificationBell({ locale }: { locale: string }) {
  const access = await getAccess();
  if (!access.user) return null;
  const t = await getTranslations({ locale, namespace: 'notifications' });
  const [{ value: count }, { value: result }] = await Promise.all([
    settle(getUnreadCount(), 0),
    settle(listMyNotifications(access.user.id, { page: 1, unreadOnly: false }), { items: [] as Awaited<ReturnType<typeof listMyNotifications>>['items'], total: 0, pages: 1 }),
  ]);
  const tr = t as unknown as (key: string, values?: Record<string, string>) => string;
  const items: NotificationPreview[] = result.items.slice(0, 5).map((item) => {
    const key = notificationTypeKey(item.type);
    const view = notificationView(item.type, item.payload);
    return {
      id: item.id,
      title: tr(`types.${key}.title`),
      body: tr(`types.${key}.body`, { number: view.bookingNumber || '—' }),
      createdAt: item.created_at,
      unread: !item.read_at,
      href: view.href ?? '/notifications',
    };
  });
  return <NotificationBellClient locale={locale} count={count} items={items} labels={{ bell: t('bell'), bellUnread: t('bellUnread', { count }), title: t('title'), empty: t('empty'), viewAll: t('viewAll') }} />;
}
