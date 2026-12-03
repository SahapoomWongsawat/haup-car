import { getTranslations } from 'next-intl/server';
import { Link } from '@/i18n/navigation';
import { Logo } from './logo';

export async function Footer({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'footer' });
  const n = await getTranslations({ locale, namespace: 'nav' });
  const a = 'group inline-flex w-fit items-center gap-1 text-white/65 transition-all hover:translate-x-1 hover:text-white';
  const head = 'mb-4 text-xs font-semibold uppercase tracking-[0.18em] text-gold';
  return (
    <footer className="relative overflow-hidden bg-brand-navy text-white/80">
      <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-brand-secondary/20 blur-3xl" aria-hidden />
      <div className="pointer-events-none absolute -bottom-32 -left-20 size-72 rounded-full bg-brand-primary/50 blur-3xl" aria-hidden />
      <div className="relative mx-auto grid max-w-7xl gap-10 px-4 py-14 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.6fr_1fr_1fr]">
        <div>
          <Logo light />
          <p className="mt-4 max-w-xs leading-relaxed text-white/65">{t('tagline')}</p>
        </div>
        <nav aria-label={t('links')} className="flex flex-col gap-2.5">
          <p className={head}>{t('links')}</p>
          <Link href="/cars" className={a}>{n('cars')}</Link>
          <Link href="/about" className={a}>{n('about')}</Link>
          <Link href="/faq" className={a}>{n('faq')}</Link>
          <Link href="/contact" className={a}>{n('contact')}</Link>
        </nav>
        <nav aria-label={t('legal')} className="flex flex-col gap-2.5">
          <p className={head}>{t('legal')}</p>
          <Link href="/terms" className={a}>{n('terms')}</Link>
          <Link href="/privacy" className={a}>{n('privacy')}</Link>
        </nav>
      </div>
      <div className="relative border-t border-white/10 py-5 text-center text-xs text-white/50">© {new Date().getFullYear()} HAUP CAR. {t('rights')}.</div>
    </footer>
  );
}
