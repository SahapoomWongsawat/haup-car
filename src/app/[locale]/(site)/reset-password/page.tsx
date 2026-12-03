import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { Card } from '@/components/forms/field';
import { ResetForm } from '@/components/auth/reset-form';
import { getAccess } from '@/lib/auth/access';

export default async function ResetPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  // The recovery link (via /auth/callback) already created a session; no session => expired/invalid link.
  if (!(await getAccess()).user) redirect(`/${locale}/login?error=INVALID_LINK`);
  const t = await getTranslations('auth.reset');
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <Card title={t('title')} subtitle={t('subtitle')}><ResetForm /></Card>
    </main>
  );
}
