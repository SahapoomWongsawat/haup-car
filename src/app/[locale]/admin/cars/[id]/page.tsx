import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import { ArrowLeft, CarFront } from 'lucide-react';
import { Banner } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { CarForm } from '@/components/admin/cars/car-form';
import { CarImagesManager } from '@/components/admin/cars/car-images-manager';
import { Link } from '@/i18n/navigation';
import { requirePermission } from '@/lib/auth/session';
import { getAdminCar, listAdminCategories, listCarImages } from '@/services/admin-car.service';

export const dynamic = 'force-dynamic';

export default async function EditCarPage({ params, searchParams }: {
  params: Promise<{ locale: string; id: string }>;
  searchParams: Promise<{ ok?: string; error?: string }>;
}) {
  const { locale, id } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  await requirePermission('car.manage', locale, `/${locale}/admin/cars/${id}`);
  if (!z.uuid().safeParse(id).success) notFound();
  const [t, errors, car, categories, images] = await Promise.all([
    getTranslations({ locale, namespace: 'carAdmin' }),
    getTranslations({ locale, namespace: 'errors' }),
    getAdminCar(id),
    listAdminCategories(),
    listCarImages(id),
  ]);
  if (!car) notFound();
  const imageLabels = {
    title: t('imagesTitle'), help: t('imagesHelp'), noImages: t('noImages'), primary: t('primaryImage'),
    setPrimary: t('setPrimary'), delete: t('deleteImage'), confirmDelete: t('confirmDeleteImage'), up: t('moveUp'), down: t('moveDown'),
    upload: t('uploadImage'), uploading: t('uploading'), invalid: t('invalidImage'), failed: t('uploadFailed'), uploaded: t('uploaded'),
    remaining: t('remainingPhotos', { count: Math.max(0, 30 - images.length) }), limitReached: t('photoLimitReached'),
  };

  // This route edits vehicle fields and photo metadata; bytes upload directly through the authenticated Storage client.
  return (
    <main className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-light text-brand-primary"><CarFront className="size-5" aria-hidden /></span>
          <div className="min-w-0"><p className="text-xs font-semibold text-brand-secondary">{t('inventoryEyebrow')}</p><h1 className="truncate text-2xl font-bold text-brand-primary">{car.name}</h1><p className="text-sm text-ink/60">{car.license_plate} · {car.year}</p></div>
        </div>
        <div className="flex items-center gap-3">
          <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${car.deleted_at ? 'bg-ink/5 text-ink/60' : car.status === 'active' ? 'bg-success/10 text-success' : 'bg-warning/15 text-ink'}`}>{car.deleted_at ? t('archived') : t(car.status)}</span>
          <Button asChild variant="outline" size="sm"><Link href="/admin/cars"><ArrowLeft className="size-4" aria-hidden />{t('title')}</Link></Button>
        </div>
      </header>
      {query.ok ? <Banner kind="success">{t('saved')}</Banner> : null}
      {query.error ? <Banner kind="error">{errors(query.error as never)}</Banner> : null}
      <CarForm locale={locale} categories={categories} car={car} />
      <CarImagesManager carId={car.id} locale={locale} images={images} labels={imageLabels} />
    </main>
  );
}
