import { getTranslations, setRequestLocale } from 'next-intl/server';
import { redirect } from 'next/navigation';
import { Card } from '@/components/forms/field';
import { LoginForm } from '@/components/auth/login-form';
import { getAccess } from '@/lib/auth/access';
import { safeNextPath } from '@/lib/utils/safe-redirect';

export default async function LoginPage({ params, searchParams }: { params: Promise<{ locale: string }>; searchParams: Promise<{ next?: string; error?: string }> }) {
  const { locale } = await params;
  const sp = await searchParams;
  setRequestLocale(locale);
  const next = safeNextPath(sp.next, `/${locale}`);
  if ((await getAccess()).user) redirect(next);
  const t = await getTranslations('auth.login');
  return (
    <main className="mx-auto max-w-md px-4 py-12">
      <Card title={t('title')} subtitle={t('subtitle')}><LoginForm next={next} initialError={sp.error} /></Card>
    </main>
  );
}
