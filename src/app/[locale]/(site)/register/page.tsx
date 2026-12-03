import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { Card } from '@/components/forms/field';
import { RegisterForm } from '@/components/auth/register-form';
import { getAccess } from '@/lib/auth/access';
import { safeNextPath } from '@/lib/utils/safe-redirect';

export default async function RegisterPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const next = safeNextPath(sp.next, `/${locale}`);
  if ((await getAccess()).user) redirect(next);
  const t = await getTranslations('auth.register');
  return (
    <main className="mx-auto max-w-lg px-4 py-12">
      <Card title={t('title')} subtitle={t('subtitle')}><RegisterForm next={next} /></Card>
    </main>
  );
}
