import { setRequestLocale } from 'next-intl/server';
import { Header } from '@/components/layout/header';
import { Footer } from '@/components/layout/footer';
import { ChatWidget } from '@/components/chat/chat-widget';
import { LiveRefresh } from '@/components/live/live-refresh';
import { getAccess } from '@/lib/auth/access';

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const access = await getAccess();
  return (
    <>
      {access.user && access.role === 'customer' ? (
        <LiveRefresh name="customer" tables={[{ table: 'notifications', filter: `user_id=eq.${access.user.id}` }, { table: 'bookings', filter: `user_id=eq.${access.user.id}` }, { table: 'payments' }, { table: 'customer_documents', filter: `user_id=eq.${access.user.id}` }]} />
      ) : null}
      <Header locale={locale} />
      <div className="min-h-[60dvh]">{children}</div>
      <Footer locale={locale} />
      <ChatWidget locale={locale} visible={!access.isStaffMember} signedIn={access.role === 'customer'} />
    </>
  );
}
