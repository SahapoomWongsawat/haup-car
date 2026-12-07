/** Dependency-free, server-rendered bar chart (inline SVG). Accessible: role=img + a visually-hidden data table. */
export type BarDatum = { label: string; value: number };

export function BarChart({ data, title, format, color = 'var(--color-brand-secondary, #3778BB)' }: { data: BarDatum[]; title: string; format: (n: number) => string; color?: string }) {
  const W = 640, H = 200, PAD_L = 8, PAD_B = 22, PAD_T = 8;
  const max = Math.max(1, ...data.map((d) => d.value));
  const n = Math.max(1, data.length);
  const slot = (W - PAD_L) / n;
  const bw = Math.max(2, Math.min(36, slot * 0.7));
  const every = Math.ceil(n / 8); // at most ~8 x-labels
  return (
    <figure>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title}: ${data.map((d) => `${d.label} ${format(d.value)}`).join(', ')}`} className="h-auto w-full">
        <line x1={PAD_L} x2={W} y1={H - PAD_B} y2={H - PAD_B} stroke="currentColor" strokeOpacity="0.15" />
        {data.map((d, i) => {
          const h = Math.round(((H - PAD_B - PAD_T) * d.value) / max);
          const x = PAD_L + i * slot + (slot - bw) / 2;
          return (
            <g key={d.label}>
              <rect x={x} y={H - PAD_B - h} width={bw} height={h} rx="3" fill={color}><title>{`${d.label}: ${format(d.value)}`}</title></rect>
              {i % every === 0 ? <text x={x + bw / 2} y={H - 6} textAnchor="middle" fontSize="10" fill="currentColor" fillOpacity="0.6">{d.label.length > 7 ? d.label.slice(5) : d.label}</text> : null}
            </g>
          );
        })}
      </svg>
      <table className="sr-only"><caption>{title}</caption><tbody>{data.map((d) => <tr key={d.label}><th scope="row">{d.label}</th><td>{format(d.value)}</td></tr>)}</tbody></table>
    </figure>
  );
}

export function HBars({ data, format }: { data: { label: string; value: number }[]; format: (n: number) => string }) {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <ul className="space-y-3">
      {data.map((d) => (
        <li key={d.label}>
          <div className="mb-1 flex justify-between gap-3 text-sm"><span className="truncate font-medium">{d.label}</span><span className="shrink-0 text-ink/60">{format(d.value)}</span></div>
          <div className="h-2 overflow-hidden rounded-full bg-brand-light"><div className="h-full rounded-full bg-brand-secondary" style={{ width: `${Math.max(3, Math.round((d.value / max) * 100))}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}
