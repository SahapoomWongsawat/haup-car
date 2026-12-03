import { getTranslations, setRequestLocale } from 'next-intl/server';
import { Archive, ArchiveRestore, CarFront, ChevronDown, Pencil, Plus, Search } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { CarImage } from '@/components/cars/car-image';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { requirePermission } from '@/lib/auth/session';
import { getAccess } from '@/lib/auth/access';
import { formatTHB } from '@/lib/utils/datetime';
import { createCategoryAction, setCarArchivedAction, setCategoryActiveAction, updateCategoryAction } from '@/actions/car.actions';
import { listAdminCars, listAdminCategories } from '@/services/admin-car.service';
import { getPrimaryImages } from '@/services/car.service';

export const dynamic = 'force-dynamic';

export default async function AdminCarsPage({ params, searchParams }: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ q?: string; status?: string; category?: string; manageCategories?: string; ok?: string; error?: string }>;
}) {
  const { locale } = await params;
  const query = await searchParams;
  setRequestLocale(locale);
  await requirePermission('car.view', locale, `/${locale}/admin/cars`);
  const [t, errors, rows, categories, access] = await Promise.all([
    getTranslations({ locale, namespace: 'carAdmin' }),
    getTranslations({ locale, namespace: 'errors' }),
    listAdminCars(),
    listAdminCategories(),
    getAccess(),
  ]);
  const canManage = access.permissions.includes('car.manage');
  const term = query.q?.trim().toLocaleLowerCase() ?? '';
  const status = ['active', 'inactive', 'archived'].includes(query.status ?? '') ? query.status : 'all';
  const images = await getPrimaryImages(rows.map((car) => car.id));
  const listedCount = rows.filter((car) => !car.deleted_at && car.status === 'active').length;
  const archivedCount = rows.filter((car) => car.deleted_at).length;
  const filtered = rows.filter((car) => {
    const matchesTerm = !term || `${car.name} ${car.brand} ${car.model} ${car.license_plate}`.toLocaleLowerCase().includes(term);
    const matchesStatus = status === 'all' || (status === 'archived' ? !!car.deleted_at : !car.deleted_at && car.status === status);
    return matchesTerm && matchesStatus && (!query.category || car.category_id === query.category);
  });
  const categoryName = (id: string) => {
    const category = categories.find((item) => item.id === id);
    return category ? (locale === 'th' ? category.name_th : category.name_en) : '-';
  };

  const stats = [
    { label: t('totalVehicles'), value: rows.length },
    { label: t('rentReady'), value: listedCount },
    { label: t('archivedVehicles'), value: archivedCount },
  ];

  return (
    <main className="min-w-0 space-y-4 sm:space-y-6">
      {/* Permission gates are repeated in actions; this render-time check keeps navigation and page access consistent. */}
      <header className="rounded-card bg-brand-navy p-4 text-white shadow-soft sm:p-6">
        <div className="flex flex-col gap-4 sm:gap-5 xl:flex-row xl:items-center xl:justify-between xl:gap-8">
          <div className="min-w-0">
            <p className="mb-2 flex items-center gap-2 text-xs font-medium text-white/60"><CarFront className="size-4" aria-hidden />{t('inventoryEyebrow')}</p>
            <h1 className="text-xl font-bold leading-tight sm:text-2xl">{t('title')}</h1>
            <p className="mt-1 max-w-xl text-sm text-white/70">{t('subtitle')}</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-stretch xl:shrink-0">
            <dl className="grid min-w-0 flex-1 grid-cols-3 divide-x divide-white/10 overflow-hidden rounded-xl bg-white/[0.07] sm:flex-none">
              {stats.map((item) => (
                <div key={item.label} className="min-w-0 px-3 py-2.5 sm:px-5 sm:py-3">
                  <dt className="truncate text-xs text-white/60">{item.label}</dt>
                  <dd className="mt-0.5 text-lg font-semibold tabular-nums sm:mt-1 sm:text-2xl">{item.value}</dd>
                </div>
              ))}
            </dl>
            {canManage ? <Button asChild className="w-full sm:h-auto sm:w-auto sm:self-stretch"><Link href="/admin/cars/new"><Plus className="size-4" aria-hidden />{t('addCar')}</Link></Button> : null}
          </div>
        </div>
      </header>

      {query.ok ? <Banner kind="success">{t('saved')}</Banner> : null}
      {query.error ? <Banner kind="error">{errors(query.error as never)}</Banner> : null}

      {/* GET filters are URL-addressable so staff can share or reload a filtered inventory view. */}
      <form method="get" className="grid gap-3 rounded-card border border-brand-primary/10 bg-surface p-3 shadow-soft sm:grid-cols-2 sm:p-4 lg:grid-cols-[minmax(0,1fr)_11rem_11rem_auto] lg:items-center">
        <input type="hidden" name="locale" value={locale} />
        <label className="relative block min-w-0 sm:col-span-2 lg:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink/45" aria-hidden />
          <input name="q" defaultValue={query.q ?? ''} placeholder={t('searchPlaceholder')} aria-label={t('search')} className={`${inputClass} pl-9`} />
        </label>
        <SelectField name="status" defaultValue={status ?? 'all'} aria-label={t('status')}>
            <option value="all">{t('allStatus')}</option><option value="active">{t('active')}</option><option value="inactive">{t('inactive')}</option><option value="archived">{t('archived')}</option>
        </SelectField>
        <SelectField name="category" defaultValue={query.category ?? ''} aria-label={t('category')}>
            <option value="">{t('allCategories')}</option>
            {categories.filter((category) => category.is_active).map((category) => <option key={category.id} value={category.id}>{locale === 'th' ? category.name_th : category.name_en}</option>)}
        </SelectField>
        <Button type="submit" variant="outline" className="w-full sm:col-span-2 lg:col-span-1 lg:w-auto">{t('search')}</Button>
      </form>

      {/* Inventory actions change availability or archive timestamps, never delete historical car rows. */}
      <section className="overflow-hidden rounded-card border border-brand-primary/10 bg-surface shadow-soft">
        <ul className="divide-y divide-brand-primary/5">
          {filtered.map((car) => (
            <li
              key={car.id}
              className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-3 px-3 py-3.5 transition-colors hover:bg-canvas/60 sm:px-5 lg:grid-cols-[5.5rem_minmax(0,1.4fr)_minmax(0,1fr)_6.5rem_6.5rem_5rem] lg:gap-x-4 xl:grid-cols-[5.5rem_minmax(0,1.5fr)_minmax(0,1fr)_7rem_7rem_5.5rem] xl:gap-x-5 ${car.deleted_at ? 'bg-canvas/40' : ''}`}
            >
              <div className={`relative h-12 w-18 overflow-hidden rounded-lg bg-brand-light sm:h-14 sm:w-24 lg:col-start-1 lg:row-start-1 lg:w-22 ${car.deleted_at ? 'opacity-60' : ''}`}>
                <CarImage src={images[car.id]} alt={car.name} className="size-full" />
              </div>

              <div className="min-w-0 lg:col-start-2 lg:row-start-1">
                <p className="truncate font-semibold text-brand-primary">{car.name}</p>
                <p className="mt-0.5 truncate text-xs text-ink/60">{car.year} · {car.brand} {car.model}</p>
              </div>

              <p className="whitespace-nowrap text-right text-sm font-semibold tabular-nums text-brand-primary lg:col-start-4 lg:row-start-1">
                {formatTHB(car.daily_price, locale === 'en' ? 'en' : 'th')}
              </p>

              <div className="col-span-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-brand-primary/5 pt-3 lg:contents">
                <div className="flex min-w-0 flex-col lg:col-start-3 lg:row-start-1">
                  <span className="truncate text-sm text-ink/80">{categoryName(car.category_id)}</span>
                  <span className="mt-0.5 whitespace-nowrap font-mono text-xs text-ink/55">{car.license_plate}</span>
                </div>

                <span className={`inline-flex shrink-0 items-center gap-1.5 justify-self-start whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium lg:col-start-5 lg:row-start-1 ${car.deleted_at ? 'bg-ink/5 text-ink/60' : car.status === 'active' ? 'bg-success/10 text-success' : 'bg-warning/15 text-ink'}`}>
                  <span className={`size-1.5 rounded-full ${car.deleted_at ? 'bg-ink/40' : car.status === 'active' ? 'bg-success' : 'bg-warning'}`} aria-hidden />
                  {car.deleted_at ? t('archived') : t(car.status)}
                </span>

                {canManage ? (
                  <div className="ml-auto flex items-center justify-end gap-1 lg:col-start-6 lg:row-start-1">
                    <Button asChild variant="ghost" size="sm"><Link href={`/admin/cars/${car.id}`} aria-label={t('editAction')} title={t('editAction')}><Pencil className="size-4" aria-hidden /></Link></Button>
                    <form action={setCarArchivedAction}>
                      <input type="hidden" name="locale" value={locale} /><input type="hidden" name="carId" value={car.id} /><input type="hidden" name="archived" value={car.deleted_at ? 'false' : 'true'} />
                      <ConfirmSubmitButton confirmMessage={car.deleted_at ? undefined : t('confirmArchive')} variant="ghost" size="sm" className={car.deleted_at ? 'text-brand-secondary' : 'text-danger'} aria-label={car.deleted_at ? t('restoreAction') : t('archiveAction')} title={car.deleted_at ? t('restoreAction') : t('archiveAction')}>
                        {car.deleted_at ? <ArchiveRestore className="size-4" aria-hidden /> : <Archive className="size-4" aria-hidden />}
                      </ConfirmSubmitButton>
                    </form>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
          {!filtered.length ? <li className="px-4 py-10 text-center text-sm text-ink/60">{t('noCars')}</li> : null}
        </ul>
      </section>

      {canManage ? (
        <details id="categories" open={query.manageCategories === '1'} className="group rounded-card border border-brand-primary/10 bg-surface shadow-soft">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 p-4 sm:px-6 sm:py-5 [&::-webkit-details-marker]:hidden">
            <span className="min-w-0">
              <span className="block font-semibold text-brand-primary">{t('categoriesTitle')}</span>
              <span className="mt-0.5 block text-sm text-ink/60">{t('categoryHelp')}</span>
            </span>
            <ChevronDown className="size-5 shrink-0 text-brand-secondary transition-transform group-open:rotate-180" aria-hidden />
          </summary>

          <div className="space-y-5 border-t border-brand-primary/10 p-4 sm:p-6">
            <form action={createCategoryAction} className="grid gap-3 rounded-xl bg-canvas/60 p-3 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_8rem_auto] xl:items-center">
              <input type="hidden" name="locale" value={locale} />
              <input name="slug" required maxLength={60} placeholder={t('slug')} aria-label={t('slug')} className={inputClass} />
              <input name="nameTh" required maxLength={100} placeholder={t('nameTh')} aria-label={t('nameTh')} className={inputClass} />
              <input name="nameEn" required maxLength={100} placeholder={t('nameEn')} aria-label={t('nameEn')} className={inputClass} />
              <input name="sortOrder" type="number" min={0} max={10000} defaultValue={0} placeholder={t('sortOrder')} aria-label={t('sortOrder')} className={inputClass} />
              <Button type="submit" className="sm:col-span-2 xl:col-span-1"><Plus className="size-4" aria-hidden />{t('createCategory')}</Button>
            </form>

            <ul className="divide-y divide-brand-primary/10">
              {categories.map((category) => (
                <li key={category.id} className="space-y-2 py-4 first:pt-0 last:pb-0">
                  <form action={updateCategoryAction} className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_8rem_auto] xl:items-center">
                    <input type="hidden" name="locale" value={locale} /><input type="hidden" name="categoryId" value={category.id} />
                    <input name="slug" required maxLength={60} defaultValue={category.slug} aria-label={t('slug')} className={inputClass} />
                    <input name="nameTh" required maxLength={100} defaultValue={category.name_th} aria-label={t('nameTh')} className={inputClass} />
                    <input name="nameEn" required maxLength={100} defaultValue={category.name_en} aria-label={t('nameEn')} className={inputClass} />
                    <input name="sortOrder" type="number" min={0} max={10000} defaultValue={category.sort_order} aria-label={t('sortOrder')} className={inputClass} />
                    <Button type="submit" variant="outline" size="sm" className="sm:col-span-2 xl:col-span-1">{t('saveChanges')}</Button>
                  </form>
                  <form action={setCategoryActiveAction} className="flex items-center justify-end gap-3 text-sm">
                    <input type="hidden" name="locale" value={locale} /><input type="hidden" name="categoryId" value={category.id} /><input type="hidden" name="active" value={category.is_active ? 'false' : 'true'} />
                    <span className={`inline-flex items-center gap-1.5 ${category.is_active ? 'text-success' : 'text-ink/50'}`}>
                      <span className={`size-1.5 rounded-full ${category.is_active ? 'bg-success' : 'bg-ink/30'}`} aria-hidden />
                      {category.is_active ? t('categoryActive') : t('categoryInactive')}
                    </span>
                    <button type="submit" className="font-medium text-brand-secondary hover:underline">{category.is_active ? t('deactivateCategory') : t('activateCategory')}</button>
                  </form>
                </li>
              ))}
            </ul>
          </div>
        </details>
      ) : null}
    </main>
  );
}