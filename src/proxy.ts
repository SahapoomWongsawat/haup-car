import createIntlMiddleware from 'next-intl/middleware';
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { routing } from './i18n/routing';
import { SESSION_ONLY_COOKIE, applySessionPolicy } from './lib/supabase/cookies';

const intl = createIntlMiddleware(routing);

/** Paths (without locale prefix) that require a signed-in user. Real authorization happens server-side + RLS. */
const AUTH_REQUIRED = [
  /^\/admin(\/|$)/, /^\/profile(\/|$)/, /^\/bookings(\/|$)/, /^\/notifications(\/|$)/,
  /^\/booking-confirmation(\/|$)/, /^\/cars\/[^/]+\/book(\/|$)/, // booking requires sign-in; `next` keeps the chosen dates
];

export default async function proxy(request: NextRequest) {
  const response = intl(request);
  if (response.headers.get('location')) return response; // locale redirect (/ -> /th)

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return response; // /api/health reports misconfiguration; pages fail fast in getPublicEnv()

  // Refresh the Supabase session cookie. getUser() validates the JWT with the Auth server.
  const supabase = createServerClient(url, anon, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list) =>
        list.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, applySessionPolicy(options, request.cookies.get(SESSION_ONLY_COOKIE)?.value === '1')),
        ),
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [, maybeLocale, ...rest] = request.nextUrl.pathname.split('/');
  const locale = (routing.locales as readonly string[]).includes(maybeLocale ?? '') ? maybeLocale! : routing.defaultLocale;
  const path = '/' + rest.join('/');

  if (!user && AUTH_REQUIRED.some((re) => re.test(path))) {
    const login = new URL(`/${locale}/login`, request.url);
    login.searchParams.set('next', request.nextUrl.pathname + request.nextUrl.search);
    return NextResponse.redirect(login);
  }
  return response;
}

export const config = {
  // Skip API routes, /auth/callback, Next internals and files with extensions
  matcher: ['/((?!api|auth|trpc|_next|_vercel|.*\\..*).*)'],
};
