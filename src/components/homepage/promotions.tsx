import type { Promotion } from '@/services/content.service';
import { SectionHeading } from './section-heading';

type Lang = 'th' | 'en';

const pick = (locale: Lang, th: string | null, en: string | null) => ((locale === 'en' ? en || th : th || en) ?? '');

export function Promotions({ title, subtitle, items, locale }: { title: string; subtitle: string; items: Promotion[]; locale: Lang }) {
  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <SectionHeading title={title} subtitle={subtitle} />
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((promotion) => (
          <article key={promotion.id} className="rounded-card bg-linear-to-br from-brand-primary to-brand-secondary p-6 text-white shadow-soft">
            <h3 className="text-lg font-semibold">{pick(locale, promotion.title_th, promotion.title_en)}</h3>
            {pick(locale, promotion.description_th, promotion.description_en) ? <p className="mt-2 text-sm text-white/85">{pick(locale, promotion.description_th, promotion.description_en)}</p> : null}
          </article>
        ))}
      </div>
    </section>
  );
}
