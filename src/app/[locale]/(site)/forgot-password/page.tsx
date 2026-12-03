import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Card } from '@/components/forms/field';
import { ForgotForm } from '@/components/auth/forgot-form';

export default async function ForgotPasswordPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('auth.forgot');
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <Card title={t('title')} subtitle={t('subtitle')}><ForgotForm /></Card>
    </main>
  );
}
