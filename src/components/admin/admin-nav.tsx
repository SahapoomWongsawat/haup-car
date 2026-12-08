'use client';

import { useLinkStatus } from 'next/link';
import {
  BarChart3, CalendarDays, CarFront, FileCheck2, History, LayoutDashboard, Mail, ShieldCheck, ClipboardList, Users, Wrench, type LucideIcon,
} from 'lucide-react';
import { Link, usePathname } from '@/i18n/navigation';

export type AdminNavIcon = 'dashboard' | 'reports' | 'bookings' | 'calendar' | 'documents' | 'customers' | 'notifications' | 'cars' | 'maintenance' | 'staff' | 'audit';
export type AdminNavItem = { href: string; label: string; icon: AdminNavIcon };
export type AdminNavGroup = { key: string; label: string; items: AdminNavItem[] };

const ICONS: Record<AdminNavIcon, LucideIcon> = {
  dashboard: LayoutDashboard, reports: BarChart3, bookings: ClipboardList, calendar: CalendarDays, documents: FileCheck2,
  customers: Users, notifications: Mail, cars: CarFront, maintenance: Wrench, staff: ShieldCheck, audit: History,
};

/** Spinner on the link being navigated to, so the click feels acknowledged immediately. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`ml-auto size-3.5 shrink-0 rounded-full border-2 border-brand-secondary border-t-transparent transition-opacity ${pending ? 'animate-spin opacity-100' : 'opacity-0'}`} />;
}

export function AdminNav({ groups, label }: { groups: AdminNavGroup[]; label: string }) {
  const pathname = usePathname();
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return (
    <nav aria-label={label}>
      {/* Mobile / tablet: one scrollable strip, groups separated by a thin divider. */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 md:hidden [&::-webkit-scrollbar]:hidden">
        {groups.map((g, gi) => (
          <div key={g.key} className="flex shrink-0 items-center gap-1">
            {gi > 0 ? <span className="mx-1 h-5 w-px bg-brand-primary/15" aria-hidden /> : null}
            {g.items.map((n) => {
              const Icon = ICONS[n.icon];
              const active = isActive(n.href);
              return (
                <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}
                  className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition-colors ${active ? 'bg-brand-primary text-white' : 'text-brand-primary hover:bg-brand-light'}`}>
                  <Icon className="size-4" aria-hidden />{n.label}
                </Link>
              );
            })}
          </div>
        ))}
      </div>

      {/* Desktop: grouped sidebar. */}
      <div className="hidden space-y-5 md:block">
        {groups.map((g) => (
          <section key={g.key} aria-labelledby={`nav-${g.key}`}>
            <h2 id={`nav-${g.key}`} className="px-3 pb-1.5 text-xs font-semibold text-ink/45">{g.label}</h2>
            <ul className="space-y-0.5">
              {g.items.map((n) => {
                const Icon = ICONS[n.icon];
                const active = isActive(n.href);
                return (
                  <li key={n.href}>
                    <Link href={n.href} aria-current={active ? 'page' : undefined}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-brand-primary text-white shadow-sm shadow-brand-primary/20' : 'text-brand-primary hover:bg-brand-light'}`}>
                      <Icon className={`size-4 shrink-0 ${active ? 'text-white' : 'text-brand-secondary'}`} aria-hidden />
                      <span className="min-w-0 truncate">{n.label}</span>
                      <Pending />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </nav>
  );
}
