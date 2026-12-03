import { Link } from '@/i18n/navigation';

/** Placeholder wordmark. Replace public/images/logo/ assets (or website_settings.logo) without touching code. */
export function Logo({ className = '', light = false }: { className?: string; light?: boolean }) {
  return (
    <Link href="/" className={`group inline-flex items-center gap-2.5 ${className}`} aria-label="HAUP CAR">
      <span className="relative grid size-9 place-items-center sm:size-10 overflow-hidden rounded-xl bg-linear-to-br from-brand-secondary to-brand-navy text-base font-bold text-white shadow-md shadow-brand-primary/30 transition-transform duration-300 group-hover:-rotate-6 group-hover:scale-105">
        <span className="absolute inset-x-0 top-0 h-1/2 bg-white/15" aria-hidden />
        H
      </span>
      <span className={`text-base font-bold tracking-[0.1em] sm:text-lg sm:tracking-[0.14em] ${light ? 'text-white' : 'text-brand-primary'}`}>
        HAUP <span className={light ? 'text-gold' : 'text-brand-secondary'}>CAR</span>
      </span>
    </Link>
  );
}
