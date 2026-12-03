import 'server-only';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { getPublicEnv } from '@/lib/env';
import { SESSION_ONLY_COOKIE, applySessionPolicy } from './cookies';

/** Server client bound to the caller's session (cookies). Subject to RLS — use this by default. */
export async function createClient(opts: { sessionOnly?: boolean } = {}) {
  const env = getPublicEnv();
  const cookieStore = await cookies();
  const sessionOnly = opts.sessionOnly ?? cookieStore.get(SESSION_ONLY_COOKIE)?.value === '1';
  return createServerClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll(list) {
        try {
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, applySessionPolicy(options, sessionOnly)));
        } catch {
          // Called from a Server Component: cookies are refreshed by proxy.ts instead.
        }
      },
    },
  });
}
