import { getTranslations, setRequestLocale } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { z } from 'zod';
import Image from 'next/image';
import { ArrowLeft } from 'lucide-react';
import { updateCustomerAction } from '@/actions/admin-customer.actions';
import { ConfirmSubmitButton } from '@/components/admin/confirm-submit-button';
import { BookingStatusBadge, PaymentStatusBadge } from '@/components/admin/status-badges';
import { Banner, inputClass } from '@/components/forms/field';
import { LoadError } from '@/components/layout/notice';
import { Link } from '@/i18n/navigation';
import { createClient } from '@/lib/supabase/server';
import { parseAdminBookingParams } from '@/lib/admin-bookings';
import { getAccess } from '@/lib/auth/access';
import { requirePermission } from '@/lib/auth/session';
import { asLocale } from '@/lib/car-format';
import { APP_ERROR_CODES, type AppErrorCode } from '@/lib/errors';
import { formatDate, formatDateTime, formatTHB } from '@/lib/utils/datetime';
import { settle } from '@/lib/utils/safe';
import { listAdminBookings } from '@/services/admin-booking.service';
import { getCustomer } from '@/services/admin-customer.service';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ locale: string; id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function AdminCustomerPage({ params, searchParams }: Props) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  if (!z.uuid().safeParse(id).success) notFound();
  await requirePermission('customer.view', locale, `/${locale}/admin/customers/${id}`);
  const access = await getAccess(); const sp = await searchParams;
  const res = await settle(getCustomer(id), null);
  if (res.failed) return <LoadError locale={locale} />;
  if (!res.value) notFound();
  const c = res.value;
  const canSeeBookings = access.permissions.includes('booking.view');
  const canSeeDocuments = access.permissions.includes('document.review');
  const bookings = canSeeBookings ? await settle(listAdminBookings(parseAdminBookingParams({ sort: 'created_at' }), { userId: id, pageSize: 10 }), null) : null;
  let customerType: string | null = null;
  let customerDocs: { id: string; type: string; side: string; status: string; expiry_date: string | null; issuing_country: string | null; doc_number_masked: string | null; created_at: string; review_note: string | null; storage_path: string; mime_type: string; url: string | null }[] = [];
  let documentReadFailed = false;
  if (canSeeDocuments) {
    const supabase = await createClient();
    const [{ data: profile }, { data: docs, error: docsError }] = await Promise.all([
      supabase.from('profiles').select('customer_type').eq('id', id).maybeSingle(),
      supabase.from('customer_documents').select('id,type,side,status,expiry_date,issuing_country,doc_number_masked,created_at,review_note,storage_path,mime_type').eq('user_id', id).order('created_at', { ascending: false }),
    ]);
    customerType = profile?.customer_type ?? null;
    documentReadFailed = !!docsError;
    if (!docsError && docs) {
      customerDocs = await Promise.all(docs.map(async (doc) => {
        const { error: logError } = await supabase.rpc('log_document_access', { p_document: doc.id });
        if (logError) return { ...doc, url: null };
        const { data } = await supabase.storage.from('customer-documents').createSignedUrl(doc.storage_path, 90);
        return { ...doc, url: data?.signedUrl ?? null };
      }));
    }
  }
  const [t, tb, te, td, ta] = await Promise.all([
    getTranslations({ locale, namespace: 'adminCustomers' }), getTranslations({ locale, namespace: 'adminBookings' }),
    getTranslations({ locale, namespace: 'errors' }), getTranslations({ locale, namespace: 'profile.documents' }),
    getTranslations({ locale, namespace: 'admin' }),
  ]);
  const l = asLocale(locale); const err = one(sp.error);
  const card = 'rounded-card border border-brand-primary/10 bg-surface p-5 shadow-soft sm:p-6';
  const lab = 'mb-1 block text-xs font-semibold text-ink/70';
  return (
    <div className="min-w-0 space-y-5">
      <Link href="/admin/customers" className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand-secondary hover:underline"><ArrowLeft className="size-4" aria-hidden />{t('back')}</Link>
      {one(sp.ok) ? <Banner kind="success">{t('ok')}</Banner> : null}
      {err && (APP_ERROR_CODES as readonly string[]).includes(err) ? <Banner kind="error">{te(err as AppErrorCode)}</Banner> : null}
      <header className="rounded-card bg-brand-navy p-6 text-white shadow-soft">
        <h1 className="text-2xl font-bold" data-testid="customer-name">{`${c.first_name} ${c.last_name}`.trim() || '—'}</h1>
        <p className="mt-1 break-all text-sm text-white/75">{c.email} · {c.phone ?? '—'}</p>
        <p className="mt-2 flex flex-wrap gap-3 text-xs text-white/70"><span>{c.email_verified ? t('verified') : t('unverified')}</span><span>{c.is_active ? t('active') : t('suspended')}</span><span>{t('col.joined')}: {formatDate(c.created_at)}</span></p>
      </header>
      <section className={`${card} grid gap-4 sm:grid-cols-3`} aria-label={t('stats')}>
        <div><p className="text-xs text-ink/60">{t('col.bookings')}</p><p className="text-2xl font-bold text-brand-primary">{c.bookings_count}</p></div>
        <div><p className="text-xs text-ink/60">{t('col.open')}</p><p className="text-2xl font-bold text-brand-primary">{c.open_bookings}</p></div>
        <div><p className="text-xs text-ink/60">{t('col.paid')}</p><p className="text-2xl font-bold text-brand-primary">{c.total_paid === null ? '—' : formatTHB(c.total_paid, l)}</p></div>
      </section>
      {canSeeDocuments ? <section className={`${card} space-y-5`} aria-labelledby="docs-h">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 id="docs-h" className="font-semibold text-brand-primary">{ta('customerDocuments')}</h2>
            <p className="mt-1 text-sm font-medium text-ink">{ta('customerType')}: {customerType === 'foreign' ? td('foreign') : customerType === 'thai' ? td('thai') : '—'}</p></div>
          <span className="rounded-full bg-brand-light px-3 py-1 text-sm font-bold text-brand-navy">{customerDocs.length}</span>
        </div>
        {documentReadFailed ? <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-950">{ta('customerDocumentsError')}</p> : customerDocs.length === 0 ? <p className="rounded-xl bg-slate-50 p-5 text-sm font-medium text-ink">{ta('noDocuments')}</p> :
          <div className="grid gap-4 lg:grid-cols-2">{customerDocs.map((doc) => <article key={doc.id} className="overflow-hidden rounded-xl border border-brand-primary/10 bg-white">
            <header className="flex items-start justify-between gap-3 border-b border-brand-primary/10 bg-slate-50 p-4">
              <div><h3 className="font-bold text-brand-navy">{td(doc.type)} · {td(doc.side)}</h3>
                <p className="mt-1 text-sm font-semibold text-brand-navy">{td(doc.status)}</p></div>
              <span className="text-right text-xs font-semibold text-ink">{ta('submittedAt')}<br />{formatDateTime(doc.created_at)}</span>
            </header>
            <div className="space-y-3 p-4">
              <p className="text-sm font-medium text-ink">{td('expiry')}: <span className="font-bold text-brand-navy">{doc.expiry_date ?? '—'}</span></p>
              {doc.issuing_country && <p className="text-sm font-medium text-ink">{ta('issuingCountry')}: <span className="font-bold text-brand-navy">{doc.issuing_country}</span></p>}
              {doc.doc_number_masked && <p className="text-sm font-medium text-ink">{ta('maskedDocumentNumber')}: <span className="font-bold text-brand-navy">{doc.doc_number_masked}</span></p>}
              {doc.review_note && <p className="rounded-lg bg-rose-50 p-3 text-sm font-semibold text-rose-950">{ta('reviewReason')}: {doc.review_note}</p>}
              {doc.url && doc.mime_type.startsWith('image/') ? <a href={doc.url} target="_blank" rel="noreferrer" className="block overflow-hidden rounded-lg bg-slate-100">
                <Image src={doc.url} alt={`${td(doc.type)} ${td(doc.side)}`} width={1000} height={700} unoptimized className="h-64 w-full object-contain" />
              </a> : doc.url ? <a href={doc.url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center rounded-lg bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-primary">{ta('openPrivateDocument')}</a> : <p className="text-sm font-semibold text-rose-950">{ta('documentUnavailable')}</p>}
            </div>
          </article>)}</div>}
      </section> : null}
      {access.permissions.includes('customer.edit') ? (
        <section className={card} aria-labelledby="e-h">
          <h2 id="e-h" className="mb-1 font-semibold text-brand-primary">{t('editTitle')}</h2><p className="mb-4 text-xs text-ink/60">{t('editHelp')}</p>
          <form action={updateCustomerAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="customerId" value={c.id} />
            <div><label htmlFor="cu-first" className={lab}>{t('firstName')}</label><input id="cu-first" name="firstName" required maxLength={80} defaultValue={c.first_name} className={inputClass} /></div>
            <div><label htmlFor="cu-last" className={lab}>{t('lastName')}</label><input id="cu-last" name="lastName" required maxLength={80} defaultValue={c.last_name} className={inputClass} /></div>
            <div className="sm:col-span-2"><label htmlFor="cu-phone" className={lab}>{t('phone')}</label><input id="cu-phone" name="phone" type="tel" defaultValue={c.phone ?? ''} className={inputClass} /></div>
            <div className="sm:col-span-2"><label htmlFor="cu-reason" className={lab}>{t('reason')}</label><input id="cu-reason" name="reason" required maxLength={500} className={inputClass} /></div>
            <div className="sm:col-span-2"><ConfirmSubmitButton confirmMessage={t('saveConfirm')}>{t('save')}</ConfirmSubmitButton></div>
          </form>
        </section>) : null}
      {bookings ? (
        <section className={card} aria-labelledby="b-h">
          <div className="mb-3 flex items-center justify-between"><h2 id="b-h" className="font-semibold text-brand-primary">{t('bookingsTitle')}</h2>
            <Link href={`/admin/bookings?q=${encodeURIComponent(c.email)}`} className="text-sm font-semibold text-brand-secondary hover:underline">{t('viewAll')}</Link></div>
          {bookings.failed ? <LoadError locale={locale} /> : bookings.value!.rows.length === 0 ? <p className="text-sm text-ink/60">{t('noBookings')}</p> : (
            <ul className="divide-y divide-brand-primary/10" data-testid="customer-bookings">
              {bookings.value!.rows.map((b) => (
                <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                  <div><Link href={`/admin/bookings/${b.id}`} className="font-semibold text-brand-secondary hover:underline">{b.booking_number}</Link><p className="text-xs text-ink/60">{b.car_name} · {formatDateTime(b.pickup_at)} → {formatDateTime(b.return_at)} · {formatTHB(b.total_price, l)}</p></div>
                  <div className="flex gap-2"><BookingStatusBadge status={b.status} locale={locale} /><PaymentStatusBadge status={b.payment_status} locale={locale} /></div>
                </li>))}
            </ul>)}
          <p className="sr-only">{tb('title')}</p>
        </section>) : null}
    </div>
  );
}
