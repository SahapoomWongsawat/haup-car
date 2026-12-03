import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { getPublicEnv } from '@/lib/env';
import { safeNextPath } from '@/lib/utils/safe-redirect';

export const dynamic = 'force-dynamic';

/** Email links (confirm signup, reset password, change email, invites) land here with ?code=...&next=/th/... */
export async function GET(request: NextRequest) {
  const site = getPublicEnv().NEXT_PUBLIC_SITE_URL;
  const next = safeNextPath(request.nextUrl.searchParams.get('next'), '/th');
  const code = request.nextUrl.searchParams.get('code');
  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(next, site));
  }
  const locale = next.startsWith('/en') ? 'en' : 'th';
  return NextResponse.redirect(new URL(`/${locale}/login?error=INVALID_LINK`, site));
}
