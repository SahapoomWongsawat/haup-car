import { Star } from 'lucide-react';
import type { Review } from '@/services/content.service';
import { SectionHeading } from './section-heading';

type Lang = 'th' | 'en';

const pick = (locale: Lang, th: string | null, en: string | null) => ((locale === 'en' ? en || th : th || en) ?? '');

export function Reviews({ title, subtitle, items, locale, ratingLabel }: { title: string; subtitle: string; items: Review[]; locale: Lang; ratingLabel: (rating: number) => string }) {
  if (!items.length) return null;
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeading title={title} subtitle={subtitle} />
        <div className="grid gap-5 md:grid-cols-3">
          {items.map((review) => (
            <figure key={review.id} className="rounded-card bg-canvas p-6">
              <div className="mb-3 flex gap-0.5" role="img" aria-label={ratingLabel(review.rating)}>
                {[1, 2, 3, 4, 5].map((number) => <Star key={number} className={`size-4 ${number <= review.rating ? 'fill-amber-400 text-amber-400' : 'text-ink/20'}`} aria-hidden />)}
              </div>
              <blockquote className="text-sm text-ink/80">{pick(locale, review.comment_th, review.comment_en)}</blockquote>
              <figcaption className="mt-3 text-sm font-semibold text-brand-primary">{review.author_name}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}
