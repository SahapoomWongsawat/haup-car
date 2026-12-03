import { getTranslations } from 'next-intl/server';
import { Menu } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Logo } from './logo';
import { LocaleSwitcher } from './locale-switcher';
import { UserMenu } from './user-menu';

const NAV = [
  { href: '/', key: 'home' }, { href: '/cars', key: 'cars' }, { href: '/about', key: 'about' },
  { href: '/faq', key: 'faq' }, { href: '/contact', key: 'contact' },
] as const;

export async function Header({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'nav' });
  const link = 'text-brand-primary hover:text-brand-secondary';
  return (
    <header className="sticky top-0 z-40 border-b border-brand-primary/10 bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Logo />
        <nav aria-label={t('mainMenu')} className="hidden items-center gap-6 text-sm font-medium lg:flex">
          {NAV.map((n) => <Link key={n.key} href={n.href} className={link}>{t(n.key)}</Link>)}
        </nav>
        <div className="flex items-center gap-2 sm:gap-3">
          <LocaleSwitcher />
          <UserMenu locale={locale} />
          <details className="relative lg:hidden">
            <summary className="grid size-9 cursor-pointer list-none place-items-center rounded-xl border border-brand-primary/15 text-brand-primary" aria-label={t('menu')}><Menu className="size-5" /></summary>
            <nav aria-label={t('menu')} className="absolute right-0 z-50 mt-2 w-48 rounded-xl border border-brand-primary/10 bg-white p-1.5 shadow-soft">
              {NAV.map((n) => <Link key={n.key} href={n.href} className="block rounded-lg px-3 py-2 text-sm hover:bg-brand-light">{t(n.key)}</Link>)}
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
