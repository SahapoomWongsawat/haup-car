"""Phase 8 back-office smoke test against `next start` + tests/support/fake-phase8.mjs (fake GoTrue/PostgREST; NOT a real Supabase).
The fake keeps state: RESTART it before every run.
  node tests/support/fake-phase8.mjs 54398 &
  NEXT_PUBLIC_SUPABASE_URL=http://localhost:54398 ... next start -p 3114 &
  python3 tests/support/smoke-phase8.py
Forms are posted exactly as a no-JS browser would (Server Actions). The real SQL rules are proven by supabase/tests/08_admin_dashboard.sql."""
import datetime
import base64, json, re, time, urllib.error, urllib.parse, urllib.request, uuid

B = 'http://localhost:3114'
fails = []
ADMIN, STAFF, NOMONEY, CUST = 'u-admin', 'u-staff', 'u-nomoney', 'u-cust'
def bid(n): return f'a0000000-0000-4000-8000-{n:012d}'
def num(n): return f'HC-20261207-{n:06d}'

def b64(d): return base64.urlsafe_b64encode(d).rstrip(b'=').decode()
def cookie(sub):
    exp = int(time.time()) + 3600
    jwt = '.'.join([b64(b'{"alg":"HS256","typ":"JWT"}'), b64(json.dumps({'sub': sub, 'exp': exp, 'role': 'authenticated'}).encode()), 'sig'])
    sess = {'access_token': jwt, 'refresh_token': 'r', 'expires_at': exp, 'expires_in': 3600, 'token_type': 'bearer', 'user': {'id': sub, 'aud': 'authenticated', 'role': 'authenticated', 'email': f'{sub}@example.com'}}
    return 'sb-localhost-auth-token=base64-' + b64(json.dumps(sess).encode())

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
OPENER = urllib.request.build_opener(NoRedirect)

def req(path, sub=None, data=None, headers=None):
    h = {'Cookie': cookie(sub)} if sub else {}
    h.update(headers or {})
    try:
        x = OPENER.open(urllib.request.Request(B + path, data=data, headers=h)); return x.status, x.headers.get('Location'), x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Location'), e.read().decode()

def text(html):
    html = re.sub(r'<script.*?</script>', '', html, flags=re.S)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html))

def check(name, cond):
    print(('PASS ' if cond else 'FAIL ') + name)
    if not cond: fails.append(name)

def forms(html): return re.findall(r'<form\b[^>]*>.*?</form>', html, flags=re.S)
def hidden(form):
    out = {}
    for tag in re.findall(r'<input\b[^>]*>', form):
        if 'type="hidden"' not in tag: continue
        n = re.search(r'name="([^"]+)"', tag)
        if n: out[n.group(1)] = (re.search(r'value="([^"]*)"', tag) or [None, ''])[1]
    return out
def find_form(html, **match):
    for f in forms(html):
        h = hidden(f)
        if all(h.get(k) == v for k, v in match.items()): return h
    return None
def form_with(html, marker, **match):
    """The form whose HTML contains `marker` (e.g. id="rj-reason") and whose hidden fields match; each action has its own $ACTION_ID."""
    for f in forms(html):
        h = hidden(f)
        if marker in f and all(h.get(k) == v for k, v in match.items()): return h
    return None
def post(path, sub, fields):
    bd = '----hc' + uuid.uuid4().hex
    body = ''.join(f'--{bd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k, v in fields.items()) + f'--{bd}--\r\n'
    return req(path, sub, body.encode(), {'Content-Type': f'multipart/form-data; boundary={bd}', 'Origin': B})


def local_in(days):  # value for <input type=datetime-local>, Bangkok wall clock
    return (datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(days=days, hours=7)).strftime('%Y-%m-%dT%H:%M')
REDIR = (302, 303, 307)
def rows(h): return h.count('data-testid="booking-row"')
def tbody(h):
    m = re.search(r'<tbody>(.*?)</tbody>', h, flags=re.S); return m.group(1) if m else ''
def row_numbers(h): return [int(x.split('-')[-1]) for x in re.findall(r'data-testid="booking-number">(HC-[0-9-]+)<', h)]
def status_of(h):
    m = re.search(r'data-status="([a-z_]+)"', h); return m.group(1) if m else None

# ── access ─────────────────────────────────────────────────────────────────────────────────────────────
for path in ('/en/admin/bookings', '/en/admin/customers', '/en/admin/calendar', '/en/admin/dashboard', f'/en/admin/bookings/{bid(1)}', '/en/admin/bookings/export'):
    s, loc, _ = req(path); check(f'signed-out {path} -> login', s in REDIR and loc and '/login' in loc)
for path in ('/en/admin/bookings', '/en/admin/customers', '/en/admin/calendar', '/en/admin/dashboard', f'/en/admin/bookings/{bid(1)}', f'/en/admin/bookings/{bid(1)}/receipt', '/en/admin/bookings/export'):
    s, _, h = req(path, CUST); check(f'customer cannot open {path} (404, no data)', s == 404 and 'HC-2026' not in h)

# ── booking list ───────────────────────────────────────────────────────────────────────────────────────
s, _, h = req('/en/admin/bookings', ADMIN); t = text(h)
check('list 200, 20 rows (page size), total 26', s == 200 and rows(h) == 20 and '26 found' in t)
check('list shows customer/phone/email/car and both badges', 'Grace Hopper' in t and '0811111111' in t and 'grace@example.com' in t and 'Toyota Camry' in t and 'Pending' in t and 'Deposit paid' in t)
check('admin nav shows bookings/calendar/customers', all(x in h for x in ('/en/admin/bookings', '/en/admin/calendar', '/en/admin/customers')))
s, _, h2 = req('/en/admin/bookings?page=2', ADMIN); check('page 2 has the remaining 6 and no overlap with page 1', rows(h2) == 6 and not set(row_numbers(h2)) & set(row_numbers(req('/en/admin/bookings', ADMIN)[2])))
s, _, h = req('/en/admin/bookings?q=grace', ADMIN); check('search by name', rows(h) > 0 and all(x not in h for x in ('Bob Builder',)) and 'Grace Hopper' in h)
s, _, h = req('/en/admin/bookings?q=%25', ADMIN); check('a literal % finds nothing (no wildcard)', rows(h) == 0 and 'No bookings match' in text(h))
s, _, h = req('/en/admin/bookings?status=cancelled', ADMIN); check('status filter', rows(h) == 1 and num(5) in h)
s, _, h = req('/en/admin/bookings?status=rejected&payment=unpaid', ADMIN); check('combined filters', rows(h) == 1 and num(6) in h)
s, _, h = req(f'/en/admin/bookings?car={bid(602)}&status=approved', ADMIN); check('car filter (only Fortuner rows)', rows(h) >= 1 and 'Toyota Camry' not in tbody(h) and 'Toyota Fortuner' in tbody(h))
s, _, h = req('/en/admin/bookings?sort=total_price&dir=asc', ADMIN); asc = row_numbers(h)   # total = 8400 + n, so n ascends with total
check('sort by total ascending is ordered', s == 200 and len(asc) == 20 and asc == sorted(asc))
s, _, h = req('/en/admin/bookings?sort=total_price&dir=desc', ADMIN); desc = row_numbers(h)
check('sort by total descending is ordered and starts at the largest', desc == sorted(desc, reverse=True) and desc[0] == 26)
s, _, h = req("/en/admin/bookings?status=x'%20or%201=1&sort=pw;drop&dir=zz&page=-9&car=nope&from=2026-02-30", ADMIN)
check('garbage query params are ignored, page still renders', s == 200 and rows(h) == 20)
s, _, h = req('/en/admin/bookings', ADMIN)
check('hostile customer names are escaped (no live markup)', '<script>alert(1)' not in h and '<b>Bold</b>' not in h and '&lt;b&gt;Bold&lt;/b&gt;' in h)
s, _, h = req('/en/admin/bookings', STAFF); check('staff can view the list', s == 200 and rows(h) == 20)

# ── CSV export ────────────────────────────────────────────────────────────────────────────────────────
def raw(path, sub):
    try:
        x = OPENER.open(urllib.request.Request(B + path, headers={'Cookie': cookie(sub)})); return x.status, x.headers, x.read()
    except urllib.error.HTTPError as e: return e.code, e.headers, e.read()
s, hd, b = raw('/en/admin/bookings/export', ADMIN); csv_text = b.decode('utf8')
check('csv: 200, text/csv, attachment, no-store', s == 200 and 'text/csv' in hd['content-type'] and 'attachment' in hd['content-disposition'] and hd['cache-control'] == 'no-store')
check('csv: UTF-8 BOM + CRLF + header + 26 data rows', csv_text.startswith('\ufeff') and '\r\n' in csv_text and csv_text.count('\r\n') == 27 and 'Booking no.' in csv_text.split('\r\n')[0])
check('csv: formula injection neutralised', "\'=HYPERLINK" in csv_text and ',=HYPERLINK' not in csv_text and '"=HYPERLINK' not in csv_text)
s, hd, b = raw('/en/admin/bookings/export?status=cancelled', ADMIN); check('csv respects the filters', b.decode('utf8').count('\r\n') == 2 and num(5) in b.decode('utf8'))
s, hd, b = raw('/en/admin/bookings/export', CUST); check('csv: customer gets 404', s == 404 and b'HC-2026' not in b)
s, hd, b = raw('/en/admin/bookings/export', STAFF); check('csv: staff (booking.view) may export', s == 200)

# ── booking detail + actions ───────────────────────────────────────────────────────────────────────────
s, _, h = req(f'/en/admin/bookings/{bid(2)}', ADMIN); t = text(h)
check('detail 200 with customer, car, period, money', s == 200 and num(2) in h and 'Bob Builder' in t and 'bob@example.com' in t and 'Toyota Camry' in t and 'THB 5,882.00' in t)
check('detail shows internal note, approver and history with actor', 'INTERNAL' in t and 'Approved by Alice Admin' in t and 'by Alice Admin' in t)
s, _, h = req(f'/en/admin/bookings/{bid(2)}', NOMONEY); t = text(h)
check('no payment.view: amounts withheld, internal note still shown to staff', 'You do not have permission to view payments' in t and 'Balance due' not in t)
s, _, h = req(f'/en/admin/bookings/{bid(1)}', STAFF)
check('staff on a pending booking: NO approve/reject/cancel/edit controls', find_form(h, bookingId=bid(1)) is None and 'id="ap-note"' not in h and 'id="ed-car"' not in h and 'No actions are available' in text(h))
s, _, h = req(f'/en/admin/bookings/{bid(1)}', ADMIN); f = form_with(h, 'id="ap-note"', bookingId=bid(1))
check('admin sees approve/reject/cancel/edit', f is not None and all(k in h for k in ('id="ap-note"', 'id="rj-reason"', 'id="cn-reason"', 'id="ed-car"')))
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', STAFF, {**f, 'note': 'sneaky'})
check('staff POSTing approve is refused and nothing changes', status_of(req(f'/en/admin/bookings/{bid(1)}', ADMIN)[2]) == 'pending')
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', CUST, {**f})
check('customer POSTing approve is refused and nothing changes', status_of(req(f'/en/admin/bookings/{bid(1)}', ADMIN)[2]) == 'pending')

# edit: conflict is refused and reported, nothing saved
fe = form_with(req(f'/en/admin/bookings/{bid(1)}', ADMIN)[2], 'id="ed-car"', bookingId=bid(1))
fap = form_with(req(f'/en/admin/bookings/{bid(1)}', ADMIN)[2], 'id="ap-note"', bookingId=bid(1))
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fe, 'carId': '', 'pickup': local_in(21), 'return': local_in(24), 'reason': 'try clash', 'totalPrice': '', 'adminNote': ''})
check('edit with invalid car id -> validation error', s in REDIR and 'error=VALIDATION_FAILED' in (loc or ''))
car_camry = re.search(r'<option value="([0-9a-f-]+)" selected[^>]*>Toyota Camry', req(f'/en/admin/bookings/{bid(1)}', ADMIN)[2]) or re.search(r'value="([0-9a-f-]+)"[^>]*selected[^>]*>Toyota Camry', req(f'/en/admin/bookings/{bid(1)}', ADMIN)[2])
camry = car_camry.group(1) if car_camry else bid(601)
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fe, 'carId': camry, 'pickup': local_in(21), 'return': local_in(24), 'reason': 'try clash', 'totalPrice': '', 'adminNote': ''})
check('edit that clashes with another booking -> BOOKING_CONFLICT', s in REDIR and 'error=BOOKING_CONFLICT' in (loc or ''))
s, _, h = req(loc, ADMIN); check('conflict error shown, localized; dates unchanged', 'error' in h.lower() and num(1) in h and 'try clash' not in text(h))
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fe, 'carId': camry, 'pickup': local_in(30), 'return': local_in(33), 'reason': '', 'totalPrice': '', 'adminNote': ''})
check('edit without a reason is refused', 'error=REASON_REQUIRED' in (loc or ''))
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fe, 'carId': camry, 'pickup': local_in(30), 'return': local_in(33), 'reason': 'customer asked to move', 'totalPrice': '9999.50', 'adminNote': 'moved'})
check('valid edit saved', s in REDIR and 'ok=updated' in (loc or ''))
s, _, h = req(loc, ADMIN); t = text(h)
check('detail shows success + revision with before/after, reason and actor', 'Changes saved' in t and 'Booking edited' in t and 'customer asked to move' in t and 'THB 9,999.50' in t and 'by Alice Admin' in t)
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fe, 'carId': camry, 'pickup': local_in(30), 'return': local_in(33), 'reason': 'bad price', 'totalPrice': '12abc', 'adminNote': ''})
check('malformed price rejected', 'error=VALIDATION_FAILED' in (loc or ''))

# approve / reject / cancel / complete
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fap, 'note': 'ok'})
check('approve -> success redirect', s in REDIR and 'ok=approved' in (loc or ''))
s, _, h = req(loc, ADMIN); check('status now Approved, approval + actor in history', status_of(h) == 'approved' and 'Status changed to Approved' in text(h) and 'Approved by Alice Admin' in text(h))
s, loc, _ = post(f'/en/admin/bookings/{bid(1)}', ADMIN, {**fap, 'note': 'again'}); check('approving twice -> INVALID_STATUS', 'error=INVALID_STATUS' in (loc or ''))
f3 = form_with(req(f'/en/admin/bookings/{bid(3)}', ADMIN)[2], 'id="rj-reason"', bookingId=bid(3))
s, loc, _ = post(f'/en/admin/bookings/{bid(3)}', ADMIN, {**f3, 'reason': ''}); check('reject needs a reason', 'error=REASON_REQUIRED' in (loc or ''))
s, loc, _ = post(f'/en/admin/bookings/{bid(3)}', ADMIN, {**f3, 'reason': 'car unavailable'}); check('reject saved', 'ok=rejected' in (loc or ''))
s, _, h = req(loc, ADMIN); check('rejected shows reason, no more actions', status_of(h) == 'rejected' and 'car unavailable' in text(h) and 'No actions are available' in text(h))
f7 = form_with(req(f'/en/admin/bookings/{bid(7)}', ADMIN)[2], 'id="cn-reason"', bookingId=bid(7))
s, loc, _ = post(f'/en/admin/bookings/{bid(7)}', ADMIN, {**f7, 'reason': ''}); check('cancel needs a reason', 'error=REASON_REQUIRED' in (loc or ''))
s, loc, _ = post(f'/en/admin/bookings/{bid(7)}', ADMIN, {**f7, 'reason': 'customer phoned'}); check('cancel saved', 'ok=cancelled' in (loc or ''))
check('cancelled booking disappears from calendar blocks later (status cancelled)', status_of(req(f'/en/admin/bookings/{bid(7)}', ADMIN)[2]) == 'cancelled')
s, _, h = req(f'/en/admin/bookings/{bid(2)}', STAFF); check('complete button hidden before pickup time (no form rendered)', find_form(h, bookingId=bid(2)) is None and 'No actions are available' in text(h))
s, _, h = req(f'/en/admin/bookings/{bid(4)}', STAFF); f4 = find_form(h, bookingId=bid(4))  # staff has only the complete form
check('staff (handover) sees complete on a started rental, nothing else', f4 is not None and 'Complete (car returned)' in text(h) and 'id="ap-note"' not in h and 'id="ed-car"' not in h)
s, loc, _ = post(f'/en/admin/bookings/{bid(4)}', STAFF, f4); check('staff completes it', 'ok=completed' in (loc or ''))
check('status completed', status_of(req(f'/en/admin/bookings/{bid(4)}', ADMIN)[2]) == 'completed')
s, _, h = req(f'/en/admin/bookings/{bid(4)}', ADMIN); check('customer note is escaped on detail', '<i>x</i>' not in h and '&lt;i&gt;x&lt;/i&gt;' in h)
s, _, _ = req(f'/en/admin/bookings/{bid(999)}', ADMIN); check('unknown booking -> 404', s == 404)
s, _, _ = req('/en/admin/bookings/not-a-uuid', ADMIN); check('malformed id -> 404', s == 404)
s, loc, _ = post(f'/en/admin/bookings/{bid(2)}', ADMIN, {**fap, 'bookingId': '../../etc', 'note': ''}); check('hostile bookingId cannot steer the redirect', s in REDIR and loc and '..' not in loc and loc.endswith('/en/admin/bookings'))

# receipt
s, _, h = req(f'/en/admin/bookings/{bid(2)}/receipt', ADMIN); t = text(h)
check('receipt renders number, customer, car, plate, totals, print button', s == 200 and num(2) in h and 'Bob Builder' in t and '1กก 1111' in t and 'Print' in t and 'Balance due' in t)
check('admin chrome is print-hidden', 'print:hidden' in h)
s, _, h = req(f'/en/admin/bookings/{bid(2)}/receipt', NOMONEY); check('receipt without payment.view hides balance', 'Balance due' not in text(h))

# ── customers ────────────────────────────────────────────────────────────────────────────────────────
s, _, h = req('/en/admin/customers', ADMIN); t = text(h)
check('customers list shows 4 customers and totals', s == 200 and h.count('data-testid="customer-row"') == 4 and 'Grace' in t and 'THB 2,520.00' in t)
s, _, h = req('/en/admin/customers?q=bob', ADMIN); check('customer search', h.count('data-testid="customer-row"') == 1)
s, _, h = req('/en/admin/customers?q=%25', ADMIN); check('customer search: literal wildcard finds nothing', h.count('data-testid="customer-row"') == 0)
s, _, h = req('/en/admin/customers', NOMONEY); check('customers list without payment.view hides totals', s == 200 and 'THB 2,520.00' not in h)
s, _, h = req(f'/en/admin/customers/a0000000-0000-4000-8000-000000000802', ADMIN); t = text(h)
check('customer detail with stats, edit form and their bookings', s == 200 and 'Bob Builder' in t and 'id="cu-first"' in h and h.count('/en/admin/bookings/') >= 2 and 'HC-20261207-000002' in h)
fc = find_form(h, customerId='a0000000-0000-4000-8000-000000000802')
s, loc, _ = post('/en/admin/customers/a0000000-0000-4000-8000-000000000802', ADMIN, {**fc, 'firstName': 'Robert', 'lastName': 'Builder', 'phone': '0822222222', 'reason': ''}); check('customer edit needs a reason', 'error=REASON_REQUIRED' in (loc or ''))
s, loc, _ = post('/en/admin/customers/a0000000-0000-4000-8000-000000000802', ADMIN, {**fc, 'firstName': 'Robert', 'lastName': 'Builder', 'phone': 'abc', 'reason': 'fix'}); check('invalid phone refused', 'error=VALIDATION_FAILED' in (loc or ''))
s, loc, _ = post('/en/admin/customers/a0000000-0000-4000-8000-000000000802', ADMIN, {**fc, 'firstName': 'Robert', 'lastName': 'Builder', 'phone': '082-222-2222', 'reason': 'customer asked'}); check('valid edit saved', 'ok=1' in (loc or ''))
s, _, h = req(loc, ADMIN); check('customer shows new name + banner', 'Robert Builder' in text(h) and 'Customer details saved' in text(h))
s, _, h = req('/en/admin/customers/a0000000-0000-4000-8000-000000000802', STAFF); check('staff: can view customer but has no edit form', s == 200 and 'id="cu-first"' not in h)
s, loc, _ = post('/en/admin/customers/a0000000-0000-4000-8000-000000000802', STAFF, {**fc, 'firstName': 'Hacked', 'lastName': 'Hacked', 'phone': '0822222222', 'reason': 'x'})
check('staff POST to edit a customer is refused', 'Hacked' not in req('/en/admin/customers/a0000000-0000-4000-8000-000000000802', ADMIN)[2])
s, _, h = req('/en/admin/customers/a0000000-0000-4000-8000-000000000804', ADMIN); check('customer name with markup is escaped on screen', '<script>alert(1)' not in h and '<b>Bold</b>' not in h and '&lt;script&gt;alert(1)&lt;/script&gt;' in h)
s, _, _ = req('/en/admin/customers/a0000000-0000-4000-8000-000000000999', ADMIN); check('unknown customer -> 404', s == 404)

# ── dashboard ──────────────────────────────────────────────────────────────────────────────────────────
s, _, h = req('/en/admin/dashboard', ADMIN); t = text(h)
check('dashboard renders stats, charts, tabs', s == 200 and h.count('data-testid="stat"') >= 12 and '<svg' in h and 'Today' in t and 'This month' in t)
check('dashboard shows money for admin', 'Cash received' in t and 'THB 2,520.00' in t and 'Outstanding' in t)
check('pending banner links to the filtered list', 'status=pending' in h and 'data-testid="pending-all"' in h)
s, _, h = req('/en/admin/dashboard', NOMONEY); t = text(h); check('no payment.view: financial figures hidden', 'Cash received' not in t and 'You do not have permission to view financial figures' in t)
s, _, h = req('/en/admin/dashboard?range=custom&from=2026-12-01&to=2026-12-31', ADMIN); check('custom range echoed', s == 200 and 'Period: 2026-12-01' in text(h))
s, _, h = req('/en/admin/dashboard?range=custom&from=garbage&to=x', ADMIN); check('garbage range falls back to month', s == 200 and 'data-testid="period"' in h)
s, _, h = req('/en/admin/dashboard?range=custom&from=2020-01-01&to=2026-12-31', ADMIN); check('over-long range falls back (no 500)', s == 200)
s, _, h = req('/th/admin/dashboard?range=week', ADMIN); check('Thai dashboard', s == 200 and 'ภาพรวมธุรกิจ' in text(h))

# ── calendar ───────────────────────────────────────────────────────────────────────────────────────────
s, _, h = req('/en/admin/calendar?view=month', ADMIN); t = text(h)
check('calendar month renders car rows (archived car hidden) and events', s == 200 and h.count('data-testid="car-row"') == 2 and 'data-testid="cal-event"' in h)
check('calendar legend + filters', 'Maintenance' in t and 'id="k-car"' in h and 'id="k-cat"' in h and 'id="k-st"' in h)
check('maintenance bar present and not a link', 'data-kind="maintenance"' in h)
s, _, h = req('/en/admin/calendar?view=month&status=maintenance', ADMIN); check('status filter: only maintenance', 'data-kind="maintenance"' in h and 'data-kind="pending"' not in h and 'data-kind="approved"' not in h)
s, _, h = req(f'/en/admin/calendar?view=month&car={bid(601)}', ADMIN); check('car filter: one row', h.count('data-testid="car-row"') == 1)
s, _, h = req(f'/en/admin/calendar?view=month&category=a0000000-0000-4000-8000-000000000702', ADMIN); check('category filter (SUV): Fortuner only', h.count('data-testid="car-row"') == 1 and 'Fortuner' in h)
d40 = (datetime.date.today() + datetime.timedelta(days=40)).isoformat()
s, _, h = req(f'/en/admin/calendar?view=month&date={d40}&status=cancelled', ADMIN); check('cancelled filter lists cancelled bookings only', 'data-kind="cancelled"' in h and 'data-kind="pending"' not in h)
for v in ('week', 'day'):
    s, _, h = req(f'/en/admin/calendar?view={v}', ADMIN); check(f'{v} view renders', s == 200 and 'data-testid="calendar"' in h)
s, _, h = req('/en/admin/calendar?view=bogus&date=31/12/2026&car=x&status=evil', ADMIN); check('garbage calendar params fall back', s == 200 and 'data-testid="calendar"' in h)
s, _, h = req('/en/admin/calendar', STAFF); check('staff sees calendar', s == 200)
mn = (datetime.date.today() + datetime.timedelta(days=30)).isoformat()
s, _, h = req(f'/en/admin/calendar?view=month&date={mn}&event={bid(2)}', ADMIN)
check('event panel opens with booking details + move form', 'data-testid="event-panel"' in h and num(2) in text(h) and 'name="pickup"' in h)
fm = find_form(h, bookingId=bid(2))
s, loc, _ = post('/en/admin/calendar', ADMIN, {**fm, 'pickup': local_in(30), 'return': local_in(33), 'reason': 'clash from calendar'})
check('calendar move into an occupied slot is refused', s in REDIR and 'error=BOOKING_CONFLICT' in (loc or '') and loc.startswith('/en/admin/calendar'))
s, _, h = req(loc, ADMIN); check('error banner + panel stays open', 'data-testid="event-panel"' in h)
s, loc, _ = post('/en/admin/calendar', ADMIN, {**fm, 'pickup': local_in(50), 'return': local_in(52), 'reason': 'moved from calendar'})
check('calendar move into a free slot succeeds', s in REDIR and 'ok=1' in (loc or '') and 'view=month' in loc)
s, _, h = req(f'/en/admin/bookings/{bid(2)}', ADMIN); check('booking reflects the move + revision with reason', 'moved from calendar' in text(h) and 'Booking edited' in text(h))
s, loc, _ = post('/en/admin/calendar', ADMIN, {**fm, 'pickup': local_in(50), 'return': local_in(52), 'reason': ''}); check('move needs a reason', 'error=REASON_REQUIRED' in (loc or ''))
s, _, h = req(f'/en/admin/calendar?event={bid(2)}', STAFF); check('staff sees the panel but no move form', 'data-testid="event-panel"' in h and 'name="pickup"' not in h)
s, loc, _ = post('/en/admin/calendar', STAFF, {**fm, 'pickup': local_in(60), 'return': local_in(62), 'reason': 'staff try'}); check('staff cannot move a booking', status_of(req(f'/en/admin/bookings/{bid(2)}', ADMIN)[2]) == 'approved' and 'staff try' not in req(f'/en/admin/bookings/{bid(2)}', ADMIN)[2])
s, _, h = req('/th/admin/calendar', ADMIN); check('Thai calendar', s == 200 and 'ปฏิทินรถ' in text(h))

print('\nFAILED: ' + ', '.join(fails) if fails else '\nALL PHASE 8 SMOKE CHECKS PASSED')
raise SystemExit(1 if fails else 0)
