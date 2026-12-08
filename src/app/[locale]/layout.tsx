import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { notFound } from 'next/navigation';
import { hasLocale, NextIntlClientProvider } from 'next-intl';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { routing } from '@/i18n/routing';
import '../globals.css';
import { getAccess } from '@/lib/auth/access';
import { AdminChatWidget } from '@/components/chat/admin-chat-widget';

// Self-hosted Noto Sans Thai (OFL licence): no runtime/build dependency on Google Fonts.
const notoThai = localFont({
  src: [
    { path: '../fonts/noto-sans-thai-latin-wght-normal.woff2', weight: '100 900', style: 'normal' },
    { path: '../fonts/noto-sans-thai-thai-wght-normal.woff2', weight: '100 900', style: 'normal' },
  ],
  variable: '--font-noto-thai',
  display: 'swap',
});

export function generateStaticParams() {
  return routing.locales.map((locale) => ({ locale }));
}

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: 'meta' });
  const site = process.env.NEXT_PUBLIC_SITE_URL;
  return {
    metadataBase: site ? new URL(site) : undefined,
    title: { default: t('title'), template: '%s | HAUP CAR' },
    description: t('description'),
    alternates: { languages: Object.fromEntries(routing.locales.map((l) => [l, `/${l}`])) },
    openGraph: { title: t('title'), description: t('description'), siteName: 'HAUP CAR', locale: locale === 'th' ? 'th_TH' : 'en_US', type: 'website' },
  };
}

export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const access = await getAccess();
  return (
    <html lang={locale} className={notoThai.variable}>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider>
          {children}
          {access.permissions.includes('chat.manage') && access.user ? <AdminChatWidget locale={locale} currentUserId={access.user.id} /> : null}
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
