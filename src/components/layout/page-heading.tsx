import type { ReactNode } from 'react';

export function PageHeading({ title, subtitle, eyebrow, actions, className = '' }: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`relative isolate mb-7 flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-card bg-linear-to-br from-brand-navy via-brand-primary to-brand-secondary/80 px-5 py-6 text-white shadow-lift sm:px-8 sm:py-8 ${className}`}>
      <div className="bg-grid absolute inset-0 -z-10 opacity-70" aria-hidden />
      <div className="absolute -right-12 -top-16 -z-10 size-56 rounded-full bg-brand-secondary/30 blur-3xl" aria-hidden />
      <div className="enter min-w-0">
        {eyebrow ? <p className="mb-1.5 text-xs font-semibold text-white/65">{eyebrow}</p> : null}
        <h1 className="text-2xl font-bold leading-tight tracking-tight sm:text-4xl">{title}</h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm text-white/70">{subtitle}</p> : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}
