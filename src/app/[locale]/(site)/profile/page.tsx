import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeading } from '@/components/layout/page-heading';
import { AccountTabs } from '@/components/layout/account-tabs';
import { EmailForm, PasswordForm, ProfileForm } from '@/components/customer/profile-forms';
import { DocumentUpload } from '@/components/customer/document-upload';
import { Banner } from '@/components/forms/field';
import { requireUser } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic'; // always fresh from the DB

export default async function ProfilePage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const user = await requireUser(locale, `/${locale}/profile`);
  const supabase = await createClient();
  const t = await getTranslations('profile');
  const { data: p, error: profileError } = await supabase.from('profiles').select('first_name,last_name,phone,locale,customer_type').eq('id', user.id).maybeSingle();
  if (profileError || !p) {
    return <main className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <PageHeading title={t('title')} />
      <Banner kind="error">{t('loadError', { code: profileError?.code ?? 'PROFILE_MISSING' })}</Banner>
    </main>;
  }
  const { data: documents, error: documentsError } = await supabase.from('customer_documents').select('type,side,status,expiry_date,issuing_country,doc_number_masked').eq('user_id', user.id).order('created_at', { ascending: false });
  const section = 'rounded-card bg-surface p-6 shadow-soft sm:p-8';
  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <AccountTabs locale={locale} />
      <PageHeading title={t('title')} className="mb-0" />
      <section className={section}><h2 className="mb-4 font-semibold">{t('info')}</h2>
        <ProfileForm defaults={{ firstName: p.first_name, lastName: p.last_name, phone: p.phone ?? '', locale: p.locale === 'en' ? 'en' : 'th' }} /></section>
      <section className={section}><h2 className="mb-4 font-semibold">{t('documents.title')}</h2>
        {documentsError ? <Banner kind="error">{documentsError.code === '42703' ? t('documents.schemaPending') : t('documents.loadError', { code: documentsError.code ?? 'UNKNOWN' })}</Banner> : <DocumentUpload key={`${user.id}:${p.customer_type}`} userId={user.id} customerType={p.customer_type === 'foreign' ? 'foreign' : 'thai'} documents={documents ?? []} />}</section>
      <section className={section}><h2 className="mb-4 font-semibold">{t('emailSection')}</h2><EmailForm currentEmail={user.email ?? ''} /></section>
      <section className={section}><h2 className="mb-4 font-semibold">{t('passwordSection')}</h2><PasswordForm /></section>
    </main>
  );
}
