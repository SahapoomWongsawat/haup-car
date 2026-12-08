/** Instant placeholder shown while a route's data loads (used by loading.tsx). */
export function PageSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div aria-busy="true" className="min-w-0 animate-pulse space-y-5">
      <div className="space-y-2">
        <div className="h-8 w-1/3 rounded-lg bg-brand-primary/10" />
        <div className="h-4 w-1/2 rounded bg-brand-primary/5" />
      </div>
      <div className="space-y-3 rounded-card bg-surface p-4 shadow-soft">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="h-10 rounded-lg bg-brand-primary/5" />
        ))}
      </div>
    </div>
  );
}
