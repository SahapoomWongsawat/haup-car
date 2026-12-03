import type { ReactNode } from 'react';

export function PageHeading({ title, subtitle, eyebrow, actions, className = '' }: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`mb-7 flex flex-wrap items-end justify-between gap-4 overflow-hidden rounded-card bg-brand-navy px-5 py-5 text-white shadow-soft sm:px-7 sm:py-6 ${className}`}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1.5 text-xs font-semibold text-white/65">{eyebrow}</p> : null}
        <h1 className="text-2xl font-bold leading-tight sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm text-white/70">{subtitle}</p> : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}
