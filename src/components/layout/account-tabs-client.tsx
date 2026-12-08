'use client';

import { Bell, ClipboardList, UserRound, type LucideIcon } from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';

const ICONS: Record<'bookings' | 'notifications' | 'profile', LucideIcon> = { bookings: ClipboardList, notifications: Bell, profile: UserRound };

export function AccountTabsClient({ items, label }: { items: { href: '/bookings' | '/notifications' | '/profile'; key: 'bookings' | 'notifications' | 'profile'; label: string }[]; label: string }) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="mb-6 flex gap-1 overflow-x-auto rounded-2xl border border-brand-primary/10 bg-surface p-1.5 shadow-soft [&::-webkit-scrollbar]:hidden">
      {items.map((n) => {
        const Icon = ICONS[n.key];
        const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
        return (
          <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}
            className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${active ? 'bg-brand-primary text-white shadow-sm shadow-brand-primary/20' : 'text-brand-primary hover:bg-brand-light'}`}>
            <Icon className="size-4" aria-hidden />{n.label}
          </Link>
        );
      })}
    </nav>
  );
}
