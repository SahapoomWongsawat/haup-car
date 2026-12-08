'use client';

import { useEffect, useRef } from 'react';
import { Bell, Check, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { useHeaderMenu } from './header-menu-context';

export type NotificationPreview = {
  id: string;
  title: string;
  body: string;
  createdAt: string;
  unread: boolean;
  href: string;
};

export function NotificationBellClient({
  locale,
  count,
  items,
  labels,
}: {
  locale: string;
  count: number;
  items: NotificationPreview[];
  labels: { bell: string; bellUnread: string; title: string; empty: string; viewAll: string };
}) {
  const { activeMenu, toggleMenu, closeMenu } = useHeaderMenu();
  const open = activeMenu === 'notifications';
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) closeMenu();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeMenu();
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, closeMenu]);

  const date = (value: string) => new Intl.DateTimeFormat(locale === 'th' ? 'th-TH' : 'en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Bangkok',
  }).format(new Date(value));

  return (
    <div className="relative" ref={root}>
      <button
        type="button"
        aria-label={count > 0 ? labels.bellUnread : labels.bell}
        aria-expanded={open}
        aria-controls="notification-popover"
        onClick={() => toggleMenu('notifications')}
        className="relative grid size-10 place-items-center rounded-xl border border-brand-primary/12 bg-white/80 text-brand-primary shadow-sm transition hover:border-brand-secondary/35 hover:bg-brand-light focus-visible:outline-offset-2"
      >
        <Bell className="size-[18px]" aria-hidden />
        {count > 0 ? <span data-testid="unread-count" className="absolute -right-1.5 -top-1.5 grid min-w-5 place-items-center rounded-full border-2 border-white bg-danger px-1 text-[10px] font-bold leading-4 text-white">{count > 99 ? '99+' : count}</span> : null}
      </button>
      {open ? (
        <section id="notification-popover" aria-label={labels.title} className="fixed inset-x-3 top-[4.5rem] z-60 mx-auto flex max-h-[calc(100dvh-5.5rem)] flex-col overflow-hidden rounded-[1.35rem] border border-brand-primary/10 bg-white shadow-lift animate-[menu-enter_180ms_cubic-bezier(0.2,0.8,0.2,1)_both] sm:inset-x-auto sm:right-6 sm:top-[5.25rem] sm:mx-0 sm:w-[min(25rem,calc(100vw-3rem))]">
          <header className="flex shrink-0 items-center justify-between border-b border-brand-primary/8 bg-linear-to-br from-white to-brand-light/50 px-5 py-4">
            <div className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-xl bg-brand-primary text-white shadow-sm"><Bell className="size-4" aria-hidden /></span><h2 className="text-[15px] font-bold text-brand-navy">{labels.title}</h2></div>
            {count > 0 ? <span className="rounded-full bg-brand-light px-2.5 py-1 text-[11px] font-semibold text-brand-primary">{count > 99 ? '99+' : count}</span> : null}
          </header>
          {items.length ? <ul className="min-h-0 divide-y divide-brand-primary/7 overflow-y-auto">
            {items.map((item) => <li key={item.id}>
              <Link href={item.href} onClick={closeMenu} className="group flex gap-3.5 px-5 py-4 transition hover:bg-brand-light/45">
                <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${item.unread ? 'bg-brand-secondary/12 text-brand-secondary' : 'bg-slate-100 text-slate-400'}`}>
                  {item.unread ? <span className="size-2 rounded-full bg-brand-secondary" /> : <Check className="size-4" aria-hidden />}
                </span>
                <span className="min-w-0 flex-1"><span className="flex items-start justify-between gap-2"><span className={`line-clamp-2 text-sm leading-5 ${item.unread ? 'font-bold text-brand-navy' : 'font-semibold text-ink'}`}>{item.title}</span><ChevronRight className="mt-0.5 size-4 shrink-0 text-ink/25 transition group-hover:translate-x-0.5 group-hover:text-brand-secondary" aria-hidden /></span><span className="mt-1 block text-[13px] leading-[1.65] text-ink/65">{item.body}</span><time className="mt-2 block text-[11px] text-ink/45">{date(item.createdAt)}</time></span>
              </Link>
            </li>)}
          </ul> : <p className="px-5 py-12 text-center text-sm text-ink/55">{labels.empty}</p>}
          <footer className="shrink-0 border-t border-brand-primary/8 bg-slate-50/70 p-2.5"><Link href="/notifications" onClick={closeMenu} className="flex items-center justify-center rounded-xl px-3 py-3 text-[13px] font-bold text-brand-primary transition hover:bg-brand-light">{labels.viewAll}<ChevronRight className="ml-1 size-4" aria-hidden /></Link></footer>
        </section>
      ) : null}
    </div>
  );
}
