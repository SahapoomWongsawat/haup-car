'use client';

import { useLinkStatus } from 'next/link';
import { Link, usePathname } from '@/i18n/navigation';

export type AdminNavItem = { href: string; label: string };

/** Shows a spinner on the link being navigated to, so the click feels acknowledged immediately. */
function Pending() {
  const { pending } = useLinkStatus();
  return <span aria-hidden className={`ml-auto size-3.5 shrink-0 rounded-full border-2 border-brand-secondary border-t-transparent transition-opacity ${pending ? 'animate-spin opacity-100' : 'opacity-0'}`} />;
}

export function AdminNav({ items }: { items: AdminNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav className="flex gap-1 overflow-x-auto md:flex-col">
      {items.map((n) => {
        const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
        return (
          <Link
            key={n.href}
            href={n.href}
            aria-current={active ? 'page' : undefined}
            className={`flex items-center gap-2 whitespace-nowrap rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${active ? 'bg-brand-light text-brand-secondary' : 'text-brand-primary hover:bg-brand-light'}`}
          >
            {n.label}
            <Pending />
          </Link>
        );
      })}
    </nav>
  );
}
