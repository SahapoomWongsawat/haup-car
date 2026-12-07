// PostgREST + GoTrue stand-in for the Phase 8 admin smoke test (NOT used in production). Usage: node fake-phase8.mjs <port>
// It mirrors the permission checks and state changes of the real SQL functions closely enough to exercise the pages,
// forms and server actions. The REAL rules are proven separately by supabase/tests/08_admin_dashboard.sql on PostgreSQL.
import http from 'node:http';

const NOW = Date.now(), H = 3_600_000, D = 24 * H;
const iso = (ms) => new Date(ms).toISOString();
const ID = (n) => `a0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ALL = ['car.view', 'car.manage', 'pricing.manage', 'booking.view', 'booking.edit', 'booking.approve', 'booking.cancel', 'booking.handover', 'customer.view', 'customer.edit', 'payment.view', 'payment.record', 'maintenance.view', 'calendar.view', 'report.view'];
const STAFF = ['car.view', 'booking.view', 'booking.handover', 'customer.view', 'payment.view', 'calendar.view'];
const USERS = {
  'u-admin': { id: ID(901), name: 'Alice', last: 'Admin', role: 'admin', perms: ALL },
  'u-staff': { id: ID(902), name: 'Sam', last: 'Staff', role: 'staff', perms: STAFF },
  'u-nomoney': { id: ID(903), name: 'Nina', last: 'NoMoney', role: 'staff', perms: STAFF.filter((p) => p !== 'payment.view') },
  'u-cust': { id: ID(904), name: 'Carl', last: 'Customer', role: 'customer', perms: [] },
};
const CATS = [{ id: ID(701), slug: 'sedan', name_th: 'ซีดาน', name_en: 'Sedan', sort_order: 1, is_active: true }, { id: ID(702), slug: 'suv', name_th: 'เอสยูวี', name_en: 'SUV', sort_order: 2, is_active: true }];
const car = (n, name, plate, cat, extra = {}) => ({ id: ID(600 + n), brand: 'X', model: 'Y', name, year: 2024, license_plate: plate, category_id: cat, transmission: 'auto', fuel_type: 'petrol', seats: 5, color: null, daily_price: 2800, buffer_minutes: null, description_th: null, description_en: null, features_th: [], features_en: [], conditions_th: null, conditions_en: null, status: 'active', created_at: iso(NOW - n * D), updated_at: iso(NOW), deleted_at: null, ...extra });
const cars = [car(1, 'Toyota Camry', '1กก 1111', CATS[0].id), car(2, 'Toyota Fortuner', '2ขข 2222', CATS[1].id), car(3, 'Old Archived Car', '3คค 3333', CATS[0].id, { deleted_at: iso(NOW - D) })];
const custs = [
  { id: ID(801), first_name: 'Grace', last_name: 'Hopper', phone: '0811111111', email: 'grace@example.com' },
  { id: ID(802), first_name: 'Bob', last_name: 'Builder', phone: '0822222222', email: 'bob@example.com' },
  { id: ID(803), first_name: '=HYPERLINK("http://evil.example","click")', last_name: 'Attacker', phone: '0833333333', email: 'evil@example.com' },
  { id: ID(804), first_name: '<b>Bold</b>', last_name: '<script>alert(1)</script>', phone: '0844444444', email: 'xss@example.com' },
];
const profile = (c) => ({ ...c, email_verified: true, is_active: true, created_at: iso(NOW - 30 * D) });
const bookings = [];
const mk = (n, c, carId, status, off, over = {}) => bookings.push({ id: ID(n), booking_number: `HC-20261207-${String(n).padStart(6, '0')}`, user_id: c.id, car_id: carId, pickup_at: iso(NOW + off * D), return_at: iso(NOW + (off + 3) * D), buffer_minutes: 0, days: 3, price_per_day: 2800, total_price: 8400 + n, deposit_amount: 2520, status, payment_status: 'unpaid', customer_note: null, admin_note: 'INTERNAL', rejection_reason: null, cancellation_reason: null, approved_at: null, approved_by: null, created_at: iso(NOW - n * H), updated_at: iso(NOW), ...over });
// ids 1.. : #1 pending Camry +10d (grace), #2 approved Camry +20d (bob), #3 pending Fortuner +10d (evil), #4 approved Fortuner -1d (started: completable) (xss),
// #5 cancelled, #6 rejected, #7..#26 filler pending/approved/completed spread on Fortuner far future (no clash with tests)
mk(1, custs[0], cars[0].id, 'pending', 10); mk(2, custs[1], cars[0].id, 'approved', 20, { approved_at: iso(NOW - H), approved_by: ID(901), payment_status: 'deposit_paid' });
mk(3, custs[2], cars[1].id, 'pending', 10); mk(4, custs[3], cars[1].id, 'approved', -1, { customer_note: 'note <i>x</i>' });
mk(5, custs[0], cars[0].id, 'cancelled', 40, { cancellation_reason: 'changed mind' }); mk(6, custs[1], cars[0].id, 'rejected', 45, { rejection_reason: 'no car' });
for (let i = 7; i <= 26; i++) mk(i, custs[i % 2], cars[1].id, ['pending', 'approved', 'completed'][i % 3], 60 + i * 4);
const payments = [{ id: 'p1', booking_id: ID(2), kind: 'payment', amount: 2520, method: 'cash', paid_at: iso(NOW - 2 * H), review: 'confirmed', note: 'deposit', submitted_by_customer: false }];
const history = []; let hid = 0; const revisions = [];
const addH = (b, from, to, actor, reason = null) => history.push({ id: ++hid, booking_id: b, kind: 'status', at: iso(Date.now() + hid), actor_name: actor, from_status: from, to_status: to, reason, old_data: null, new_data: null });
for (const b of bookings) addH(b.id, null, 'pending', null);
addH(ID(2), 'pending', 'approved', 'Alice Admin');
const maintenance = [{ block_id: 'm1', car_id: cars[0].id, kind: 'maintenance', booking_id: null, booking_number: null, status: null, customer_name: null, start_at: iso(NOW + 3 * D), end_at: iso(NOW + 5 * D), note: 'brakes' }];
const audit = [];

const send = (res, code, body, extra = {}) => { res.writeHead(code, { 'content-type': 'application/json', ...extra }); res.end(body === undefined ? '' : JSON.stringify(body)); };
const err = (res, code, msg) => send(res, code === 'HC403' ? 403 : code === 'HC404' ? 404 : code === 'HC409' ? 409 : 422, { code, message: msg });
const customerOf = (id) => custs.find((c) => c.id === id);
const nameOf = (c) => `${c.first_name} ${c.last_name}`.trim();
const overlap = (a0, a1, b0, b1) => Date.parse(a0) < Date.parse(b1) && Date.parse(b0) < Date.parse(a1);
const bkk = (iso0) => new Date(Date.parse(iso0) + 7 * H).toISOString().slice(0, 10);
const likeAny = (hay, needle) => hay.toLowerCase().includes(needle.toLowerCase());
const row = (b) => { const c = customerOf(b.user_id), cr = cars.find((x) => x.id === b.car_id); return { id: b.id, booking_number: b.booking_number, user_id: b.user_id, customer_name: nameOf(c), phone: c.phone, email: c.email, car_id: b.car_id, car_name: cr.name, pickup_at: b.pickup_at, return_at: b.return_at, days: b.days, total_price: b.total_price, deposit_amount: b.deposit_amount, status: b.status, payment_status: b.payment_status, created_at: b.created_at }; };

function listBookings(a) {
  let r = bookings.map(row);
  const s = (a.p_search ?? '').trim();
  if (s) r = r.filter((x) => likeAny(`${x.booking_number} ${x.customer_name} ${x.phone} ${x.email} ${x.car_name}`, s));
  if (a.p_status) r = r.filter((x) => x.status === a.p_status);
  if (a.p_payment) r = r.filter((x) => x.payment_status === a.p_payment);
  if (a.p_car) r = r.filter((x) => x.car_id === a.p_car);
  if (a.p_user) r = r.filter((x) => x.user_id === a.p_user);
  if (a.p_from) r = r.filter((x) => Date.parse(x.pickup_at) >= Date.parse(a.p_from));
  if (a.p_to) r = r.filter((x) => Date.parse(x.pickup_at) < Date.parse(a.p_to));
  const key = ['created_at', 'pickup_at', 'return_at', 'total_price', 'booking_number', 'status'].includes(a.p_sort) ? a.p_sort : 'created_at';
  const dir = a.p_dir === 'asc' ? 1 : -1;
  r.sort((x, y) => (x[key] < y[key] ? -1 : x[key] > y[key] ? 1 : 0) * dir || (x.id < y.id ? -1 : 1));
  const total = r.length, lim = Math.min(Math.max(a.p_limit ?? 20, 1), 200), off = Math.max(a.p_offset ?? 0, 0);
  return r.slice(off, off + lim).map((x) => ({ ...x, total_count: total }));
}

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname.replace('/rest/v1/', '');
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const claims = (() => { try { return JSON.parse(Buffer.from((req.headers.authorization ?? '').replace('Bearer ', '').split('.')[1] ?? '', 'base64url').toString() || '{}'); } catch { return {}; } })();
    const me = USERS[claims.sub];
    if (u.pathname === '/auth/v1/user') return me ? send(res, 200, { id: me.id, aud: 'authenticated', role: 'authenticated', email: `${claims.sub}@example.com`, email_confirmed_at: iso(NOW - D) }) : send(res, 401, { message: 'no' });
    if (p === 'website_settings') return send(res, 200, []);
    if (!me) return send(res, 401, { code: 'HC401', message: 'NOT_AUTHENTICATED' });
    const a = body ? JSON.parse(body) : {};
    const has = (perm) => me.perms.includes(perm);
    const need = (perm) => (has(perm) ? true : (err(res, 'HC403', 'FORBIDDEN'), false));
    const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    const rowsResp = (rows) => (single ? (rows[0] ? send(res, 200, rows[0]) : send(res, 406, { code: 'PGRST116', message: 'none' })) : send(res, 200, rows));
    const filterEq = (rows) => { let r = rows; for (const [k, v] of u.searchParams) if (v.startsWith('eq.')) r = r.filter((x) => String(x[k]) === v.slice(3)); return r; };

    if (p === 'rpc/my_role') return send(res, 200, me.role);
    if (p === 'rpc/my_permissions') return send(res, 200, me.perms);
    if (p === 'profiles') return rowsResp([{ first_name: me.name, phone: '0899999999' }]);
    if (p === 'rpc/my_unread_notification_count') return send(res, 200, 0);
    if (p === 'cars') return has('car.view') ? rowsResp(filterEq(cars)) : send(res, 200, []);
    if (p === 'car_categories') return send(res, 200, CATS);
    if (p === 'payments') { if (!has('payment.view')) return send(res, 200, []); return send(res, 200, filterEq(payments)); }

    if (p === 'rpc/admin_list_bookings') { if (!need('booking.view')) return; return send(res, 200, listBookings(a)); }
    if (p === 'rpc/admin_booking_detail') {
      if (!need('booking.view')) return; const b = bookings.find((x) => x.id === a.p_id); if (!b) return err(res, 'HC404', 'BOOKING_NOT_FOUND');
      const c = customerOf(b.user_id), cr = cars.find((x) => x.id === b.car_id);
      return send(res, 200, { booking: b, customer: { id: c.id, first_name: c.first_name, last_name: c.last_name, phone: c.phone, email: c.email, email_verified: true, is_active: true }, car: { id: cr.id, name: cr.name, year: cr.year, license_plate: cr.license_plate, archived: !!cr.deleted_at }, approved_by_name: b.approved_by ? 'Alice Admin' : null });
    }
    if (p === 'rpc/admin_booking_timeline') {
      if (!need('booking.view')) return;
      const items = [...history.filter((h) => h.booking_id === a.p_id), ...revisions.filter((r) => r.booking_id === a.p_id)].sort((x, y) => (x.at < y.at ? -1 : 1));
      return send(res, 200, items.map((x) => { const c = { ...x }; delete c.booking_id; delete c.id; return c; }));
    }
    if (p === 'rpc/admin_list_customers') {
      if (!need('customer.view')) return;
      let r = custs.map(profile); if (a.p_id) r = r.filter((x) => x.id === a.p_id);
      const s = (a.p_search ?? '').trim(); if (s) r = r.filter((x) => likeAny(`${x.first_name} ${x.last_name} ${x.phone} ${x.email}`, s));
      const out = r.map((c) => { const mine = bookings.filter((b) => b.user_id === c.id); return { ...c, bookings_count: mine.length, open_bookings: mine.filter((b) => ['pending', 'approved'].includes(b.status)).length, last_booking_at: mine[0]?.created_at ?? null, total_paid: has('payment.view') ? payments.filter((x) => mine.some((b) => b.id === x.booking_id) && x.review === 'confirmed').reduce((s2, x) => s2 + x.amount, 0) : null, total_count: r.length }; });
      return send(res, 200, out.slice(a.p_offset ?? 0, (a.p_offset ?? 0) + (a.p_limit ?? 20)));
    }
    if (p === 'rpc/admin_update_customer') {
      if (!need('customer.edit')) return; if (!(a.p_reason ?? '').trim()) return err(res, 'HC422', 'REASON_REQUIRED');
      const c = custs.find((x) => x.id === a.p_id); if (!c) return err(res, 'HC404', 'NOT_FOUND');
      if (!(a.p_first_name ?? '').trim() || !(a.p_last_name ?? '').trim() || (a.p_phone && !/^(\+66|0)[0-9 -]{8,12}$/.test(a.p_phone))) return err(res, 'HC422', 'VALIDATION_FAILED');
      audit.push({ action: 'customer.update', old: { ...c }, reason: a.p_reason }); Object.assign(c, { first_name: a.p_first_name.trim(), last_name: a.p_last_name.trim(), phone: a.p_phone }); return send(res, 200, null);
    }
    if (p === 'rpc/admin_dashboard') {
      if (!need('booking.view')) return; const from = Date.parse(a.p_from), to = Date.parse(a.p_to);
      if (!(to > from)) return err(res, 'HC422', 'INVALID_PERIOD');
      const inR = bookings.filter((b) => Date.parse(b.created_at) >= from && Date.parse(b.created_at) < to); const money = has('payment.view');
      const cnt = (s) => inR.filter((b) => b.status === s).length; const days = Math.round((to - from) / D);
      const series = Array.from({ length: Math.min(days, 62) }, (_, i) => { const d = bkk(iso(from + i * D + 8 * H)); return { label: d, bookings: inR.filter((b) => bkk(b.created_at) === d).length, revenue: money ? 0 : null }; });
      return send(res, 200, { granularity: days > 62 ? 'month' : 'day', can_see_money: money, cars: { total: 2, available: 2, unavailable: 0 }, bookings: { total: inR.length, pending: cnt('pending'), approved: cnt('approved'), rejected: cnt('rejected'), cancelled: cnt('cancelled'), completed: cnt('completed') },
        pending_all_time: bookings.filter((b) => b.status === 'pending').length, customers: { total: custs.length, new: 1 }, utilization_pct: 12.5,
        money: money ? { received: 2520, booked: 16800, outstanding: 5880 } : null, series,
        categories: [{ slug: 'suv', name_th: 'เอสยูวี', name_en: 'SUV', count: 5 }, { slug: 'sedan', name_th: 'ซีดาน', name_en: 'Sedan', count: 3 }], top_cars: [{ id: cars[1].id, name: 'Toyota Fortuner', count: 5 }] });
    }
    if (p === 'rpc/admin_calendar_events') {
      if (!need('calendar.view')) return; const from = a.p_from, to = a.p_to;
      const ev = bookings.filter((b) => ['pending', 'approved'].includes(b.status) && (!a.p_car_id || b.car_id === a.p_car_id) && overlap(b.pickup_at, b.return_at, from, to))
        .map((b) => ({ block_id: `blk-${b.id}`, car_id: b.car_id, kind: 'booking', booking_id: b.id, booking_number: b.booking_number, status: b.status, customer_name: nameOf(customerOf(b.user_id)), start_at: b.pickup_at, end_at: b.return_at, note: null }));
      return send(res, 200, [...ev, ...maintenance.filter((m) => (!a.p_car_id || m.car_id === a.p_car_id) && overlap(m.start_at, m.end_at, from, to))]);
    }

    // state changes (each mirrors the SQL function's permission + status rules)
    const bk = () => bookings.find((x) => x.id === a.p_id);
    if (p === 'rpc/approve_booking') { if (!need('booking.approve')) return; const b = bk(); if (!b) return err(res, 'HC404', 'BOOKING_NOT_FOUND'); if (b.status !== 'pending') return err(res, 'HC422', 'INVALID_STATUS');
      Object.assign(b, { status: 'approved', approved_at: iso(Date.now()), approved_by: me.id }); addH(b.id, 'pending', 'approved', `${me.name} ${me.last}`, a.p_note); return send(res, 200, b); }
    if (p === 'rpc/reject_booking') { if (!need('booking.approve')) return; if (!(a.p_reason ?? '').trim()) return err(res, 'HC422', 'REASON_REQUIRED'); const b = bk(); if (!b) return err(res, 'HC404', 'BOOKING_NOT_FOUND'); if (b.status !== 'pending') return err(res, 'HC422', 'INVALID_STATUS');
      Object.assign(b, { status: 'rejected', rejection_reason: a.p_reason }); addH(b.id, 'pending', 'rejected', `${me.name} ${me.last}`, a.p_reason); return send(res, 200, b); }
    if (p === 'rpc/cancel_booking') { if (!need('booking.cancel')) return; if (!(a.p_reason ?? '').trim()) return err(res, 'HC422', 'REASON_REQUIRED'); const b = bk(); if (!b) return err(res, 'HC404', 'BOOKING_NOT_FOUND'); if (!['pending', 'approved'].includes(b.status)) return err(res, 'HC422', 'INVALID_STATUS');
      Object.assign(b, { status: 'cancelled', cancellation_reason: a.p_reason }); addH(b.id, b.status, 'cancelled', `${me.name} ${me.last}`, a.p_reason); return send(res, 200, b); }
    if (p === 'rpc/complete_booking') { if (!need('booking.handover')) return; const b = bk(); if (!b) return err(res, 'HC404', 'BOOKING_NOT_FOUND'); if (b.status !== 'approved') return err(res, 'HC422', 'INVALID_STATUS');
      Object.assign(b, { status: 'completed' }); addH(b.id, 'approved', 'completed', `${me.name} ${me.last}`); return send(res, 200, b); }
    if (p === 'rpc/update_booking') {
      if (!need('booking.edit')) return; if (!(a.p_reason ?? '').trim()) return err(res, 'HC422', 'REASON_REQUIRED'); const b = bk(); if (!b) return err(res, 'HC404', 'BOOKING_NOT_FOUND');
      if (!['pending', 'approved'].includes(b.status)) return err(res, 'HC422', 'INVALID_STATUS');
      const car = a.p_car_id ?? b.car_id, pk = a.p_pickup ?? b.pickup_at, rt = a.p_return ?? b.return_at;
      if (Date.parse(rt) <= Date.parse(pk)) return err(res, 'HC422', 'INVALID_PERIOD');
      if (bookings.some((o) => o.id !== b.id && o.car_id === car && ['pending', 'approved'].includes(o.status) && overlap(o.pickup_at, o.return_at, pk, rt))) return err(res, 'HC409', 'BOOKING_CONFLICT');
      const days = Math.max(1, Math.ceil((Date.parse(rt) - Date.parse(pk)) / D)); const total = a.p_total_price ?? b.price_per_day * days;
      revisions.push({ booking_id: b.id, kind: 'revision', at: iso(Date.now() + 1), actor_name: `${me.name} ${me.last}`, from_status: null, to_status: null, reason: a.p_reason,
        old_data: { car_id: b.car_id, pickup_at: b.pickup_at, return_at: b.return_at, total_price: b.total_price }, new_data: { car_id: car, pickup_at: pk, return_at: rt, total_price: total } });
      Object.assign(b, { car_id: car, pickup_at: pk, return_at: rt, days, total_price: total, admin_note: a.p_admin_note ?? b.admin_note }); return send(res, 200, b);
    }
    send(res, 404, { message: 'not found: ' + p });
  });
}).listen(Number(process.argv[2] ?? 54398));
