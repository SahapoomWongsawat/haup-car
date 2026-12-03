import { SectionHeading, type TextItem } from './section-heading';

export function RentalSteps({ title, items }: { title: string; items: TextItem[] }) {
  return (
    <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
      <SectionHeading title={title} center />
      <ol className="relative grid gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-6">
        <span className="absolute left-[12%] right-[12%] top-7 hidden h-px bg-linear-to-r from-transparent via-brand-secondary/40 to-transparent lg:block" aria-hidden />
        {items.map((item, index) => (
          <li key={item.t} className="reveal group relative text-center">
            <span className="relative mx-auto mb-5 grid size-14 place-items-center rounded-full bg-white text-lg font-bold text-brand-primary shadow-lift ring-4 ring-brand-light transition-all duration-300 group-hover:bg-brand-primary group-hover:text-white group-hover:ring-brand-secondary/30">
              {index + 1}
            </span>
            <h3 className="font-semibold text-brand-primary">{item.t}</h3>
            <p className="mx-auto mt-1.5 max-w-60 text-sm leading-relaxed text-ink/65">{item.d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
