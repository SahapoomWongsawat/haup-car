'use client';

import { useEffect, useRef } from 'react';
import { startTransition } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

export type LiveTable = { table: string; filter?: string };

type Props = {
  /** Tables to watch through Supabase Realtime (RLS still decides which rows this user receives). */
  tables?: LiveTable[];
  /** Fallback polling for visitors who cannot read the tables (e.g. anonymous public pages). 0 = off. */
  pollMs?: number;
  /** Channel name; must be unique per page. */
  name: string;
};

/**
 * Keeps server-rendered data fresh without a manual reload.
 * Any change on the watched tables (or a poll tick) triggers a debounced, non-blocking router.refresh():
 * client state (open dialogs, typed text, scroll) is preserved and the page updates in place.
 * Pauses while the tab is hidden and catches up as soon as it is visible again.
 */
export function LiveRefresh({ tables = [], pollMs = 0, name }: Props) {
  const router = useRouter();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const key = JSON.stringify(tables);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible') {
        dirty.current = true; // refresh when the user comes back
        return;
      }
      dirty.current = false;
      startTransition(() => router.refresh());
    };
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(refresh, 400); // coalesce bursts (a booking touches several tables)
    };

    const watched = JSON.parse(key) as LiveTable[];
    const supabase = watched.length ? createClient() : null;
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    if (supabase) {
      channel = supabase.channel(`live:${name}`);
      for (const t of watched) {
        channel = channel.on('postgres_changes', { event: '*', schema: 'public', table: t.table, ...(t.filter ? { filter: t.filter } : {}) }, schedule);
      }
      channel.subscribe();
    }

    const poll = pollMs > 0 ? setInterval(() => { if (document.visibilityState === 'visible') schedule(); }, pollMs) : null;
    const onVisible = () => { if (document.visibilityState === 'visible' && dirty.current) schedule(); };
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      if (poll) clearInterval(poll);
      if (timer.current) clearTimeout(timer.current);
      if (supabase && channel) void supabase.removeChannel(channel);
    };
  }, [key, name, pollMs, router]);

  return null;
}
