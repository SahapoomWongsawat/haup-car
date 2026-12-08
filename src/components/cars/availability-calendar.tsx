import { getTranslations } from 'next-intl/server';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { buildMonth, monthKey, shiftMonth, type Block, type DayStatus } from '@/lib/calendar';
import { asLocale, intlTag } from '@/lib/car-format';
import { nowMs } from '@/lib/utils/now';
import { formatDateTime } from '@/lib/utils/datetime';

const COLORS: Record<DayStatus, string> = {
  available: 'color-mix(in srgb, var(--color-success) 22%, white)',
  pending: 'color-mix(in srgb, var(--color-warning) 55%, white)',
  booked: 'color-mix(in srgb, var(--color-danger) 38%, white)',
  maintenance: '#cbd2db',
};

/** Public calendar: colours only. Built from get_car_availability(), which carries no customer data. */
export async function AvailabilityCalendar({ locale, ym, blocks, basePath, query }: {
  locale: string; ym: { year: number; month: number }; blocks: Block[]; basePath: string; query: Record<string, string>;
}) {
  const t = await getTranslations({ locale, namespace: 'car' });
  const tag = intlTag(asLocale(locale));
  const { leadingBlanks, cells } = buildMonth(ym, blocks, nowMs());
  const maintenancePeriods = [...new Map(blocks.filter((block) => block.kind === 'maintenance').map((block) => [`${new Date(block.start).toISOString()}|${new Date(block.end).toISOString()}`, block])).values()];
  const title = new Intl.DateTimeFormat(tag, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(ym.year, ym.month - 1, 1)));
  const weekdays = Array.from({ length: 7 }, (_, i) => new Intl.DateTimeFormat(tag, { weekday: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 10, 1 + i)))); // 1 Nov 2026 = Sunday
  const prev = shiftMonth(ym, -1); const next = shiftMonth(ym, 1);
  const cur = new Date(nowMs() + 7 * 3600_000); const curIdx = cur.getUTCFullYear() * 12 + cur.getUTCMonth();
  const canPrev = ym.year * 12 + ym.month - 1 > curIdx; const canNext = ym.year * 12 + ym.month - 1 < curIdx + 12;
  const nav = 'grid size-9 place-items-center rounded-lg border border-brand-primary/15 text-brand-primary hover:bg-brand-light';
  const legend: { status: DayStatus | 'partial' | 'past'; swatch: string }[] = [
    { status: 'available', swatch: COLORS.available }, { status: 'pending', swatch: COLORS.pending }, { status: 'booked', swatch: COLORS.booked },
    { status: 'maintenance', swatch: COLORS.maintenance },
    { status: 'partial', swatch: `linear-gradient(135deg, ${COLORS.booked} 50%, ${COLORS.available} 50%)` },
  ];
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold capitalize text-brand-primary">{title}</h3>
        <div className="flex gap-2">
          {canPrev ? <Link href={{ pathname: basePath, query: { ...query, month: monthKey(prev) } }} className={nav} aria-label={t('prevMonth')}><ChevronLeft className="size-4" /></Link> : <span className={`${nav} opacity-30`} aria-hidden><ChevronLeft className="size-4" /></span>}
          {canNext ? <Link href={{ pathname: basePath, query: { ...query, month: monthKey(next) } }} className={nav} aria-label={t('nextMonth')}><ChevronRight className="size-4" /></Link> : <span className={`${nav} opacity-30`} aria-hidden><ChevronRight className="size-4" /></span>}
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs">
        {weekdays.map((w) => <div key={w} className="py-1 font-medium text-ink/60">{w}</div>)}
        {Array.from({ length: leadingBlanks }, (_, i) => <div key={`b${i}`} />)}
        {cells.map((c) => {
          const bg = c.partial ? `linear-gradient(135deg, ${COLORS[c.status]} 50%, ${COLORS.available} 50%)` : COLORS[c.status];
          const label = `${c.date}: ${t(`legend.${c.partial ? 'partial' : c.status}`)}`;
          return <div key={c.date} role="img" aria-label={label} title={label} style={{ background: bg }} className={`grid aspect-square place-items-center rounded-lg text-sm font-medium text-ink ${c.past ? 'opacity-35' : ''}`}>{c.day}</div>;
        })}
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink/70">
        {legend.map((l) => <li key={l.status} className="flex items-center gap-1.5"><span className="size-3.5 rounded" style={{ background: l.swatch }} />{t(`legend.${l.status}`)}</li>)}
      </ul>
      {maintenancePeriods.length > 0 ? <section className="mt-4 rounded-xl border border-slate-300 bg-slate-50 p-4">
        <h4 className="text-sm font-bold text-brand-navy">{t('maintenancePeriods')}</h4>
        <ul className="mt-2 space-y-1.5 text-sm text-ink">{maintenancePeriods.map((block) => <li key={`${block.start}-${block.end}`} className="flex flex-wrap justify-between gap-x-3"><span>{t('legend.maintenance')}</span><span className="font-semibold">{formatDateTime(block.start)} → {formatDateTime(block.end)}</span></li>)}</ul>
      </section> : null}
      <p className="mt-3 text-xs text-ink/60">{t('availabilityHelp')}</p>
    </div>
  );
}
