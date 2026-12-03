import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { asLocale } from '@/lib/car-format';
import { getContactInfo } from '@/services/content.service';
import { ContactForm } from '@/components/forms/contact-form';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'pages.contact' }))('title') };
}
export default async function ContactPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const l = asLocale(locale);
  const t = await getTranslations('pages.contact');
  const c = await getContactInfo();
  const rows = [
    { Icon: Phone, label: t('phone'), value: c.phone, href: c.phone ? `tel:${c.phone.replace(/[^\d+]/g, '')}` : undefined },
    { Icon: Mail, label: t('email'), value: c.email, href: c.email ? `mailto:${c.email}` : undefined },
    { Icon: MessageCircle, label: t('line'), value: c.line },
    { Icon: MapPin, label: t('address'), value: l === 'en' ? c.address_en ?? c.address_th : c.address_th ?? c.address_en },
    { Icon: Clock, label: t('hours'), value: l === 'en' ? c.hours_en ?? c.hours_th : c.hours_th ?? c.hours_en },
  ].filter((r) => r.value);
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold text-brand-primary">{t('title')}</h1>
      <p className="mt-3 text-ink/70">{t('intro')}</p>
      {rows.length === 0 ? <p className="mt-8 rounded-card bg-surface p-6 text-ink/70 shadow-soft">{t('empty')}</p> : (
        <ul className="mt-8 space-y-3">
          {rows.map(({ Icon, label, value, href }) => (
            <li key={label} className="flex items-start gap-4 rounded-card bg-surface p-5 shadow-soft">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-light text-brand-primary"><Icon className="size-5" aria-hidden /></span>
              <div><p className="text-xs text-ink/60">{label}</p>{href ? <a href={href} className="font-medium text-brand-primary hover:underline">{value}</a> : <p className="font-medium">{value}</p>}</div>
            </li>
          ))}
        </ul>
      )}
      <section className="mt-10 rounded-card bg-surface p-6 shadow-soft sm:p-8">
  <h2 className="mb-4 text-xl font-bold text-brand-primary">{t('form.title')}</h2>
  <ContactForm locale={locale} />
</section>
    </main>
  );
}
