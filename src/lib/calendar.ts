import { BUSINESS_TIMEZONE } from '@/lib/utils/datetime';

export type BlockKind = 'pending' | 'booked' | 'maintenance';
export type Block = { start: string | Date; end: string | Date; kind: BlockKind };
export type DayStatus = 'available' | BlockKind;
export type DayCell = { date: string; day: number; status: DayStatus; partial: boolean; past: boolean };

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const BANGKOK_OFFSET = 7 * HOUR; // Thailand has no DST
const PRIORITY: Record<BlockKind, number> = { maintenance: 3, booked: 2, pending: 1 };

void BUSINESS_TIMEZONE;

/** UTC ms of 00:00 Bangkok on the given calendar date. */
const dayStartMs = (y: number, m: number, d: number) => Date.UTC(y, m - 1, d) - BANGKOK_OFFSET;

export function parseMonthParam(value: string | undefined, nowMs: number): { year: number; month: number } {
  const nowBkk = new Date(nowMs + BANGKOK_OFFSET);
  const cur = { year: nowBkk.getUTCFullYear(), month: nowBkk.getUTCMonth() + 1 };
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(value ?? '');
  if (!m) return cur;
  const year = Number(m[1]); const month = Number(m[2]);
  const idx = year * 12 + month - 1;
  const curIdx = cur.year * 12 + cur.month - 1;
  return idx < curIdx || idx > curIdx + 12 ? cur : { year, month }; // viewable window: this month .. +12 months
}

export function shiftMonth({ year, month }: { year: number; month: number }, delta: number) {
  const idx = year * 12 + (month - 1) + delta;
  return { year: Math.floor(idx / 12), month: (idx % 12) + 1 };
}
export const monthKey = ({ year, month }: { year: number; month: number }) => `${year}-${String(month).padStart(2, '0')}`;

/** [start, end) ISO strings covering the month in Bangkok time (for the availability query). */
export function monthRange({ year, month }: { year: number; month: number }) {
  const next = shiftMonth({ year, month }, 1);
  return { fromIso: new Date(dayStartMs(year, month, 1)).toISOString(), toIso: new Date(dayStartMs(next.year, next.month, 1)).toISOString() };
}

export function buildMonth(ym: { year: number; month: number }, blocks: Block[], nowMs: number): { leadingBlanks: number; cells: DayCell[] } {
  const { year, month } = ym;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const leadingBlanks = new Date(Date.UTC(year, month - 1, 1)).getUTCDay(); // Sunday = 0
  const parsed = blocks.map((b) => ({ s: new Date(b.start).getTime(), e: new Date(b.end).getTime(), kind: b.kind }));

  const cells: DayCell[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const s = dayStartMs(year, month, d);
    const e = s + DAY;
    const hits = parsed.filter((b) => b.s < e && b.e > s);
    let status: DayStatus = 'available';
    let partial = false;
    if (hits.length) {
      status = hits.reduce<BlockKind>((best, h) => (PRIORITY[h.kind] > PRIORITY[best] ? h.kind : best), hits[0]!.kind);
      // merge clipped intervals to see whether the whole day is covered
      const iv = hits.map((h) => [Math.max(h.s, s), Math.min(h.e, e)] as const).sort((a, b) => a[0] - b[0]);
      let covered = 0; let curS = iv[0]![0]; let curE = iv[0]![1];
      for (const [a, b] of iv.slice(1)) { if (a <= curE) curE = Math.max(curE, b); else { covered += curE - curS; curS = a; curE = b; } }
      covered += curE - curS;
      partial = covered < DAY;
    }
    cells.push({ date: `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`, day: d, status, partial, past: e <= nowMs });
  }
  return { leadingBlanks, cells };
}
