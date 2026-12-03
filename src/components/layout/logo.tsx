import { Link } from '@/i18n/navigation';

/** Placeholder wordmark. Replace public/images/logo/ assets (or website_settings.logo) without touching code. */
export function Logo({ className = '' }: { className?: string }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2 ${className}`} aria-label="HAUP CAR">
      <span className="grid size-9 place-items-center rounded-xl bg-brand-primary text-sm font-bold text-white">H</span>
      <span className="text-lg font-bold tracking-wide text-brand-primary">
        HAUP <span className="text-brand-secondary">CAR</span>
      </span>
    </Link>
  );
}
