import { Clock, ListChecks, ShieldCheck, Wallet } from 'lucide-react';
import { SectionHeading, type TextItem } from './section-heading';

const icons = [Clock, Wallet, ListChecks, ShieldCheck];

export function WhyChoose({ title, items }: { title: string; items: TextItem[] }) {
  return (
    <section className="bg-surface">
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <SectionHeading title={title} />
        <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((item, index) => {
            const Icon = icons[index % icons.length]!;
            return (
              <li key={item.t} className="rounded-card bg-canvas p-5">
                <span className="mb-3 inline-flex size-10 items-center justify-center rounded-xl bg-brand-light text-brand-primary"><Icon className="size-5" aria-hidden /></span>
                <h3 className="font-semibold text-brand-primary">{item.t}</h3>
                <p className="mt-1 text-sm text-ink/70">{item.d}</p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
