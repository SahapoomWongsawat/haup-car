"""Phase 7 customer dashboard against `next start` + tests/support/fake-phase7.mjs (fake GoTrue/PostgREST; NOT a real Supabase).
Usage:
  node tests/support/fake-phase7.mjs 54398 &
  NEXT_PUBLIC_SUPABASE_URL=http://localhost:54398 ... next start -p 3114 &
  python3 tests/support/smoke-phase7.py
Real <form> posts (Server Actions) exactly as a no-JS browser sends them; the fake emulates RLS, including the admin who can read
every booking unless the app itself filters by user_id."""
import base64, json, re, time, urllib.error, urllib.parse, urllib.request, uuid

B = 'http://localhost:3114'
fails = []
OK, OTHER, ADMIN = 'u-ok', 'u-other', 'u-admin'
def bid(n): return f'00000000-0000-4000-8000-{n:012d}'
def num(n): return f'HC-20261204-{n:06d}'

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
def post(path, sub, fields):
    bd = '----hc' + uuid.uuid4().hex
    body = ''.join(f'--{bd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k, v in fields.items()) + f'--{bd}--\r\n'
    return req(path, sub, body.encode(), {'Content-Type': f'multipart/form-data; boundary={bd}', 'Origin': B})
def unread_badge(html):
    m = re.search(r'data-testid="unread-count"[^>]*>([^<]+)<', html); return m.group(1) if m else '0'

# ── access control ────────────────────────────────────────────────────────────
for path in ('/en/bookings', f'/en/bookings/{bid(1)}', '/en/notifications'):
    s, loc, _ = req(path)
    check(f'signed-out {path} -> login with next', s in (302, 307) and loc and '/en/login' in loc and 'next=' in loc)

# ── My Bookings list ─────────────────────────────────────────────────────────
s, _, h = req('/en/bookings', OK); t = text(h)
check('list 200 for owner', s == 200)
check('list shows 10 rows on page 1 (page size)', h.count('data-testid="booking-row"') == 10)
check('list shows total 12', '12 in total' in t)
check('list has the car name + status badges', 'Toyota Camry' in t and 'Approved' in t and 'Deposit paid' in t)
check('list never shows another customer\'s booking', 'OTHER1' not in h and 'OTHER2' not in h)
check('pagination present', 'Page 1 of 2' in t or 'page 1 of 2' in t.lower())
s, _, h2 = req('/en/bookings?page=2', OK)
check('page 2 shows the remaining 2 rows', s == 200 and h2.count('data-testid="booking-row"') == 2)
s, _, h = req('/en/bookings?status=rejected', OK)
check('status filter rejected -> only #3', h.count('data-testid="booking-row"') == 1 and num(3) in h)
s, _, h = req("/en/bookings?status=x'%20or%201=1&page=-4", OK)
check('garbage status/page falls back to all/page 1 (no error)', s == 200 and h.count('data-testid="booking-row"') == 10)
s, _, h = req('/en/bookings?status=cancelled', OK)
check('empty filtered state is friendly', s == 200 and 'no bookings with this status' in text(h).lower())

# ── ADMIN opening the customer pages must see only THEIR OWN data (RLS lets admins read everything) ─────────────────────────
s, _, h = req('/en/bookings', ADMIN); t = text(h)
check('admin on /bookings sees NO customer bookings (explicit user_id filter)', s == 200 and 'data-testid="booking-row"' not in h and 'HC-2026' not in h and 'No bookings yet' in t)
s, _, h = req(f'/en/bookings/{bid(1)}', ADMIN)
check('admin cannot open a customer booking through the customer area (404)', s == 404)
s, _, h = req('/en/notifications', ADMIN)
check('admin sees no customer notifications', s == 200 and 'data-testid="notification"' not in h)

# ── Detail ───────────────────────────────────────────────────────────────────
s, _, h = req(f'/en/bookings/{bid(1)}', OK); t = text(h)
check('detail 200 + number', s == 200 and num(1) in h)
check('detail shows car, period, price per day, total, deposit', 'Toyota Camry' in t and 'THB 2,800.00' in t and 'THB 8,400.00' in t and 'THB 2,520.00' in t)
check('detail payment: confirmed deposit counted, pending slip NOT counted, balance = total - 2520', 'Paid (confirmed)' in t and 'THB 5,880.00' in t and 'awaiting review' in t.lower())
check('detail lists payments with team note, and no other customer\'s payment', 'deposit received' in t and 'OTHER-USER-PAYMENT' not in h and '777' not in t)
check('detail status history timeline', 'Booking request submitted' in t and 'Status changed to Approved' in t)
check('detail NEVER exposes the internal admin note', 'INTERNAL-ONLY-NOTE' not in h)
check('detail offers cancel form when outside the window', find_form(h, bookingId=bid(1)) is not None and 'Cancel this booking' in t)
s, _, h = req(f'/en/bookings/{bid(2)}', OK); t = text(h)
check('inside the 24h window: no cancel form, explains + contact link', find_form(h, bookingId=bid(2)) is None and 'self-cancellation window has passed' in t and '/en/contact' in h)
s, _, h = req(f'/en/bookings/{bid(3)}', OK); t = text(h)
check('rejected booking shows the reason and no cancel section', 'Car not available for those dates' in t and 'Cancel this booking' not in t)
s, _, h = req(f'/en/bookings/{bid(4)}', OK)
check('customer note is HTML-escaped (no script injection)', '<script>alert(1)</script>' not in h and '&lt;script&gt;alert(1)&lt;/script&gt;' in h)
s, _, _ = req(f'/en/bookings/{bid(101)}', OK); check("another customer's booking id -> 404 (no leak)", s == 404)
s, _, _ = req('/en/bookings/not-a-uuid', OK); check('malformed id -> 404', s == 404)
s, _, h = req(f'/th/bookings/{bid(1)}', OK); t = text(h)
check('Thai rendering', s == 200 and 'อนุมัติแล้ว' in t and 'ประวัติสถานะ' in t and 'ยอดคงเหลือ' in t)

# ── Cancel ──────────────────────────────────────────────────────────────────────
s, _, h = req(f'/en/bookings/{bid(5)}', OK); f = find_form(h, bookingId=bid(5))
check('cancel form carries Next action fields', f is not None and any(k.startswith('$ACTION') for k in f))
s, loc, _ = post(f'/en/bookings/{bid(5)}', ADMIN, {**f, 'reason': 'staff tries via customer area'})   # ADMIN has booking.cancel => the RPC itself WOULD allow it
check('staff cannot cancel someone else\'s booking through the customer action', s in (302, 303, 307) and loc and 'error=BOOKING_NOT_FOUND' in loc)
s, _, h = req(f'/en/bookings/{bid(5)}', OK)
check('...and the booking is still pending', 'data-testid="booking-status">Pending' in h or re.search(r'data-testid="booking-status"[^>]*>\s*Pending', h) is not None)
s, loc, _ = post(f'/en/bookings/{bid(2)}', OK, {**find_form(req(f'/en/bookings/{bid(1)}', OK)[2], bookingId=bid(1)), 'bookingId': bid(2), 'reason': 'x'})
check('cancel inside the window is refused by the database rule', s in (302, 303, 307) and loc and 'error=CANCEL_WINDOW_PASSED' in loc)
s, _, h = req(loc, OK); check('error banner shown, localized', 'self-cancel' in text(h).lower() or 'cancel' in text(h).lower())
s, loc, _ = post(f'/en/bookings/{bid(5)}', OK, {**f, 'reason': 'plans changed'})
check('owner cancel -> redirect with notice', s in (302, 303, 307) and loc and 'notice=cancelled' in loc)
s, _, h = req(loc, OK); t = text(h)
check('detail now cancelled, with reason + history, no cancel form', 'Your booking has been cancelled' in t and 'plans changed' in t and find_form(h, bookingId=bid(5)) is None and 'Status changed to Cancelled' in t)
s, loc, _ = post(f'/en/bookings/{bid(5)}', OK, {**f, 'reason': 'again'})
check('cancelling twice -> INVALID_STATUS, nothing breaks', s in (302, 303, 307) and loc and 'error=INVALID_STATUS' in loc)
s, loc, _ = post(f'/en/bookings/{bid(5)}', OK, {**f, 'bookingId': '../../admin', 'reason': ''})
check('hostile bookingId cannot be used as a redirect target', s in (302, 303, 307) and loc and '..' not in loc and loc.endswith('/en/bookings'))

# ── Notifications ─────────────────────────────────────────────────────────────
s, _, h = req('/en/notifications', OK); t = text(h)
check('notifications 200, 5 items', s == 200 and h.count('data-testid="notification"') == 5)
check('header bell shows unread count (3)', unread_badge(h) == '3')
check('known types translated, unknown type falls back', 'Booking approved' in t and 'Payment update' in t and 'There is a new update on your account' in t)
check('valid payload links to the booking; invalid booking id gets no link', f'/en/bookings/{bid(1)}' in h and 'not-a-uuid' not in h)
check('no other customer\'s notification', 'OTHER2' not in h)
s, _, h = req('/en/notifications?filter=unread', OK)
check('unread filter shows only unread', h.count('data-testid="notification"') == 3 and h.count('data-unread="false"') == 0)
n1 = 'e0000000-0000-4000-8000-000000000001'
f = find_form(req('/en/notifications', OK)[2], notificationId=n1)
s, loc, _ = post('/en/notifications', OK, f)
check('mark one read redirects back', s in (302, 303, 307) and loc and '/en/notifications' in loc)
s, _, h = req('/en/notifications', OK); check('badge drops to 2 and item no longer unread', unread_badge(h) == '2' and h.count('data-unread="true"') == 2)
other_n = 'e0000000-0000-4000-8000-0000000000a1'
post('/en/notifications', OK, {**f, 'notificationId': other_n})
s, _, h = req('/en/notifications', OTHER)
check("marking someone else's notification does nothing to it", unread_badge(h) == '1')
f_all = find_form(req('/en/notifications', OK)[2], filter='')
s, loc, _ = post('/en/notifications', OK, f_all)
s, _, h = req('/en/notifications', OK); check('mark all read -> badge gone', 'data-testid="unread-count"' not in h and 'data-unread="true"' not in h)
s, _, h = req('/en/notifications', OTHER); check("mark all did not touch another user's notifications", unread_badge(h) == '1')
s, _, h = req('/th/notifications?filter=unread', OK); check('Thai empty state', s == 200 and 'ไม่มีการแจ้งเตือนที่ยังไม่อ่าน' in text(h))

# ── Menu links ──────────────────────────────────────────────────────────────────
s, _, h = req('/en', OK)
check('user menu links to My bookings + Notifications', '/en/bookings' in h and '/en/notifications' in h)

print('\nFAILED: ' + ', '.join(fails) if fails else '\nALL PHASE 7 SMOKE CHECKS PASSED')
raise SystemExit(1 if fails else 0)
