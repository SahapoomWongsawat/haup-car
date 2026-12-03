export type TextItem = { t: string; d: string };

export function SectionHeading({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-8">
      <h2 className="text-2xl font-bold text-brand-primary sm:text-3xl">{title}</h2>
      {subtitle ? <p className="mt-1 text-ink/70">{subtitle}</p> : null}
    </div>
  );
}
