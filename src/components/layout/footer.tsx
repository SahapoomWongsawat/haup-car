import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';

export async function Footer({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'footer' });
  const n = await getTranslations({ locale, namespace: 'nav' });
  const a = 'text-white/70 hover:text-white';
  return (
    <footer className="border-t border-brand-primary/10 bg-brand-navy text-white/80">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-sm sm:grid-cols-3 sm:px-6">
        <div><p className="text-lg font-bold text-white">HAUP CAR</p><p className="mt-2 max-w-xs">{t('tagline')}</p></div>
        <nav aria-label={t('links')} className="flex flex-col gap-2"><p className="font-semibold text-white">{t('links')}</p>
          <Link href="/cars" className={a}>{n('cars')}</Link><Link href="/about" className={a}>{n('about')}</Link><Link href="/faq" className={a}>{n('faq')}</Link><Link href="/contact" className={a}>{n('contact')}</Link></nav>
        <nav aria-label={t('legal')} className="flex flex-col gap-2"><p className="font-semibold text-white">{t('legal')}</p>
          <Link href="/terms" className={a}>{n('terms')}</Link><Link href="/privacy" className={a}>{n('privacy')}</Link></nav>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-white/60">© {new Date().getFullYear()} HAUP CAR. {t('rights')}.</div>
    </footer>
  );
}
