'use client';

import { useLocale, useTranslations } from 'next-intl';
import { Link, usePathname } from '@/i18n/navigation';
import { routing } from '@/i18n/routing';

/** A real link per language (works without JS). Preserves the current path. */
export function LocaleSwitcher() {
  const t = useTranslations('common');
  const current = useLocale();
  const pathname = usePathname();
  return (
    <nav aria-label={t('language')} className="flex items-center rounded-xl border border-brand-primary/15 bg-white p-0.5 text-sm">
      {routing.locales.map((l) => (
        <Link
          key={l}
          href={pathname}
          locale={l}
          hrefLang={l}
          lang={l}
          aria-current={l === current ? 'true' : undefined}
          aria-label={t('switchTo', { language: l === 'th' ? t('thai') : t('english') })}
          className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
            l === current ? 'bg-brand-primary text-white' : 'text-brand-primary hover:bg-brand-light'
          }`}
        >
          {l.toUpperCase()}
        </Link>
      ))}
    </nav>
  );
}
