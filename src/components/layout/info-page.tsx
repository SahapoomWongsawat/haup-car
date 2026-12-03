import { getTranslations } from 'next-intl/server';
import { PageHeading } from '@/components/layout/page-heading';

type Section = { h: string; p: string };

/** Static content pages (about / terms / privacy) driven by messages/*.json. */
export async function InfoPage({ locale, ns }: { locale: string; ns: 'about' | 'terms' | 'privacy' }) {
  const t = await getTranslations({ locale, namespace: `pages.${ns}` });
  const sections = t.raw('sections') as Section[];
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading title={t('title')} subtitle={t('intro')} />
      <div className="space-y-4">
        {sections.map((s) => <section key={s.h} className="rounded-card bg-surface p-6 shadow-soft"><h2 className="font-semibold text-brand-primary">{s.h}</h2><p className="mt-2 text-sm leading-relaxed text-ink/80">{s.p}</p></section>)}
      </div>
    </main>
  );
}
