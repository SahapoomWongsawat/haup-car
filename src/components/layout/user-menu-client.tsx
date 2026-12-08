'use client';

import { useEffect, useRef } from 'react';
import { Bell, ChevronDown, ClipboardList, LayoutDashboard, LogOut, UserRound } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { logoutAction } from '@/actions/auth.actions';
import { useHeaderMenu } from './header-menu-context';

const item = 'flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-ink transition-colors hover:bg-brand-light hover:text-brand-primary';
const icon = 'size-4 shrink-0 text-brand-secondary';

export function UserMenuClient({ locale, label, initial, isStaff, labels }: {
  locale: string;
  label: string;
  initial: string;
  isStaff: boolean;
  labels: { bookings: string; notifications: string; profile: string; admin: string; logout: string };
}) {
  const { activeMenu, toggleMenu, closeMenu } = useHeaderMenu();
  const open = activeMenu === 'user-menu';
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') closeMenu(); };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeMenu]);

  const closeOnNavigate = () => closeMenu();
  return (
    <div className="relative" ref={root}>
      <button type="button" aria-expanded={open} aria-haspopup="menu" onClick={() => toggleMenu('user-menu')} className="flex h-10 items-center gap-2 rounded-xl border border-brand-primary/15 bg-white px-2.5 text-sm font-medium text-brand-primary transition-colors hover:bg-brand-light">
        <span className="grid size-6 place-items-center rounded-full bg-linear-to-br from-brand-secondary to-brand-primary text-xs font-bold text-white">{initial}</span>
        <span className="hidden max-w-28 truncate sm:inline">{label}</span>
        <ChevronDown className={`hidden size-3.5 text-brand-primary/55 transition-transform duration-200 sm:block ${open ? 'rotate-180' : ''}`} aria-hidden />
      </button>
      {open ? <div role="menu" className="absolute right-0 z-60 mt-2 w-60 origin-top-right rounded-2xl border border-brand-primary/10 bg-white p-1.5 shadow-lift animate-[menu-enter_180ms_cubic-bezier(0.2,0.8,0.2,1)_both]">
        <p className="truncate px-3 pb-2 pt-2 text-xs font-semibold text-ink/45">{label}</p>
        <Link role="menuitem" href="/bookings" onClick={closeOnNavigate} className={item}><ClipboardList className={icon} aria-hidden />{labels.bookings}</Link>
        <Link role="menuitem" href="/notifications" onClick={closeOnNavigate} className={item}><Bell className={icon} aria-hidden />{labels.notifications}</Link>
        <Link role="menuitem" href="/profile" onClick={closeOnNavigate} className={item}><UserRound className={icon} aria-hidden />{labels.profile}</Link>
        {isStaff ? <Link role="menuitem" href="/admin/dashboard" onClick={closeOnNavigate} className={`${item} mt-1 border-t border-brand-primary/8 pt-3`}><LayoutDashboard className={icon} aria-hidden />{labels.admin}</Link> : null}
        <form action={logoutAction} className="mt-1 border-t border-brand-primary/8 pt-1">
          <input type="hidden" name="locale" value={locale} />
          <button role="menuitem" type="submit" className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm text-danger transition-colors hover:bg-danger/8"><LogOut className="size-4 shrink-0" aria-hidden />{labels.logout}</button>
        </form>
      </div> : null}
    </div>
  );
}
