export type TextItem = { t: string; d: string };

export function SectionHeading({ title, subtitle, center = false, light = false }: { title: string; subtitle?: string; center?: boolean; light?: boolean }) {
  return (
    <div className={`reveal mb-10 ${center ? 'mx-auto max-w-2xl text-center' : ''}`}>
      <span className={`mb-4 block h-1 w-12 rounded-full bg-linear-to-r from-brand-secondary to-gold ${center ? 'mx-auto' : ''}`} aria-hidden />
      <h2 className={`text-2xl font-bold tracking-tight sm:text-4xl ${light ? 'text-white' : 'text-brand-primary'}`}>{title}</h2>
      {subtitle ? <p className={`mt-2 text-base sm:text-lg ${light ? 'text-white/70' : 'text-ink/65'}`}>{subtitle}</p> : null}
    </div>
  );
}
