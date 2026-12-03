import { getTranslations } from 'next-intl/server';
import { CarFront, Languages, Save } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { Banner, Field, inputClass, SelectField } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { saveCarAction } from '@/actions/car.actions';
import type { AdminCar, AdminCategory } from '@/services/admin-car.service';

export async function CarForm({ locale, categories, car, error }: {
  locale: string;
  categories: AdminCategory[];
  car?: AdminCar;
  error?: string;
}) {
  const t = await getTranslations({ locale, namespace: 'carAdmin' });
  const errors = await getTranslations({ locale, namespace: 'errors' });
  const text = (value: string | null | undefined) => value ?? '';
  const textareaClass = 'min-h-28 w-full resize-y rounded-xl border border-brand-primary/15 bg-white px-3 py-2 text-sm text-ink transition-colors focus:border-brand-secondary focus:outline-none focus:ring-2 focus:ring-brand-secondary/25';

  return (
    <form action={saveCarAction} className="space-y-6">
      <input type="hidden" name="locale" value={locale} />
      {car ? <input type="hidden" name="carId" value={car.id} /> : null}
      {error ? <Banner kind="error">{errors(error as never)}</Banner> : null}

      {/* Core identity and rental configuration shared by the public listing and booking quote. */}
      <section className="overflow-hidden rounded-card border border-brand-primary/10 bg-surface shadow-soft">
        <div className="flex items-start gap-3 border-b border-brand-primary/10 px-5 py-4 sm:px-6">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-primary"><CarFront className="size-4" aria-hidden /></span>
          <div><h2 className="font-semibold text-brand-primary">{t('vehicleSection')}</h2><p className="text-sm text-ink/60">{t('vehicleHelp')}</p></div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6 xl:grid-cols-3">
          <Field label={t('brand')} htmlFor="brand"><input id="brand" name="brand" required maxLength={100} defaultValue={car?.brand} className={inputClass} /></Field>
          <Field label={t('model')} htmlFor="model"><input id="model" name="model" required maxLength={100} defaultValue={car?.model} className={inputClass} /></Field>
          <Field label={t('name')} htmlFor="name"><input id="name" name="name" required maxLength={150} defaultValue={car?.name} className={inputClass} /></Field>
          <Field label={t('year')} htmlFor="year"><input id="year" name="year" type="number" min={1990} max={2100} required defaultValue={car?.year ?? ''} className={inputClass} /></Field>
          <Field label={t('licensePlate')} htmlFor="licensePlate"><input id="licensePlate" name="licensePlate" required maxLength={30} defaultValue={car?.license_plate} className={inputClass} /></Field>
          <Field label={t('category')} htmlFor="categoryId">
            <SelectField id="categoryId" name="categoryId" required defaultValue={car?.category_id ?? ''}>
              <option value="" disabled>{t('chooseCategory')}</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{locale === 'th' ? category.name_th : category.name_en}</option>)}
            </SelectField>
          </Field>
          <Field label={t('transmission')} htmlFor="transmission">
            <SelectField id="transmission" name="transmission" defaultValue={car?.transmission ?? 'auto'}>
              <option value="auto">{t('automatic')}</option><option value="manual">{t('manual')}</option>
            </SelectField>
          </Field>
          <Field label={t('fuelType')} htmlFor="fuelType">
            <SelectField id="fuelType" name="fuelType" defaultValue={car?.fuel_type ?? 'petrol'}>
              {(['petrol', 'diesel', 'hybrid', 'ev', 'lpg'] as const).map((fuel) => <option key={fuel} value={fuel}>{t(`fuel.${fuel}`)}</option>)}
            </SelectField>
          </Field>
          <Field label={t('seats')} htmlFor="seats"><input id="seats" name="seats" type="number" min={1} max={60} required defaultValue={car?.seats ?? 5} className={inputClass} /></Field>
          <Field label={t('color')} htmlFor="color"><input id="color" name="color" maxLength={80} defaultValue={car?.color ?? ''} className={inputClass} /></Field>
          <Field label={t('dailyPrice')} htmlFor="dailyPrice"><input id="dailyPrice" name="dailyPrice" type="number" min={0} max={10000000} step="0.01" required defaultValue={car?.daily_price ?? ''} className={inputClass} /></Field>
          <Field label={t('bufferMinutes')} htmlFor="bufferMinutes"><input id="bufferMinutes" name="bufferMinutes" type="number" min={0} max={1440} step={1} defaultValue={car?.buffer_minutes ?? ''} className={inputClass} /></Field>
          <Field label={t('status')} htmlFor="status">
            <SelectField id="status" name="status" defaultValue={car?.status ?? 'active'}>
              <option value="active">{t('active')}</option><option value="inactive">{t('inactive')}</option>
            </SelectField>
          </Field>
        </div>
      </section>

      {/* All customer-facing descriptive fields have Thai and English values for locale-aware pages. */}
      <section className="overflow-hidden rounded-card border border-brand-primary/10 bg-surface shadow-soft">
        <div className="flex items-start gap-3 border-b border-brand-primary/10 px-5 py-4 sm:px-6">
          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-light text-brand-primary"><Languages className="size-4" aria-hidden /></span>
          <div><h2 className="font-semibold text-brand-primary">{t('descriptionSection')}</h2><p className="text-sm text-ink/60">{t('descriptionHelp')}</p></div>
        </div>
        <div className="grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
          <Field label={t('descriptionTh')} htmlFor="descriptionTh"><textarea id="descriptionTh" name="descriptionTh" rows={4} maxLength={2000} defaultValue={text(car?.description_th)} className={textareaClass} /></Field>
          <Field label={t('descriptionEn')} htmlFor="descriptionEn"><textarea id="descriptionEn" name="descriptionEn" rows={4} maxLength={2000} defaultValue={text(car?.description_en)} className={textareaClass} /></Field>
          <Field label={t('featuresTh')} htmlFor="featuresTh" hint={t('listHint')}><textarea id="featuresTh" name="featuresTh" rows={4} defaultValue={car?.features_th.join('\n')} className={textareaClass} /></Field>
          <Field label={t('featuresEn')} htmlFor="featuresEn" hint={t('listHint')}><textarea id="featuresEn" name="featuresEn" rows={4} defaultValue={car?.features_en.join('\n')} className={textareaClass} /></Field>
          <Field label={t('conditionsTh')} htmlFor="conditionsTh"><textarea id="conditionsTh" name="conditionsTh" rows={4} maxLength={2000} defaultValue={text(car?.conditions_th)} className={textareaClass} /></Field>
          <Field label={t('conditionsEn')} htmlFor="conditionsEn"><textarea id="conditionsEn" name="conditionsEn" rows={4} maxLength={2000} defaultValue={text(car?.conditions_en)} className={textareaClass} /></Field>
        </div>
      </section>

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
        <Button asChild type="button" variant="outline"><Link href="/admin/cars">{t('cancel')}</Link></Button>
        <Button type="submit"><Save className="size-4" aria-hidden />{car ? t('saveChanges') : t('createCar')}</Button>
      </div>
    </form>
  );
}
