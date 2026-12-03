import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

export const inputClass =
  'h-12 w-full rounded-lg border border-brand-primary/15 bg-white px-3.5 text-sm text-ink shadow-sm shadow-brand-navy/5 transition-colors placeholder:text-ink/40 hover:border-brand-primary/25 focus:border-brand-secondary focus:outline-none focus:ring-2 focus:ring-brand-secondary/20 disabled:bg-canvas';

export function SelectField({ className, wrapperClassName, children, ...props }: React.ComponentProps<'select'> & { wrapperClassName?: string }) {
  return (
    <span className={cn('relative block min-w-0', wrapperClassName)}>
      <select {...props} className={cn(inputClass, 'cursor-pointer appearance-none pr-10', className)}>{children}</select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ink/50" aria-hidden />
    </span>
  );
}

export function Field({ label, error, hint, children, htmlFor }: { label: string; error?: string; hint?: string; children: ReactNode; htmlFor: string }) {
  return (
    <div className="space-y-2">
      <label htmlFor={htmlFor} className="text-sm font-semibold text-ink/85">{label}</label>
      {children}
      {hint && !error ? <p className="text-xs text-ink/60">{hint}</p> : null}
      {error ? <p role="alert" className="text-xs text-danger">{error}</p> : null}
    </div>
  );
}

export function Banner({ kind, children }: { kind: 'error' | 'success' | 'info'; children: ReactNode }) {
  const styles = { error: 'border-danger/20 bg-danger/5 text-danger', success: 'border-success/20 bg-success/5 text-success', info: 'border-brand-secondary/20 bg-brand-light text-brand-primary' };
  return <div role={kind === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-3 text-sm ${styles[kind]}`}>{children}</div>;
}

export function Card({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-card border border-brand-primary/10 bg-surface shadow-soft">
      <header className="bg-brand-navy px-6 py-5 text-white sm:px-8">
        <h1 className="text-2xl font-bold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-white/70">{subtitle}</p> : null}
      </header>
      <div className="p-6 sm:p-8">{children}</div>
    </section>
  );
}
