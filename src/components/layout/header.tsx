import { getTranslations } from 'next-intl/server';
import { Logo } from './logo';
import { LocaleSwitcher } from './locale-switcher';
import { DesktopNav, MobileNav, type NavItem } from './nav-links';
import { NotificationBell } from './notification-bell';
import { MobileAuthLinks, UserMenu } from './user-menu';
import { HeaderMenuProvider } from './header-menu-context';

const NAV = [
  { href: '/', key: 'home' }, { href: '/cars', key: 'cars' }, { href: '/about', key: 'about' },
  { href: '/faq', key: 'faq' }, { href: '/contact', key: 'contact' },
] as const;

export async function Header({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'nav' });
  const items: NavItem[] = NAV.map((n) => ({ href: n.href, label: t(n.key) }));
  return (
    <header className="site-header glass sticky top-0 z-40 border-b border-brand-primary/10">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:h-[4.5rem] sm:px-6">
        <Logo />
        <DesktopNav items={items} label={t('mainMenu')} />
        <HeaderMenuProvider>
        <div className="flex items-center gap-2 sm:gap-3">
          <LocaleSwitcher />
          <NotificationBell locale={locale} />
          <UserMenu locale={locale} />
          <MobileNav items={items} label={t('menu')} menuLabel={t('menu')} closeLabel={t('menu')}>
            <MobileAuthLinks locale={locale} />
          </MobileNav>
        </div>
        </HeaderMenuProvider>
      </div>
    </header>
  );
}
