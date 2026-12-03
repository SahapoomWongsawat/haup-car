import { Clock, ListChecks, ShieldCheck, Wallet } from 'lucide-react';
import { SectionHeading, type TextItem } from './section-heading';

const icons = [Clock, Wallet, ListChecks, ShieldCheck];

export function WhyChoose({ title, items }: { title: string; items: TextItem[] }) {
  return (
    <section className="relative overflow-hidden bg-surface">
      <div className="pointer-events-none absolute -right-32 top-0 size-96 rounded-full bg-brand-light blur-3xl" aria-hidden />
      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <SectionHeading title={title} />
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item, index) => {
            const Icon = icons[index % icons.length]!;
            return (
              <li key={item.t} className="reveal group relative overflow-hidden rounded-card border border-brand-primary/8 bg-canvas p-6 transition-all duration-300 hover:-translate-y-1.5 hover:border-brand-secondary/30 hover:bg-white hover:shadow-lift">
                <span className="absolute -right-4 -top-6 select-none text-8xl font-black text-brand-primary/4 transition-colors group-hover:text-brand-secondary/10" aria-hidden>{index + 1}</span>
                <span className="relative mb-5 inline-flex size-12 items-center justify-center rounded-2xl bg-linear-to-br from-brand-secondary to-brand-primary text-white shadow-md shadow-brand-primary/25 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6"><Icon className="size-6" aria-hidden /></span>
                <h3 className="relative text-lg font-semibold text-brand-primary">{item.t}</h3>
                <p className="relative mt-2 text-sm leading-relaxed text-ink/65">{item.d}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
