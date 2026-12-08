import { NextRequest, NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env.server';
import { flushEmailOutbox } from '@/lib/email/outbox';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  let secret: string | undefined;
  try { secret = getServerEnv().CRON_SECRET; } catch { return NextResponse.json({ error: 'worker_not_configured' }, { status: 503 }); }
  if (!secret) return NextResponse.json({ error: 'worker_not_configured' }, { status: 503 });
  if (request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  try { return NextResponse.json(await flushEmailOutbox(20), { headers: { 'cache-control': 'no-store' } }); }
  catch { return NextResponse.json({ error: 'email_worker_failed' }, { status: 503 }); }
}
