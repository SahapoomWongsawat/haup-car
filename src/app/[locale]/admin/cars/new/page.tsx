import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ArrowLeft, CarFront } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { CarForm } from '@/components/admin/cars/car-form';
import { requirePermission } from '@/lib/auth/session';
import { listAdminCategories } from '@/services/admin-car.service';

export const dynamic = 'force-dynamic';

export default async function NewCarPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  await requirePermission('car.manage', locale, `/${locale}/admin/cars/new`);
  const [t, categories] = await Promise.all([
    getTranslations({ locale, namespace: 'carAdmin' }),
    listAdminCategories(true),
  ]);

  // Keep the create flow separate so invalid form submissions can return to a stable, localized route.
  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-11 place-items-center rounded-xl bg-brand-light text-brand-primary"><CarFront className="size-5" aria-hidden /></span>
          <div><p className="text-xs font-semibold text-brand-secondary">{t('inventoryEyebrow')}</p><h1 className="text-2xl font-bold text-brand-primary">{t('addCar')}</h1></div>
        </div>
        <Button asChild variant="outline" size="sm"><Link href="/admin/cars"><ArrowLeft className="size-4" aria-hidden />{t('title')}</Link></Button>
      </header>
      {categories.length ? <CarForm locale={locale} categories={categories} error={query.error} /> : (
        <section className="space-y-3 rounded-card bg-surface p-6 shadow-soft">
          <p className="text-sm text-ink/70">{t('noCategories')}</p>
          <Link href="/admin/cars?manageCategories=1#categories" className="font-medium text-brand-secondary hover:underline">{t('categoriesTitle')}</Link>
        </section>
      )}
    </main>
  );
}
