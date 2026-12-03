import type { Metadata } from 'next';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { PageHeading } from '@/components/layout/page-heading';

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  return { title: (await getTranslations({ locale, namespace: 'pages.faq' }))('title') };
}
export default async function FaqPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const t = await getTranslations('pages.faq');
  const items = t.raw('items') as { q: string; a: string }[];
  return (
    <main className="mx-auto max-w-3xl px-4 py-12">
      <PageHeading title={t('title')} subtitle={t('intro')} />
      <div className="space-y-3">
        {items.map((it) => (
          <details key={it.q} className="group rounded-card bg-surface p-5 shadow-soft">
            <summary className="cursor-pointer list-none font-semibold text-brand-primary marker:hidden">{it.q}</summary>
            <p className="mt-3 text-sm leading-relaxed text-ink/80">{it.a}</p>
          </details>
        ))}
      </div>
    </main>
  );
}
