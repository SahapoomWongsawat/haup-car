"""Signed-in booking flow against `next start` + tests/support/fake-postgrest.mjs (fake GoTrue + RPCs; NOT a real Supabase).
Usage: node tests/support/fake-postgrest.mjs 54399 &  next start -p 3113 &  python3 tests/support/smoke-booking-flow.py
Env for next: NEXT_PUBLIC_SUPABASE_URL=http://localhost:54399 (cookie name is derived from the host: sb-localhost-auth-token).
It submits the real <form> (Server Action) exactly as a no-JS browser would, so the action, proxy, RLS-shaped reads and pages run for real."""
import base64, json, re, sys, time, urllib.error, urllib.parse, urllib.request, uuid

B = 'http://localhost:3113'
CAR = '3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11'
Q = 'pickupDate=2026-12-01&pickupTime=09:00&returnDate=2026-12-04&returnTime=09:00'
fails = []

def b64(d): return base64.urlsafe_b64encode(d).rstrip(b'=').decode()
def session_cookie(sub):
    exp = int(time.time()) + 3600
    jwt = '.'.join([b64(b'{"alg":"HS256","typ":"JWT"}'), b64(json.dumps({'sub': sub, 'exp': exp, 'role': 'authenticated'}).encode()), 'sig'])
    sess = {'access_token': jwt, 'refresh_token': 'r', 'expires_at': exp, 'expires_in': 3600, 'token_type': 'bearer',
            'user': {'id': sub, 'aud': 'authenticated', 'role': 'authenticated', 'email': f'{sub}@example.com'}}
    return 'sb-localhost-auth-token=base64-' + b64(json.dumps(sess).encode())

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a, **k): return None
OPENER = urllib.request.build_opener(NoRedirect)

def req(path, sub=None, data=None, headers=None):
    h = {'Cookie': session_cookie(sub)} if sub else {}
    h.update(headers or {})
    r = urllib.request.Request(B + path, data=data, headers=h)
    try:
        x = OPENER.open(r); return x.status, x.headers.get('Location'), x.read().decode()
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Location'), e.read().decode()

def text(html):
    html = re.sub(r'<script.*?</script>', '', html, flags=re.S)
    return re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', html))

def check(name, cond):
    print(('PASS ' if cond else 'FAIL ') + name)
    if not cond: fails.append(name)

def review_form(html):
    """Hidden inputs of the booking <form>, read tag by tag. React's $ACTION_ID_* input has no value attribute,
    and without it Next.js rejects the POST ("Invalid Server Action request")."""
    m = re.search(r'<form[^>]*>(?:(?!</form>).)*name="carId"(?:(?!</form>).)*</form>', html, flags=re.S)
    if not m: return None
    fields = {}
    for tag in re.findall(r'<input\b[^>]*>', m.group(0)):
        if 'type="hidden"' not in tag: continue
        name = re.search(r'name="([^"]+)"', tag)
        if name: fields[name.group(1)] = (re.search(r'value="([^"]*)"', tag) or [None, ''])[1]
    return fields

def post_form(path, sub, fields):
    boundary = '----hc' + uuid.uuid4().hex
    body = ''.join(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n' for k, v in fields.items()) + f'--{boundary}--\r\n'
    return req(path, sub, body.encode(), {'Content-Type': f'multipart/form-data; boundary={boundary}', 'Origin': B})

REVIEW = f'/en/cars/{CAR}/book?{Q}'
def submit(sub, note='first trip', **override):
    s, _, h = req(REVIEW, sub); f = review_form(h)
    if not f: return None
    f = {**f, 'note': note, **override}
    return post_form(REVIEW, sub, f)

# 1. signed-in car page offers the review step, not the sign-in link
s, _, h = req(f'/en/cars/{CAR}?{Q}', 'u-ok'); t = text(h)
check('signed-in detail: "Review booking" link carries the dates', s == 200 and 'Review booking' in t and f'/en/cars/{CAR}/book?' in h and 'pickupDate=2026-12-01' in h)
check('signed-in detail: no "Sign in to book"', 'Sign in to book' not in t)

# 2. review page
s, _, h = req(REVIEW, 'u-ok'); t = text(h); f = review_form(h)
check('review page: summary, estimated total and deposit', s == 200 and 'Booking summary' in t and '8,400.00' in t and '2,520.00' in t)
check('review page: form posts car + period, button enabled', bool(f) and f.get('carId') == CAR and f.get('pickupDate') == '2026-12-01' and f.get('returnTime') == '09:00'
      and re.search(r'<button[^>]*type="submit"(?![^>]*disabled)[^>]*>', h) is not None and 'Send booking request' in t)
check('review page: no readiness warnings for a complete, verified profile', 'Verify your email' not in t and 'Add a phone number' not in t)
s, loc, _ = req(f'/en/cars/{CAR}/book', 'u-ok')
check('review page without dates sends the customer back to the car page', s in (307, 308, 303, 302) and (loc or '').endswith(f'/en/cars/{CAR}'))
s, _, _ = req('/en/cars/not-a-uuid/book?' + Q, 'u-ok'); check('review page with a bad car id => 404', s == 404)

# 3. create the booking (real Server Action POST) -> confirmation
r = submit('u-ok'); s, loc, _ = r if r else (0, None, '')
check('submitting the form redirects to the confirmation page', s in (303, 307) and re.search(r'/en/booking-confirmation/[0-9a-f-]{36}$', loc or '') is not None)
conf = urllib.parse.urlparse(loc or '').path
s, _, h = req(conf, 'u-ok'); t = text(h)
check('confirmation: booking number from the database', s == 200 and 'HC-20261204-000001' in t)
check('confirmation: pending approval + unpaid, car, amounts', 'Pending approval' in t and 'Unpaid' in t and 'Toyota Camry' in t and '8,400.00' in t and '2,520.00' in t)
check('confirmation: period shown in Bangkok time', '01/12/2026 09:00' in t and '04/12/2026 09:00' in t)
check('confirmation is noindex', 'noindex' in h)

# 4. privacy + auth on the confirmation page
s, _, _ = req(conf, 'u-other'); check("another customer opening this booking's id => 404", s == 404)
s, loc, _ = req(conf); check('signed-out visitor => login redirect', s in (307, 308, 303, 302) and '/en/login' in (loc or ''))
s, _, _ = req('/en/booking-confirmation/not-a-uuid', 'u-ok'); check('confirmation with a bad id => 404', s == 404)

# 5. same window again (double submit / race loser) => conflict banner, no second booking
r = submit('u-ok'); s, loc, _ = r if r else (0, None, '')
check('conflicting window redirects back with BOOKING_CONFLICT', s in (303, 307) and 'bookingError=BOOKING_CONFLICT' in (loc or '') and f'/en/cars/{CAR}' in (loc or ''))
s, _, h = req(urllib.parse.urlparse(loc or '/').path + '?' + urllib.parse.urlparse(loc or '').query, 'u-ok')
check('conflict banner is translated, dates preserved', 'These dates are no longer available' in text(h) and 'value="2026-12-01"' in h)
r = submit('u-other'); s, loc, _ = r if r else (0, None, '')
check('a different customer is refused the same held window', s in (303, 307) and 'bookingError=BOOKING_CONFLICT' in (loc or ''))

# 6. readiness
s, _, h = req(REVIEW, 'u-nophone'); t = text(h)
check('no phone: warning + link to profile + button disabled', 'Add a phone number' in t and '/en/profile' in h and re.search(r'<button[^>]*type="submit"[^>]*disabled', h) is not None)
f2 = review_form(h); r = post_form(REVIEW, 'u-nophone', {**f2, 'note': ''}) if f2 else (0, None, '')
check('no phone: forced POST is still refused by the database rule', r[0] in (303, 307) and 'bookingError=PROFILE_INCOMPLETE' in (r[1] or ''))
s, _, h = req(urllib.parse.urlparse(r[1] or '/').path + '?' + urllib.parse.urlparse(r[1] or '').query, 'u-nophone'); t = text(h)
check('PROFILE_INCOMPLETE message + profile link on the car page', 'phone' in t.lower() and '/en/profile' in h)
s, _, h = req(REVIEW, 'u-unverified'); check('unverified email: warning + button disabled', 'Verify your email' in text(h) and re.search(r'<button[^>]*type="submit"[^>]*disabled', h) is not None)

# 7. hostile / signed-out POSTs
s, _, h = req(REVIEW, 'u-ok'); f = review_form(h)
r = post_form(REVIEW, None, {**f, 'note': ''}); check('signed-out POST => login redirect, nothing created', r[0] in (303, 307) and '/en/login' in (r[1] or ''))
r = post_form(REVIEW, 'u-ok', {**f, 'carId': '../admin'}); check('non-UUID carId in POST => safe redirect to /cars', r[0] in (303, 307) and (r[1] or '').endswith('/en/cars') )
r = post_form(REVIEW, 'u-ok', {**f, 'returnDate': '2026-11-01'}); check('return before pickup => VALIDATION_FAILED, not an RPC call', r[0] in (303, 307) and 'bookingError=VALIDATION_FAILED' in (r[1] or ''))
r = post_form(REVIEW, 'u-ok', {**f, 'note': 'x' * 1001}); check('over-long note => VALIDATION_FAILED', r[0] in (303, 307) and 'bookingError=VALIDATION_FAILED' in (r[1] or ''))

print('FAILED:', fails) if fails else print('ALL BOOKING-FLOW CHECKS PASSED'); sys.exit(1 if fails else 0)
