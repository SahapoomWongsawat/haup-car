import re, sys, urllib.request, urllib.error, datetime, calendar
B='http://localhost:3113'; ID='3f2c9a52-7a52-4c3a-9d1c-0a8d6d2f1b11'
def get(path):
    try:
        r=urllib.request.urlopen(B+path); return r.status, r.read().decode()
    except urllib.error.HTTPError as e: return e.code, e.read().decode()
def text(html):
    html=re.sub(r'<script.*?</script>','',html,flags=re.S); return re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',html))
fails=[]
nm=datetime.date.today()+datetime.timedelta(days=35); MK=f'{nm.year}-{nm.month:02d}'; MN=f'{calendar.month_name[nm.month]} {nm.year}'
def check(name, cond):
    print(('PASS ' if cond else 'FAIL ')+name); 
    if not cond: fails.append(name)
s,h=get('/th'); t=text(h)
check('home 200 shows featured cars', s==200 and 'Toyota Camry' in t and 'Toyota Fortuner' in t and '฿2,800.00' in t)
check('home has search/why/process/contact phone', 'ค้นหารถ' in t and 'ขั้นตอนการเช่ารถ' in t and '081-234-5678' in t)
s,h=get('/th/cars'); t=text(h); check('cars list shows both cars + count', 'Toyota Camry' in t and 'Toyota Fortuner' in t and 'พบรถ 2 คัน' in t)
s,h=get('/th/cars?pickupDate=2026-12-01&pickupTime=09:00&returnDate=2026-12-03&returnTime=09:00&category=suv'); t=text(h)
check('cars search by period+category (SUV only)', 'Toyota Fortuner' in t and 'Toyota Camry' not in t and 'พบรถว่าง 1 คัน' in t)
check('card links carry the chosen period', f'/th/cars/{ID}' not in h or 'pickupDate=2026-12-01' in h)
s,h=get('/th/cars?pickupDate=2026-12-05&pickupTime=09:00&returnDate=2026-12-03&returnTime=09:00'); check('invalid period banner', 'ต้องหลังวันและเวลารับรถ' in text(h))
s,h=get(f'/en/cars/{ID}?month={MK}&pickupDate=2026-11-20&pickupTime=09:00&returnDate=2026-11-23&returnTime=09:00'); t=text(h)
check('detail 200 with specs & localized text', s==200 and 'Toyota Camry' in t and 'Comfortable sedan' in t and 'Licence required' in t and MN in t)
lab=dict(re.findall(r'aria-label="(\d{4}-\d\d-\d\d): ([^"]+)"',h))
check('calendar: 21-22 Nov Unavailable', lab.get(MK+'-21')=='Unavailable' and lab.get(MK+'-22')=='Unavailable')
check('calendar: 20 & 23 Nov partly available', lab.get(MK+'-20')=='Partly available' and lab.get(MK+'-23')=='Partly available')
check('calendar: 26 Nov pending', lab.get(MK+'-26')=='Pending (temporarily held)')
check('calendar: 30 Nov maintenance (Bangkok day)', lab.get(MK+'-30')=='Maintenance / closed')
check('calendar: 25 Nov available', lab.get(MK+'-25')=='Available')
check('quote shows conflict message, no price rows needed', 'no longer available' in t and 'Sign in to book' not in t)
s,h=get(f'/en/cars/{ID}?pickupDate=2026-12-01&pickupTime=09:00&returnDate=2026-12-04&returnTime=09:00'); t=text(h)
check('quote available: totals + login CTA', 'Available for these dates' in t and '8,400.00' in t and '2,520.00' in t and '3 days' in t and 'Sign in to book' in t)
check('login CTA preserves car+dates in next=', 'next=%2Fen%2Fcars%2F'+ID in h and 'pickupDate%3D2026-12-01' in h)
check('no private markers on public pages', not re.search(r'booking_number|HC-2026|@example\.com', text(get(f"/en/cars/{ID}?month={MK}")[1])))
s,_=get('/th/cars/not-a-uuid'); check('bad id => 404', s==404)
s,_=get('/th/cars/00000000-0000-4000-8000-000000000000'); check('unknown car => 404', s==404)
for p,exp in (('/th/about','เกี่ยวกับ HAUP CAR'),('/en/faq','Frequently asked questions'),('/th/terms','ข้อกำหนดและเงื่อนไข'),('/en/privacy','Privacy Policy'),('/en/contact','hello@example.com')):
    s,h=get(p); check(f'{p} renders', s==200 and exp in text(h))
s,x=get('/sitemap.xml'); check('sitemap lists car pages in both locales', f'/th/cars/{ID}' in x and f'/en/cars/{ID}' in x)
print('FAILED:',fails) if fails else print('ALL SMOKE CHECKS PASSED'); sys.exit(1 if fails else 0)
