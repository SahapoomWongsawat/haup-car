import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { invalidEnvKeys, publicEnvSchema } from '@/lib/env.schema';

export const dynamic = 'force-dynamic';

/** Liveness + config/database readiness. Reveals variable NAMES only, never values. */
export async function GET() {
  const source = {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
  };
  const bad = invalidEnvKeys(publicEnvSchema, source);
  if (bad.length) return NextResponse.json({ status: 'misconfigured', invalidEnv: bad }, { status: 503 });

  try {
    const supabase = createClient(source.NEXT_PUBLIC_SUPABASE_URL!, source.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      auth: { persistSession: false },
    });
    const { error } = await supabase.from('car_categories').select('id').limit(1);
    if (error) return NextResponse.json({ status: 'degraded', database: 'error' }, { status: 503 });
    return NextResponse.json({ status: 'ok', database: 'ok' });
  } catch {
    return NextResponse.json({ status: 'degraded', database: 'unreachable' }, { status: 503 });
  }
}
