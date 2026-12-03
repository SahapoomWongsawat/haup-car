import { Clock, ListChecks, ShieldCheck, Star, Wallet } from 'lucide-react';
import type { Promotion, Review } from '@/services/content.service';

type Lang = 'th' | 'en';
export type TextItem = { t: string; d: string };

const icons = [Clock, Wallet, ListChecks, ShieldCheck];
/** Prefer the visitor's language, fall back to the other one if empty. */
const pick = (l: Lang, th: string | null, en: string | null) => ((l === 'en' ? en || th : th || en) ?? '');

export function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h2 className="text-2xl font-bold text-brand-primary sm:text-3xl">{title}</h2>
      {subtitle ? <p className="mt-1 text-ink/70">{subtitle}</p> : null}
    </div>
  );
}

export function WhyChoose({ title, items }: { title: string; items: TextItem[] }) {
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeading title={title} />
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((it, i) => {
            const Icon = icons[i % icons.length]!;
            return (
              <li key={it.t} className="rounded-card bg-canvas p-5">
                <span className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-brand-light text-brand-primary"><Icon className="size-5" aria-hidden /></span>
                <h3 className="font-semibold text-brand-primary">{it.t}</h3>
                <p className="mt-1 text-sm text-ink/70">{it.d}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}

export function RentalSteps({ title, items }: { title: string; items: TextItem[] }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <SectionHeading title={title} />
      <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((it, i) => (
          <li key={it.t} className="rounded-card bg-surface p-5 shadow-soft">
            <span className="mb-3 inline-flex size-9 items-center justify-center rounded-full bg-brand-primary text-sm font-bold text-white">{i + 1}</span>
            <h3 className="font-semibold text-brand-primary">{it.t}</h3>
            <p className="mt-1 text-sm text-ink/70">{it.d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function Promotions({ title, subtitle, items, locale }: { title: string; subtitle: string; items: Promotion[]; locale: Lang }) {
  if (!items.length) return null; // optional content: no empty shell
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <SectionHeading title={title} subtitle={subtitle} />
      <div className="grid gap-5 md:grid-cols-3">
        {items.map((p) => (
          <article key={p.id} className="rounded-card bg-gradient-to-br from-brand-primary to-brand-secondary p-6 text-white shadow-soft">
            <h3 className="text-lg font-semibold">{pick(locale, p.title_th, p.title_en)}</h3>
            {pick(locale, p.description_th, p.description_en) ? <p className="mt-2 text-sm text-white/85">{pick(locale, p.description_th, p.description_en)}</p> : null}
          </article>
        ))}
      </div>
    </section>
  );
}

export function Reviews({ title, subtitle, items, locale, ratingLabel }: { title: string; subtitle: string; items: Review[]; locale: Lang; ratingLabel: (rating: number) => string }) {
  if (!items.length) return null;
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeading title={title} subtitle={subtitle} />
        <div className="grid gap-5 md:grid-cols-3">
          {items.map((r) => (
            <figure key={r.id} className="rounded-card bg-canvas p-6">
              <div className="mb-3 flex gap-0.5" role="img" aria-label={ratingLabel(r.rating)}>
                {[1, 2, 3, 4, 5].map((n) => <Star key={n} className={`size-4 ${n <= r.rating ? 'fill-amber-400 text-amber-400' : 'text-ink/20'}`} aria-hidden />)}
              </div>
              <blockquote className="text-sm text-ink/80">{pick(locale, r.comment_th, r.comment_en)}</blockquote>
              <figcaption className="mt-3 text-sm font-semibold text-brand-primary">{r.author_name}</figcaption>
            </figure>
          ))}
        </div>
      </div>
    </section>
  );
}