import { Quote, Star } from 'lucide-react';
import type { Review } from '@/services/content.service';
import { SectionHeading } from './section-heading';

type Lang = 'th' | 'en';

const pick = (locale: Lang, th: string | null, en: string | null) => ((locale === 'en' ? en || th : th || en) ?? '');

export function Reviews({ title, subtitle, items, locale, ratingLabel }: { title: string; subtitle: string; items: Review[]; locale: Lang; ratingLabel: (rating: number) => string }) {
  if (!items.length) return null;
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHeading title={title} subtitle={subtitle} />
        <div className="grid gap-5 md:grid-cols-3">
          {items.map((review) => (
            <figure key={review.id} className="reveal relative flex flex-col rounded-card border border-brand-primary/8 bg-canvas p-7 transition-all duration-300 hover:-translate-y-1 hover:bg-white hover:shadow-lift">
              <Quote className="absolute right-5 top-5 size-8 text-brand-secondary/15" aria-hidden />
              <div className="mb-3 flex gap-0.5" role="img" aria-label={ratingLabel(review.rating)}>
                {[1, 2, 3, 4, 5].map((number) => <Star key={number} className={`size-4 ${number <= review.rating ? 'fill-amber-400 text-amber-400' : 'text-ink/20'}`} aria-hidden />)}
              </div>
              <blockquote className="flex-1 text-sm leading-relaxed text-ink/80">{pick(locale, review.comment_th, review.comment_en)}</blockquote>
              <figcaption className="mt-5 flex items-center gap-3 border-t border-brand-primary/8 pt-4 text-sm font-semibold text-brand-primary"><span className="grid size-9 place-items-center rounded-full bg-linear-to-br from-brand-secondary to-brand-primary text-xs font-bold text-white">{review.author_name.charAt(0).toUpperCase()}</span>{review.author_name}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
