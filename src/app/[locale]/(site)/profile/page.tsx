import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { PageHeading } from '@/components/layout/page-heading';
import { EmailForm, PasswordForm, ProfileForm } from '@/components/customer/profile-forms';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic'; // always fresh from the DB

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/profile`);
  const supabase = await createClient();
  const { data: p } = await supabase.from('profiles').select('first_name,last_name,phone,locale').eq('id', user.id).maybeSingle();
  if (!p) notFound();
  const t = await getTranslations('profile');
  const section = 'rounded-card bg-surface p-6 shadow-soft sm:p-8';
  return (
    <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <PageHeading title={t('title')} />
      <section className={section}><h2 className="mb-4 font-semibold">{t('info')}</h2>
        <ProfileForm defaults={{ firstName: p.first_name, lastName: p.last_name, phone: p.phone ?? '', locale: p.locale === 'en' ? 'en' : 'th' }} /></section>
      <section className={section}><h2 className="mb-4 font-semibold">{t('emailSection')}</h2><EmailForm currentEmail={user.email ?? ''} /></section>
      <section className={section}><h2 className="mb-4 font-semibold">{t('passwordSection')}</h2><PasswordForm /></section>
    </main>
  );
}
