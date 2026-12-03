// Minimal PostgREST stand-in for local smoke tests (NOT used in production). Usage: node fake-postgrest.mjs <port>
import http from 'node:http';
const ID1 = '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11', ID2 = '7b1d2e44-1c5a-4a52-8f0b-5d2a9f6c3e22';
const cats = [{ id: 'c1', slug: 'sedan', name_th: 'ซีดาน', name_en: 'Sedan' }, { id: 'c2', slug: 'suv', name_th: 'เอสยูวี', name_en: 'SUV' }];
const car = (id, name, cat, price) => ({ id, brand: 'Toyota', model: name, name, year: 2024, category_id: cat, transmission: 'auto', fuel_type: 'hybrid', seats: 5, color: 'Black', daily_price: price,
  description_th: 'รถซีดานหรู นั่งสบาย', description_en: 'Comfortable sedan', features_th: ['ไฮบริด'], features_en: ['Hybrid'], conditions_th: 'ต้องมีใบขับขี่', conditions_en: 'Licence required', created_at: '2026-01-01' });
const cars = [car(ID1, 'Toyota Camry', 'c1', 2800), car(ID2, 'Toyota Fortuner', 'c2', 3200)];
const send = (res, code, body) => { const h = { 'content-type': 'application/json' }; if (Array.isArray(body) && code === 200) h['content-range'] = `0-${Math.max(body.length - 1, 0)}/${body.length}`; res.writeHead(code, h); res.end(JSON.stringify(body)); };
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
    send(res, 404, { message: 'not found: ' + p });
  });
}).listen(Number(process.argv[2] ?? 54399));
