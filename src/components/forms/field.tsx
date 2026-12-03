import type { ReactNode } from 'react';

export const inputClass =
  'h-11 w-full rounded-xl border border-brand-primary/20 bg-white px-3 text-sm text-ink placeholder:text-ink/40 focus:border-brand-secondary focus:outline-none focus:ring-2 focus:ring-brand-secondary/30 disabled:bg-canvas';

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium text-ink">{label}</label>
      {children}
      {hint && !error ? <p className="text-xs text-ink/60">{hint}</p> : null}
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}

export function Banner({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = { error: 'border-danger/30 bg-danger/10 text-danger', success: 'border-success/30 bg-success/10 text-success', info: 'border-brand-secondary/30 bg-brand-light text-brand-primary' };
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-sm ${styles[kind]}`}>{children}</div>;
}

export function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="rounded-card bg-surface p-6 shadow-soft sm:p-8">
      <h1 className="text-2xl font-bold text-brand-primary">{title}</h1>
      {subtitle ? <p className="mt-1 text-sm text-ink/70">{subtitle}</p> : null}
      <div className="mt-6">{children}</div>
    </section>
  );
}
