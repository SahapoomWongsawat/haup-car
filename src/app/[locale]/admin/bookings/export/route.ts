import { getTranslations } from 'next-intl/server';
import { NextResponse, type NextRequest } from 'next/server';
import { getAccess } from '@/lib/auth/access';
import { EXPORT_MAX_ROWS, parseAdminBookingParams, toCsv } from '@/lib/admin-bookings';
import { routing } from '@/i18n/routing';
import { formatDate, formatTime } from '@/lib/utils/datetime';
import { exportAdminBookings } from '@/services/admin-booking.service';

export const dynamic = 'force-dynamic';

/**
 * CSV download of the current booking filters. Authorised here (booking.view) AND again inside the RPC.
 * Not signed in => 401; signed in without the permission => 404 (the back office does not reveal itself).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ locale: string }> }) {
  const { locale: raw } = await params;
  const locale = (routing.locales as readonly string[]).includes(raw) ? raw : routing.defaultLocale;
  const access = await getAccess();
  if (!access.user) return new NextResponse('Unauthorized', { status: 401 });
  if (!access.permissions.includes('booking.view')) return new NextResponse('Not found', { status: 404 });

  const query = parseAdminBookingParams(Object.fromEntries(request.nextUrl.searchParams));
  const [t, ts] = await Promise.all([getTranslations({ locale, namespace: 'adminBookings' }), getTranslations({ locale, namespace: 'status' })]);
  let result: Awaited<ReturnType<typeof exportAdminBookings>>;
  try { result = await exportAdminBookings(query); } catch { return new NextResponse('Export failed', { status: 500 }); }

  const csv = toCsv(
    [t('col.number'), t('col.customer'), t('col.phone'), t('col.email'), t('col.car'), `${t('col.pickup')} (date)`, `${t('col.pickup')} (time)`, `${t('col.return')} (date)`, `${t('col.return')} (time)`, t('col.total'), t('col.payment'), t('col.status'), t('col.created')],
    result.rows.map((b) => [b.booking_number, b.customer_name ?? '', b.phone ?? '', b.email, b.car_name, formatDate(b.pickup_at), formatTime(b.pickup_at), formatDate(b.return_at), formatTime(b.return_at),
      b.total_price.toFixed(2), ts(`payment.${b.payment_status}` as never), ts(`booking.${b.status}` as never), `${formatDate(b.created_at)} ${formatTime(b.created_at)}`]),
  );
  const stamp = new Date().toISOString().slice(0, 10);
  return new NextResponse(csv, { headers: {
    'content-type': 'text/csv; charset=utf-8',
    'content-disposition': `attachment; filename="haup-car-bookings-${stamp}.csv"`,
    'cache-control': 'no-store',
    'x-export-truncated': result.truncated ? String(EXPORT_MAX_ROWS) : 'false',
  } });
}
