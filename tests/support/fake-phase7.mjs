// PostgREST + GoTrue stand-in for the Phase 7 smoke test (NOT used in production). Usage: node fake-phase7.mjs <port>
// It honours the query parameters the app really sends (eq / is.null / in / order / limit / offset / count=exact) and
// emulates RLS: customers only get their own rows, BUT the admin user (booking.view) gets every row unless the app
// itself sends `user_id=eq.<me>` -- exactly the leak the app must prevent.
import http from 'node:http';

const NOW = Date.now(), H = 3_600_000, D = 24 * H;
const iso = (ms) => new Date(ms).toISOString();
const UID = { ok: 'a0000000-0000-4000-8000-000000000001', other: 'a0000000-0000-4000-8000-000000000002', admin: 'a0000000-0000-4000-8000-0000000000ad' };
const USERS = {
  'u-ok': { id: UID.ok, email: 'ok@example.com', first: 'Grace', role: 'customer', perms: [] },
  'u-other': { id: UID.other, email: 'other@example.com', first: 'Bob', role: 'customer', perms: [] },
  'u-admin': { id: UID.admin, email: 'admin@example.com', first: 'Alice', role: 'admin', perms: ['booking.view', 'booking.cancel', 'payment.view'] },
};
const CAR = { id: '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11', name: 'Toyota Camry', year: 2024 };
const bid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const num = (n) => `HC-20261204-${String(n).padStart(6, '0')}`;

const mk = (n, user, over) => ({
  id: bid(n), booking_number: num(n), user_id: user, car_id: CAR.id,
  pickup_at: iso(NOW + (10 + n) * D), return_at: iso(NOW + (13 + n) * D), days: 3, price_per_day: 2800, total_price: 8400, deposit_amount: 2520,
  status: 'pending', payment_status: 'unpaid', customer_note: null, admin_note: 'INTERNAL-ONLY-NOTE', rejection_reason: null, cancellation_reason: null,
  approved_at: null, created_at: iso(NOW - n * H), updated_at: iso(NOW - n * H), ...over,
});
// u-ok: 12 bookings => 2 pages of 10. #1 approved + deposit paid (cancellable), #2 approved but pickup in 5h (inside window),
// #3 rejected with reason, #4 has an HTML-looking note, #5 is a second cancellable pending one, #6..#12 filler (pending/completed)
const bookings = [
  mk(1, UID.ok, { status: 'approved', payment_status: 'deposit_paid', approved_at: iso(NOW - H) }),
  mk(2, UID.ok, { status: 'approved', pickup_at: iso(NOW + 5 * H), return_at: iso(NOW + 2 * D) }),
  mk(3, UID.ok, { status: 'rejected', rejection_reason: 'Car not available for those dates' }),
  mk(4, UID.ok, { customer_note: '<script>alert(1)</script> please call me' }),
  mk(5, UID.ok, {}),
  ...Array.from({ length: 7 }, (_, i) => mk(6 + i, UID.ok, { status: i % 2 ? 'completed' : 'pending' })),
  mk(101, UID.other, { booking_number: 'HC-20261204-OTHER1' }),
  mk(102, UID.other, { booking_number: 'HC-20261204-OTHER2', status: 'approved' }),
];
const payments = [
  { id: 'p1', booking_id: bid(1), kind: 'payment', amount: 2520, method: 'cash', paid_at: iso(NOW - 2 * H), review: 'confirmed', note: 'deposit received', submitted_by_customer: false },
  { id: 'p2', booking_id: bid(1), kind: 'payment', amount: 1000, method: 'promptpay', paid_at: iso(NOW - H), review: 'pending', note: null, submitted_by_customer: true },
  { id: 'p9', booking_id: bid(101), kind: 'payment', amount: 777, method: 'cash', paid_at: iso(NOW), review: 'confirmed', note: 'OTHER-USER-PAYMENT', submitted_by_customer: false },
];
let hid = 0;
const history = [];
const addHist = (b, from, to, reason = null, at = NOW) => history.push({ id: ++hid, booking_id: b, from_status: from, to_status: to, reason, created_at: iso(at) });
addHist(bid(1), null, 'pending', null, NOW - 3 * H); addHist(bid(1), 'pending', 'approved', null, NOW - H);
addHist(bid(3), null, 'pending', null, NOW - 4 * H); addHist(bid(3), 'pending', 'rejected', 'Car not available for those dates', NOW - 2 * H);
addHist(bid(4), null, 'pending'); addHist(bid(5), null, 'pending'); addHist(bid(2), null, 'pending');
const N = (id, user, type, payload, read, ago) => ({ id, user_id: user, type, payload, read_at: read ? iso(NOW - H) : null, created_at: iso(NOW - ago * H) });
const notifications = [
  N('e0000000-0000-4000-8000-000000000001', UID.ok, 'booking_approved', { booking_id: bid(1), booking_number: num(1) }, false, 1),
  N('e0000000-0000-4000-8000-000000000002', UID.ok, 'payment_updated', { booking_id: bid(1), booking_number: num(1) }, false, 2),
  N('e0000000-0000-4000-8000-000000000003', UID.ok, 'booking_created', { booking_id: bid(1), booking_number: num(1) }, true, 3),
  N('e0000000-0000-4000-8000-000000000004', UID.ok, 'brand_new_type', { booking_id: bid(1), booking_number: num(1) }, false, 4),
  N('e0000000-0000-4000-8000-000000000005', UID.ok, 'booking_rejected', { booking_id: 'not-a-uuid', booking_number: num(3) }, true, 5),
  N('e0000000-0000-4000-8000-0000000000a1', UID.other, 'booking_approved', { booking_id: bid(102), booking_number: 'HC-20261204-OTHER2' }, false, 1),
];

const send = (res, code, body, extra = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...extra }); res.end(JSON.stringify(body)); };

function apply(rows, params) {
  let r = rows;
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset'].includes(k)) continue;
    if (v.startsWith('eq.')) r = r.filter((x) => String(x[k]) === v.slice(3));
    else if (v === 'is.null') r = r.filter((x) => x[k] == null);
    else if (v.startsWith('in.(')) { const set = new Set(v.slice(4, -1).split(',').map((s) => s.replace(/^"|"$/g, ''))); r = r.filter((x) => set.has(String(x[k]))); }
  }
  return r;
}
function page(rows, u, req, res, single) {
  const order = u.searchParams.get('order');
  let r = [...rows];
  if (order) for (const spec of order.split(',').reverse()) { const [f, dir] = spec.split('.'); r.sort((a, b) => (a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : 0) * (dir === 'desc' ? -1 : 1)); }
  const total = r.length, off = Number(u.searchParams.get('offset') ?? 0), lim = u.searchParams.get('limit');
  r = r.slice(off, lim ? off + Number(lim) : undefined);
  const range = (req.headers.prefer ?? '').includes('count=exact') ? { 'content-range': r.length ? `${off}-${off + r.length - 1}/${total}` : `*/${total}` } : {};
  if (single) return r[0] ? send(res, 200, r[0], range) : send(res, 406, { code: 'PGRST116', message: 'none' });
  return send(res, 200, r, range);
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname.replace('/rest/v1/', '');
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    const claims = (() => { try { return JSON.parse(Buffer.from((req.headers.authorization ?? '').replace('Bearer ', '').split('.')[1] ?? '', 'base64url').toString() || '{}'); } catch { return {}; } })();
    const me = USERS[claims.sub];
    if (u.pathname === '/auth/v1/user') return me ? send(res, 200, { id: me.id, aud: 'authenticated', role: 'authenticated', email: me.email, email_confirmed_at: iso(NOW - D) }) : send(res, 401, { message: 'no' });
    if (p === 'website_settings') return send(res, 200, []);
    if (!me) return send(res, 401, { code: 'HC401', message: 'NOT_AUTHENTICATED' });
    const params = [...u.searchParams];
    const staffSeesAll = me.perms.includes('booking.view');

    if (p === 'rpc/my_role') return send(res, 200, me.role);
    if (p === 'rpc/my_permissions') return send(res, 200, me.perms);
    if (p === 'profiles') return page([{ first_name: me.first, phone: '0899999999' }], u, req, res, single);
    if (p === 'rpc/customer_cancel_hours') return send(res, 200, 24);
    if (p === 'rpc/my_unread_notification_count') return send(res, 200, notifications.filter((n) => n.user_id === me.id && !n.read_at).length);
    if (p === 'rpc/mark_all_notifications_read') { let c = 0; for (const n of notifications) if (n.user_id === me.id && !n.read_at) { n.read_at = iso(Date.now()); c++; } return send(res, 200, c); }

    if (p === 'bookings') { const visible = staffSeesAll ? bookings : bookings.filter((b) => b.user_id === me.id); return page(apply(visible, params), u, req, res, single); }
    if (p === 'my_booking_cars') { const mine = bookings.some((b) => b.user_id === me.id) ? [CAR] : []; return page(apply(mine, params), u, req, res, single); }
    if (p === 'payments') { const own = new Set(bookings.filter((b) => staffSeesAll || b.user_id === me.id).map((b) => b.id)); return page(apply(payments.filter((x) => own.has(x.booking_id)), params), u, req, res, single); }
    if (p === 'booking_status_history') { const own = new Set(bookings.filter((b) => staffSeesAll || b.user_id === me.id).map((b) => b.id)); return page(apply(history.filter((x) => own.has(x.booking_id)), params), u, req, res, single); }
    if (p === 'notifications') {
      const mine = notifications.filter((n) => n.user_id === me.id);   // strictly own rows, for everyone
      if (req.method === 'PATCH') { const hit = apply(mine, params); const patch = JSON.parse(body || '{}'); for (const n of hit) Object.assign(n, { read_at: patch.read_at }); return send(res, 204, null); }
      return page(apply(mine, params), u, req, res, single);
    }
    if (p === 'rpc/cancel_booking') {
      const a = JSON.parse(body || '{}'); const b = bookings.find((x) => x.id === a.p_id);
      const staff = me.perms.includes('booking.cancel');
      if (!b || !(b.user_id === me.id || staff)) return send(res, 404, { code: 'HC404', message: 'BOOKING_NOT_FOUND' });
      if (!['pending', 'approved'].includes(b.status)) return send(res, 422, { code: 'HC422', message: 'INVALID_STATUS' });
      if (!staff && Date.parse(b.pickup_at) - Date.now() < 24 * H) return send(res, 422, { code: 'HC422', message: 'CANCEL_WINDOW_PASSED' });
      Object.assign(b, { status: 'cancelled', cancellation_reason: a.p_reason }); addHist(b.id, 'pending', 'cancelled', a.p_reason, Date.now());
      return send(res, 200, b);
    }
    send(res, 404, { message: 'not found: ' + p });
  });
}).listen(Number(process.argv[2] ?? 54398));
