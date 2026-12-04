import { getTranslations } from 'next-intl/server';
import { Bell } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getAccess } from '@/lib/auth/access';
import { settle } from '@/lib/utils/safe';
import { getUnreadCount } from '@/services/notification.service';

/** Header bell for signed-in users. A failed count never breaks the header: it just shows no badge. */
export async function NotificationBell({ locale }: { locale: string }) {
  const a = await getAccess();
  if (!a.user) return null;
  const t = await getTranslations({ locale, namespace: 'notifications' });
  const { value: count } = await settle(getUnreadCount(), 0);
  return (
    <Link href="/notifications" aria-label={count > 0 ? t('bellUnread', { count }) : t('bell')}
      className="relative grid size-10 place-items-center rounded-xl border border-brand-primary/15 bg-white text-brand-primary transition-colors hover:bg-brand-light">
      <Bell className="size-5" aria-hidden />
      {count > 0 ? <span data-testid="unread-count" className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full bg-danger px-1 text-[11px] font-bold leading-5 text-white">{count > 99 ? '99+' : count}</span> : null}
    </Link>
  );
}
