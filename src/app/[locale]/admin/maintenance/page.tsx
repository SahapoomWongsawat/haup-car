import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { Banner, inputClass, SelectField } from '@/components/forms/field';
import { PageHeading } from '@/components/layout/page-heading';
import { Button } from '@/components/ui/button';
import { requirePermission } from '@/lib/auth/session';
import { getAccess } from '@/lib/auth/access';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { formatDateTime } from '@/lib/utils/datetime';
import { nowMs } from '@/lib/utils/now';
import { createClient } from '@/lib/supabase/server';
import { createMaintenanceAction, setMaintenanceStatusAction } from '@/actions/admin-maintenance.actions';
import { listAdminCars } from '@/services/admin-car.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (value: string | string[] | undefined) => Array.isArray(value) ? value[0] : value;

export default async function AdminMaintenancePage({ params, searchParams }: Props) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission('maintenance.view', locale, `/${locale}/admin/maintenance`);
  const access = await getAccess();
  const canManage = access.permissions.includes('maintenance.manage');
  const sp = await searchParams;
  const [t, errors, cars, supabase] = await Promise.all([
    getTranslations({ locale, namespace: 'adminMaintenance' }),
    getTranslations({ locale, namespace: 'errors' }),
    listAdminCars(), createClient(),
  ]);
  const { data, error } = await supabase.from('maintenance_periods')
    .select('id,car_id,start_at,end_at,description,status')
    .gte('end_at', new Date(nowMs() - 90 * 24 * 60 * 60_000).toISOString())
    .order('start_at', { ascending: true }).limit(200);
  const appError = one(sp.error);
  const tr = t as unknown as (key: string) => string;
  const lab = 'mb-1 block text-xs font-semibold text-ink/70';
  const carById = new Map(cars.map((car) => [car.id, car]));

  return <main className="space-y-5">
    <PageHeading title={t('title')} subtitle={t('subtitle')} />
    {one(sp.ok) ? <Banner kind="success">{t('saved')}</Banner> : null}
    {appError && (APP_ERROR_CODES as readonly string[]).includes(appError) ? <Banner kind="error">{errors(appError as AppErrorCode)}</Banner> : null}
    {error ? <Banner kind="error">{t('loadError')}</Banner> : null}

    {canManage ? <section className="rounded-card bg-surface p-5 shadow-soft sm:p-6">
      <h2 className="font-semibold text-brand-primary">{t('scheduleTitle')}</h2>
      <p className="mt-1 text-sm text-ink/70">{t('scheduleHelp')}</p>
      <form action={createMaintenanceAction} className="mt-4 grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="locale" value={locale} />
        <div className="sm:col-span-2"><label htmlFor="maintenance-car" className={lab}>{t('car')}</label>
          <SelectField id="maintenance-car" name="carId" required defaultValue=""><option value="" disabled>{t('chooseCar')}</option>{cars.filter((car) => !car.deleted_at).map((car) => <option key={car.id} value={car.id}>{car.name} · {car.license_plate}</option>)}</SelectField>
        </div>
        <div><label htmlFor="maintenance-start" className={lab}>{t('start')}</label><input id="maintenance-start" name="startAt" type="datetime-local" required className={inputClass} /></div>
        <div><label htmlFor="maintenance-end" className={lab}>{t('end')}</label><input id="maintenance-end" name="endAt" type="datetime-local" required className={inputClass} /></div>
        <div className="sm:col-span-2"><label htmlFor="maintenance-description" className={lab}>{t('description')}</label><input id="maintenance-description" name="description" required maxLength={500} className={inputClass} /></div>
        <div className="sm:col-span-2"><Button type="submit">{t('schedule')}</Button></div>
      </form>
    </section> : null}

    <section className="space-y-3 rounded-card bg-surface p-5 shadow-soft sm:p-6">
      <h2 className="font-semibold text-brand-primary">{t('periodsTitle')}</h2>
      {!data?.length ? <p className="rounded-xl bg-slate-50 p-4 text-sm text-ink/70">{t('empty')}</p> : <div className="space-y-3">
        {data.map((period) => <article key={period.id} className="rounded-xl border border-brand-primary/10 p-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div><h3 className="font-bold text-brand-navy">{carById.get(period.car_id)?.name ?? t('unknownCar')} · {carById.get(period.car_id)?.license_plate ?? '—'}</h3>
              <p className="mt-1 text-sm font-semibold text-brand-primary">{formatDateTime(period.start_at)} → {formatDateTime(period.end_at)}</p>
              <p className="mt-1 text-sm text-ink">{period.description}</p>
            </div>
            <span className="rounded-full border border-brand-primary/15 bg-brand-light px-3 py-1 text-xs font-bold text-brand-navy">{tr(`status.${period.status}`)}</span>
          </div>
          {canManage && ['scheduled', 'in_progress'].includes(period.status) ? <div className="mt-3 flex flex-wrap gap-2 border-t border-brand-primary/10 pt-3">
            {period.status === 'scheduled' ? <form action={setMaintenanceStatusAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={period.id} /><input type="hidden" name="status" value="in_progress" /><Button type="submit" variant="outline">{t('markInProgress')}</Button></form> : null}
            <form action={setMaintenanceStatusAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={period.id} /><input type="hidden" name="status" value="completed" /><ConfirmSubmitButton confirmMessage={t('completeConfirm')}>{t('markCompleted')}</ConfirmSubmitButton></form>
            <form action={setMaintenanceStatusAction}><input type="hidden" name="locale" value={locale} /><input type="hidden" name="id" value={period.id} /><input type="hidden" name="status" value="cancelled" /><ConfirmSubmitButton confirmMessage={t('cancelConfirm')} variant="outline">{t('cancel')}</ConfirmSubmitButton></form>
          </div> : null}
        </article>)}
      </div>}
    </section>
  </main>;
}
