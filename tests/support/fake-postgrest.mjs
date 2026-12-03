// Minimal PostgREST stand-in for local smoke tests (NOT used in production). Usage: node fake-postgrest.mjs <port>
import http from 'node:http';
const ID1 = '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11', ID2 = '7b1d2e44-1c5a-4a52-8f0b-5d2a9f6c3e22';
const cats = [{ id: 'c1', slug: 'sedan', name_th: 'ซีดาน', name_en: 'Sedan' }, { id: 'c2', slug: 'suv', name_th: 'เอสยูวี', name_en: 'SUV' }];
const car = (id, name, cat, price) => ({ id, brand: 'Toyota', model: name, name, year: 2024, category_id: cat, transmission: 'auto', fuel_type: 'hybrid', seats: 5, color: 'Black', daily_price: price,
  description_th: 'รถซีดานหรู นั่งสบาย', description_en: 'Comfortable sedan', features_th: ['ไฮบริด'], features_en: ['Hybrid'], conditions_th: 'ต้องมีใบขับขี่', conditions_en: 'Licence required', created_at: '2026-01-01' });
const cars = [car(ID1, 'Toyota Camry', 'c1', 2800), car(ID2, 'Toyota Fortuner', 'c2', 3200)];
const send = (res, code, body) => { const h = { 'content-type': 'application/json' }; if (Array.isArray(body) && code === 200) h['content-range'] = `0-${Math.max(body.length - 1, 0)}/${body.length}`; res.writeHead(code, h); res.end(JSON.stringify(body)); };
const USERS = {   // JWT `sub` -> fake account
  'u-ok': { id: 'a0000000-0000-4000-8000-000000000001', email: 'ok@example.com', first: 'Grace', phone: '0899999999', verified: true },
  'u-other': { id: 'a0000000-0000-4000-8000-000000000002', email: 'other@example.com', first: 'Bob', phone: '0811111111', verified: true },
  'u-nophone': { id: 'a0000000-0000-4000-8000-000000000003', email: 'nophone@example.com', first: 'Nina', phone: null, verified: true },
  'u-unverified': { id: 'a0000000-0000-4000-8000-000000000004', email: 'unverified@example.com', first: 'Uma', phone: '0822222222', verified: false },
};
const bookings = [];   // in-memory, lives as long as the fake server
http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x'); const p = u.pathname.replace('/rest/v1/', '');
  let body = ''; req.on('data', (c) => (body += c)); req.on('end', () => {
    const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    const eq = (k) => u.searchParams.get(k)?.replace(/^eq\./, '');
    const out = (rows) => (single ? (rows[0] ? send(res, 200, rows[0]) : send(res, 406, { code: 'PGRST116', message: 'none' })) : send(res, 200, rows));
    if (p === 'car_categories') return out(eq('slug') ? cats.filter((c) => c.slug === eq('slug')) : cats);
    if (p === 'public_cars') { let r = cars; if (eq('id')) r = r.filter((c) => c.id === eq('id')); if (eq('category_id')) r = r.filter((c) => c.category_id === eq('category_id')); return out(r); }
    if (p === 'car_images') return out([]);
    if (p === 'website_settings') return out([{ value: { phone: '081-234-5678', email: 'hello@example.com', address_th: '123 ถนนตัวอย่าง', address_en: '123 Example Road', hours_en: 'Daily 08:00 - 20:00' } }]);
    if (p === 'rpc/search_available_cars') { const a = JSON.parse(body || '{}'); return send(res, 200, a.p_category_slug === 'suv' ? [cars[1]] : cars.slice(0, 1)); }
    if (p === 'rpc/popular_cars') return send(res, 200, cars);  // pretend Fortuner busy unless category=suv
    if (p === 'rpc/get_car_availability') { const M = Date.parse(JSON.parse(body).p_from), D = 86400000, H = 3600000;   // blocks positioned relative to the requested month start (00:00 Bangkok)
      const iso = (ms) => new Date(ms).toISOString();
      return send(res, 200, [
        { start_at: iso(M + 19 * D + 10 * H), end_at: iso(M + 22 * D + 12 * H), kind: 'booked' },      // 20th 10:00 -> 23rd 12:00
        { start_at: iso(M + 25 * D), end_at: iso(M + 26 * D), kind: 'pending' },                       // whole 26th
        { start_at: iso(M + 29 * D), end_at: iso(M + 30 * D), kind: 'maintenance' }]); }               // whole 30th
    if (p === 'rpc/public_quote') { const a = JSON.parse(body); const bad = a.p_pickup < '2026-11-21';
      return send(res, 200, [{ out_available: !bad, out_reason: bad ? 'BOOKING_CONFLICT' : null, out_days: 3, out_price_per_day: 2800, out_total: 8400, out_deposit: 2520, out_buffer: 120 }]); }
    // ---- Phase 6: signed-in booking flow (fake GoTrue + RPCs; the JWT `sub` picks a test user) ----
    const claims = (() => { try { return JSON.parse(Buffer.from((req.headers.authorization ?? '').replace('Bearer ', '').split('.')[1] ?? '', 'base64url').toString() || '{}'); } catch { return {}; } })();
    const me = USERS[claims.sub];
    if (p === '/auth/v1/user' || u.pathname === '/auth/v1/user') return me ? send(res, 200, { id: me.id, aud: 'authenticated', role: 'authenticated', email: me.email, email_confirmed_at: me.verified ? '2026-11-01T00:00:00Z' : null, app_metadata: {}, user_metadata: {}, created_at: '2026-11-01T00:00:00Z' }) : send(res, 401, { code: 401, msg: 'invalid JWT' });
    if (me && p === 'rpc/my_role') return send(res, 200, 'customer');
    if (me && p === 'rpc/my_permissions') return send(res, 200, []);
    if (me && p === 'profiles') return out([{ first_name: me.first, phone: me.phone }]);
    if (me && p === 'rpc/create_booking') {
      const a = JSON.parse(body);
      if (!me.verified) return send(res, 403, { code: 'HC403', message: 'EMAIL_NOT_VERIFIED' });
      if (!me.phone) return send(res, 422, { code: 'HC422', message: 'PROFILE_INCOMPLETE' });
      if (bookings.some((b) => b.car_id === a.p_car_id && a.p_pickup < b.return_at && a.p_return > b.pickup_at)) return send(res, 409, { code: 'HC409', message: 'BOOKING_CONFLICT' });
      const b = { id: `00000000-0000-4000-8000-00000000000${bookings.length + 1}`, booking_number: `HC-20261204-${String(bookings.length + 1).padStart(6, '0')}`, user_id: me.id, car_id: a.p_car_id,
        pickup_at: a.p_pickup, return_at: a.p_return, days: 3, price_per_day: 2800, total_price: 8400, deposit_amount: 2520, status: 'pending', payment_status: 'unpaid', customer_note: a.p_note };
      bookings.push(b); return send(res, 200, b);
    }
    if (me && p === 'bookings') { const mine = bookings.filter((b) => b.user_id === me.id && (!eq('id') || b.id === eq('id'))); return out(mine); }   // RLS stand-in: own rows only
    if (me && p === 'my_booking_cars') return out(cars.filter((c) => !eq('id') || c.id === eq('id')).map((c) => ({ id: c.id, name: c.name, year: c.year })));
    send(res, 404, { message: 'not found: ' + p });
  });
}).listen(Number(process.argv[2] ?? 54399));
