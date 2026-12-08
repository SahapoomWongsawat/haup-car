import { NextRequest, NextResponse } from 'next/server';
import { getAccess } from '@/lib/auth/access';
import { createClient } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
const cell = (value: unknown) => `"${String(value ?? '').replaceAll('"','""')}"`;
export async function GET(request: NextRequest) {
  const access = await getAccess();
  if (!access.user) return new NextResponse('Unauthorized', { status: 401 });
  if (!access.permissions.includes('report.view')) return new NextResponse('Not found', { status: 404 });
  const from = request.nextUrl.searchParams.get('from') ?? ''; const to = request.nextUrl.searchParams.get('to') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || from > to) return new NextResponse('Invalid period', { status: 400 });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('admin_report_summary', { p_from: `${from}T00:00:00+07:00`, p_to: `${to}T23:59:59.999+07:00` });
  if (error || !data) return new NextResponse('Export failed', { status: 500 });
  const summary = data as unknown as { bookings: Record<string, number>; customers_new: number; money: { received: number; refunded: number; outstanding: number } | null; series: { label: string; bookings: number; completed: number; received: number | null }[]; top_cars: { name: string; bookings: number }[] };
  const rows = [['Metric','Value'], ...Object.entries(summary.bookings), ['new_customers',summary.customers_new], ...(summary.money ? Object.entries(summary.money) : []), [], ['period','bookings','completed',...(summary.money ? ['received'] : [])], ...summary.series.map(x=>[x.label,x.bookings,x.completed,...(summary.money ? [x.received ?? 0] : [])]), [], ['top_car','bookings'], ...summary.top_cars.map(x=>[x.name,x.bookings])];
  const csv = `\uFEFF${rows.map(row=>row.map(cell).join(',')).join('\r\n')}`;
  return new NextResponse(csv,{headers:{'content-type':'text/csv; charset=utf-8','content-disposition':`attachment; filename="haup-car-report-${from}-${to}.csv"`,'cache-control':'no-store'}});
}
