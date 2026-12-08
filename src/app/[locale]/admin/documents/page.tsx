import { getTranslations, setRequestLocale } from 'next-intl/server';
import { FileText, Mail, UserRound, Clock3 } from 'lucide-react';
import { requirePermission } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { PageHeading } from '@/components/layout/page-heading';
import { reviewIdentityDocument } from '@/actions/document.actions';
import { Button } from '@/components/ui/button';
import { formatDateTime } from '@/lib/utils/datetime';

export const dynamic = 'force-dynamic';

const statusStyle: Record<string, string> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-950',
  approved: 'border-emerald-300 bg-emerald-50 text-emerald-950',
  rejected: 'border-rose-300 bg-rose-50 text-rose-950',
  expired: 'border-slate-300 bg-slate-100 text-slate-900',
};
type ReviewDocument = {
  id: string;
  user_id: string;
  customer_name: string | null;
  customer_email: string | null;
  type: string;
  side: string;
  status: string;
  expiry_date: string | null;
  issuing_country: string | null;
  doc_number_masked: string | null;
  created_at: string;
  review_note: string | null;
  storage_path: string;
  reviewed_at: string | null;
  reviewer_name: string | null;
  consented_at: string | null;
  consent_version: string | null;
};

export default async function AdminDocumentsPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);
  await requirePermission('document.review', locale, `/${locale}/admin/documents`);
  const supabase = await createClient();
  const [result, t, profileT, adminT] = await Promise.all([
    supabase.rpc('admin_list_customer_documents'),
    getTranslations({ locale, namespace: 'profile.documents' }),
    getTranslations({ locale, namespace: 'profile' }),
    getTranslations({ locale, namespace: 'admin' }),
  ]);
  if (result.error) throw new Error(`DOCUMENT_QUEUE_FAILED:${result.error.code ?? 'UNKNOWN'}`);
  const docs = (result.data ?? []) as ReviewDocument[];
  const pendingCount = docs.filter((doc) => doc.status === 'pending').length;
  const rows = await Promise.all(docs.map(async (doc) => {
    const { error: logError } = await supabase.rpc('log_document_access', { p_document: doc.id });
    if (logError) return { doc, url: null };
    const { data } = await supabase.storage.from('customer-documents').createSignedUrl(doc.storage_path, 90);
    return { doc, url: data?.signedUrl ?? null };
  }));

  return <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
    <PageHeading title={adminT('documents')} />
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand-primary/10 bg-brand-light px-5 py-4">
      <p className="font-semibold text-brand-navy">{adminT('documentsPrivacy')}</p>
      <p className="rounded-full border border-amber-300 bg-white px-4 py-2 text-sm font-bold text-amber-950">{adminT('documentsWaiting')}: {pendingCount}</p>
    </div>

    {rows.length === 0 ? <div className="rounded-2xl border border-brand-primary/10 bg-white p-10 text-center text-brand-navy shadow-soft">{adminT('noDocuments')}</div> :
      <div className="space-y-4">{rows.map(({ doc, url }) => <article key={doc.id} className="overflow-hidden rounded-2xl border border-brand-primary/10 bg-white shadow-soft">
        <header className="flex flex-wrap items-start justify-between gap-4 border-b border-brand-primary/10 bg-slate-50 px-5 py-4 sm:px-6">
          <div className="flex min-w-0 items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-light text-brand-primary"><UserRound className="size-5" aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wide text-ink/60">{adminT('submittedBy')}</p>
              <h2 className="mt-0.5 truncate text-lg font-bold text-brand-navy">{doc.customer_name || adminT('unknownCustomer')}</h2>
              <p className="mt-1 flex items-center gap-1.5 break-all text-sm font-medium text-ink"><Mail className="size-4 shrink-0" aria-hidden />{doc.customer_email || '—'}</p>
              <p className="mt-1 text-xs text-ink/70">{adminT('customerId')}: {doc.user_id}</p>
            </div>
          </div>
          <span className={`inline-flex items-center rounded-full border px-3 py-1.5 text-sm font-bold ${statusStyle[doc.status] ?? statusStyle.expired}`}>{t(doc.status)}</span>
        </header>

        <div className="grid gap-5 px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border border-brand-primary/10 p-4">
              <p className="text-xs font-bold text-ink/60">{adminT('documentType')}</p>
              <p className="mt-1 flex items-center gap-2 font-semibold text-brand-navy"><FileText className="size-4" aria-hidden />{t(doc.type)} · {t(doc.side)}</p>
              {doc.issuing_country && <p className="mt-1 text-sm font-medium text-ink">{adminT('issuingCountry')}: {doc.issuing_country}</p>}
              {doc.doc_number_masked && <p className="mt-1 text-sm font-medium text-ink">{adminT('maskedDocumentNumber')}: {doc.doc_number_masked}</p>}
            </div>
            <div className="rounded-xl border border-brand-primary/10 p-4">
              <p className="text-xs font-bold text-ink/60">{adminT('submittedAt')}</p>
              <p className="mt-1 flex items-center gap-2 font-bold text-brand-navy"><Clock3 className="size-4" aria-hidden />{formatDateTime(doc.created_at)}</p>
              <p className="mt-1 text-xs font-medium text-ink/70">{adminT('bangkokTime')}</p>
            </div>
            <div className="rounded-xl border border-brand-primary/10 p-4">
              <p className="text-xs font-bold text-ink/60">{profileT('documents.expiry')}</p>
              <p className="mt-1 font-semibold text-brand-navy">{doc.expiry_date ?? '—'}</p>
            </div>
            {doc.consented_at && <div className="rounded-xl border border-brand-primary/10 p-4">
              <p className="text-xs font-bold text-ink/60">{adminT('consentedAt')}</p>
              <p className="mt-1 font-semibold text-brand-navy">{formatDateTime(doc.consented_at)}</p>
              <p className="mt-1 text-xs font-medium text-ink/70">{adminT('consentVersion')}: {doc.consent_version}</p>
            </div>}
            {doc.reviewed_at && <div className="rounded-xl border border-brand-primary/10 p-4">
              <p className="text-xs font-bold text-ink/60">{adminT('reviewedAt')}</p>
              <p className="mt-1 font-semibold text-brand-navy">{formatDateTime(doc.reviewed_at)}</p>
              {doc.reviewer_name && <p className="mt-1 text-sm font-medium text-ink">{doc.reviewer_name}</p>}
            </div>}
            {doc.review_note && <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 sm:col-span-2">
              <p className="text-xs font-bold text-rose-950">{adminT('reviewReason')}</p><p className="mt-1 text-sm font-semibold text-rose-950">{doc.review_note}</p>
            </div>}
          </div>

          <aside className="flex flex-col justify-between gap-4 rounded-xl bg-slate-50 p-4">
            <div>
              <p className="text-xs font-bold text-ink/60">{adminT('documentFile')}</p>
              {url ? <a className="mt-2 inline-flex min-h-11 items-center justify-center rounded-xl bg-brand-navy px-4 text-sm font-bold text-white hover:bg-brand-primary" href={url} target="_blank" rel="noreferrer">{adminT('openPrivateDocument')}</a> : <p className="mt-2 text-sm font-semibold text-rose-950">{adminT('documentUnavailable')}</p>}
              <p className="mt-2 text-xs font-medium text-ink/70">{adminT('privateLinkExpiry')}</p>
            </div>
            {doc.status === 'pending' && <div className="space-y-3 border-t border-brand-primary/10 pt-4">
              <form action={reviewIdentityDocument}><input type="hidden" name="id" value={doc.id} /><input type="hidden" name="decision" value="approve" /><Button type="submit" className="w-full">{adminT('verifyDocument')}</Button></form>
              <form action={reviewIdentityDocument} className="space-y-2"><input type="hidden" name="id" value={doc.id} /><input type="hidden" name="decision" value="reject" /><label className="block text-xs font-bold text-brand-navy" htmlFor={`reason-${doc.id}`}>{adminT('documentRejectReason')}</label><input id={`reason-${doc.id}`} name="reason" required maxLength={500} className="h-11 w-full rounded-lg border border-brand-primary/20 bg-white px-3 text-sm text-ink placeholder:text-ink/50" /><Button type="submit" variant="outline" className="w-full">{adminT('rejectDocument')}</Button></form>
            </div>}
          </aside>
        </div>
      </article>)}</div>}
  </main>;
}
