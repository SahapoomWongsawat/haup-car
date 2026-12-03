export const BUSINESS_TIMEZONE = 'Asia/Bangkok';
type DateInput = Date | string | number;

// en-GB gives DD/MM/YYYY with the Gregorian year for BOTH languages (th-TH would print Buddhist years).
const dateFmt = new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TIMEZONE, day: '2-digit', month: '2-digit', year: 'numeric' });
const timeFmt = new Intl.DateTimeFormat('en-GB', { timeZone: BUSINESS_TIMEZONE, hour: '2-digit', minute: '2-digit', hour12: false });

export const formatDate = (d: DateInput) => dateFmt.format(new Date(d));
export const formatTime = (d: DateInput) => timeFmt.format(new Date(d));
export const formatDateTime = (d: DateInput) => `${formatDate(d)} ${formatTime(d)}`;

export function formatTHB(amount: number | string, locale: 'th' | 'en' = 'th') {
  return new Intl.NumberFormat(locale === 'th' ? 'th-TH' : 'en-US', { style: 'currency', currency: 'THB' }).format(Number(amount));
}

/** Convert a Bangkok wall-clock date+time (from the booking form) into a UTC ISO string. Thailand has no DST (UTC+7). */
export function bangkokToUtcIso(date: string, time: string): string {
  const d = new Date(`${date}T${time}:00+07:00`);
  if (Number.isNaN(d.getTime())) throw new RangeError('Invalid date/time');
  return d.toISOString();
}

const ymdFmt = new Intl.DateTimeFormat('en-CA', { timeZone: BUSINESS_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' });
/** 'YYYY-MM-DD' of an instant, as seen in Bangkok. */
export const bangkokDateString = (d: DateInput) => ymdFmt.format(new Date(d));
/** Add whole days to a 'YYYY-MM-DD' calendar date (timezone-free arithmetic). */
export function addDaysToDate(date: string, days: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}
/** 00:00 … 23:30 in 30-minute steps for time <select>s. */
export const TIME_OPTIONS: string[] = Array.from({ length: 48 }, (_, i) => `${String(Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
