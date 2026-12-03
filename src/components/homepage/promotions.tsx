import type { Promotion } from '@/services/content.service';
import { SectionHeading } from './section-heading';

type Lang = 'th' | 'en';

const pick = (locale: Lang, th: string | null, en: string | null) => ((locale === 'en' ? en || th : th || en) ?? '');

export function Promotions({ title, subtitle, items, locale }: { title: string; subtitle: string; items: Promotion[]; locale: Lang }) {
  if (!items.length) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
      <SectionHeading title={title} subtitle={subtitle} />
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((promotion) => (
          <article key={promotion.id} className="reveal group relative overflow-hidden rounded-card bg-linear-to-br from-brand-navy via-brand-primary to-brand-secondary p-7 text-white shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:shadow-lift">
            <span className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-white/10 transition-transform duration-500 group-hover:scale-150" aria-hidden />
            <span className="pointer-events-none absolute -bottom-12 -left-8 size-32 rounded-full bg-gold/20 blur-2xl" aria-hidden />
            <h3 className="relative text-xl font-semibold">{pick(locale, promotion.title_th, promotion.title_en)}</h3>
            {pick(locale, promotion.description_th, promotion.description_en) ? <p className="relative mt-2 text-sm leading-relaxed text-white/85">{pick(locale, promotion.description_th, promotion.description_en)}</p> : null}
          </article>
        ))}
      </div>
    </section>
  );
}
