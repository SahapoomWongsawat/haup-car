import { getTranslations } from 'next-intl/server';
import { Mail, MapPin, Phone } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { getContactInfo, type ContactInfo } from '@/services/content.service';
import { Logo } from './logo';

async function safeContact(): Promise<ContactInfo | null> {
  try {
    return await getContactInfo();
  } catch {
    return null; // footer must never break a page
  }
}

export async function Footer({ locale }: { locale: string }) {
  const [t, n, contact] = await Promise.all([
    getTranslations({ locale, namespace: 'footer' }),
    getTranslations({ locale, namespace: 'nav' }),
    safeContact(),
  ]);
  const address = contact ? (locale === 'th' ? contact.address_th : contact.address_en) : null;
  const a = 'inline-flex w-fit text-white/70 transition-colors hover:text-white';
  const head = 'mb-4 text-sm font-semibold text-gold';
  const row = 'flex items-start gap-2.5 text-white/70';
  return (
    <footer className="bg-brand-navy text-white/80">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.5fr_1fr_1fr_1fr_1.4fr]">
        <div className="sm:col-span-2 lg:col-span-1">
          <Logo light />
          <p className="mt-4 max-w-xs leading-relaxed text-white/65">{t('tagline')}</p>
        </div>
        <nav aria-label={t('rent')} className="flex flex-col gap-3">
          <p className={head}>{t('rent')}</p>
          <Link href="/cars" className={a}>{n('cars')}</Link>
          <Link href="/bookings" className={a}>{n('bookings')}</Link>
          <Link href="/profile" className={a}>{t('account')}</Link>
        </nav>
        <nav aria-label={t('support')} className="flex flex-col gap-3">
          <p className={head}>{t('support')}</p>
          <Link href="/faq" className={a}>{n('faq')}</Link>
          <Link href="/about" className={a}>{n('about')}</Link>
          <Link href="/contact" className={a}>{n('contact')}</Link>
        </nav>
        <nav aria-label={t('legal')} className="flex flex-col gap-3">
          <p className={head}>{t('legal')}</p>
          <Link href="/terms" className={a}>{n('terms')}</Link>
          <Link href="/privacy" className={a}>{n('privacy')}</Link>
        </nav>
        <div className="flex flex-col gap-3">
          <p className={head}>{t('contactTitle')}</p>
          {contact?.phone ? <p className={row}><Phone className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /><a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="hover:text-white">{contact.phone}</a></p> : null}
          {contact?.email ? <p className={row}><Mail className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /><a href={`mailto:${contact.email}`} className="break-all hover:text-white">{contact.email}</a></p> : null}
          {address ? <p className={row}><MapPin className="mt-0.5 size-4 shrink-0 text-gold" aria-hidden /><span>{address}</span></p> : null}
          {!contact?.phone && !contact?.email && !address ? <Link href="/contact" className={a}>{n('contact')}</Link> : null}
        </div>
      </div>
      <div className="border-t border-white/10 py-5 text-center text-xs text-white/50">© {new Date().getFullYear()} HAUP CAR. {t('rights')}.</div>
    </footer>
  );
}
