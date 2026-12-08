'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';
import { useHeaderMenu } from './header-menu-context';

export type NavItem = { href: string; label: string };

const isActive = (pathname: string, href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

/** Desktop navigation with an animated active underline. */
export function DesktopNav({ items, label }: { items: NavItem[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="hidden items-center gap-1 text-sm font-medium lg:flex">
      {items.map((n) => {
        const active = isActive(pathname, n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? 'page' : undefined}
            className={`group relative rounded-lg px-3.5 py-2 transition-colors ${active ? 'text-brand-secondary' : 'text-brand-primary hover:text-brand-secondary'}`}
          >
            {n.label}
            <span className={`absolute inset-x-3.5 -bottom-0.5 h-0.5 origin-left rounded-full bg-brand-secondary transition-transform duration-300 ${active ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'}`} aria-hidden />
          </Link>
        );
      })}
    </nav>
  );
}

/** Mobile drawer: closes on navigation, Escape, and locks background scroll. */
export function MobileNav({ items, label, menuLabel, closeLabel, children }: { items: NavItem[]; label: string; menuLabel: string; closeLabel: string; children?: ReactNode }) {
  const pathname = usePathname();
  const { activeMenu, toggleMenu, closeMenu } = useHeaderMenu();
  const open = activeMenu === 'mobile-nav';
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    closeMenu();
  }

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeMenu();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, closeMenu]);

  return (
    <div className="lg:hidden">
      <button
        type="button"
        onClick={() => toggleMenu('mobile-nav')}
        aria-expanded={open}
        aria-controls="mobile-nav"
        aria-label={open ? closeLabel : menuLabel}
        className="relative z-50 grid size-10 place-items-center rounded-xl border border-brand-primary/15 bg-white text-brand-primary transition-colors hover:bg-brand-light"
      >
        {open ? <X className="size-5" /> : <Menu className="size-5" />}
      </button>
      <div
        className={`fixed inset-0 z-40 bg-brand-navy/50 backdrop-blur-sm transition-opacity duration-300 ${open ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        onClick={closeMenu}
        aria-hidden
      />
      <nav
        id="mobile-nav"
        aria-label={label}
        inert={!open}
        className={`fixed inset-y-0 right-0 z-40 flex w-[min(20rem,86vw)] flex-col gap-1 bg-white px-4 pb-8 pt-20 transition-transform duration-300 ease-out ${open ? 'translate-x-0 shadow-2xl' : 'translate-x-full'}`}
      >
        {items.map((n, i) => {
          const active = isActive(pathname, n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              onClick={closeMenu}
              aria-current={active ? 'page' : undefined}
              style={{ transitionDelay: open ? `${80 + i * 45}ms` : '0ms' }}
              className={`rounded-xl px-4 py-3.5 text-base font-semibold transition-all duration-300 ${open ? 'translate-x-0 opacity-100' : 'translate-x-6 opacity-0'} ${active ? 'bg-brand-light text-brand-secondary' : 'text-brand-primary hover:bg-canvas'}`}
            >
              {n.label}
            </Link>
          );
        })}
        {children}
      </nav>
    </div>
  );
}
