import { SectionHeading, type TextItem } from './section-heading';

export function RentalSteps({ title, items }: { title: string; items: TextItem[] }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
      <SectionHeading title={title} />
      <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {items.map((item, index) => (
          <li key={item.t} className="rounded-card bg-surface p-5 shadow-soft">
            <span className="mb-3 inline-flex size-9 items-center justify-center rounded-full bg-brand-primary text-sm font-bold text-white">{index + 1}</span>
            <h3 className="font-semibold text-brand-primary">{item.t}</h3>
            <p className="mt-1 text-sm text-ink/70">{item.d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
