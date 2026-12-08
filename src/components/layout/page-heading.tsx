import type { ReactNode } from 'react';

/** Calm page title block used by every inner page: strong title, quiet subtitle, optional actions. */
export function PageHeading({ title, subtitle, eyebrow, actions, className = '' }: {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header className={`mb-7 flex flex-wrap items-end justify-between gap-4 border-b border-brand-primary/10 pb-6 ${className}`}>
      <div className="min-w-0">
        {eyebrow ? <p className="mb-1.5 text-sm font-semibold text-brand-secondary">{eyebrow}</p> : null}
        <h1 className="text-2xl font-bold leading-tight tracking-tight text-brand-navy sm:text-3xl">{title}</h1>
        {subtitle ? <p className="mt-1.5 max-w-2xl text-sm leading-relaxed text-ink/65 sm:text-base">{subtitle}</p> : null}
      </div>
      {actions ? <div className="shrink-0">{actions}</div> : null}
    </header>
  );
}
