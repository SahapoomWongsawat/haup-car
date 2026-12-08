'use client';

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale } from 'next-intl';
import { useTranslations } from 'next-intl';
import { setCustomerType, uploadIdentityDocument } from '@/actions/document.actions';
import { Button } from '@/components/ui/button';

type Doc = { type: string; side: string; status: string; expiry_date: string | null; issuing_country?: string | null; doc_number_masked?: string | null };
export function DocumentUpload({ customerType, documents, userId }: { customerType: 'thai' | 'foreign'; documents: Doc[]; userId: string }) {
  const t = useTranslations('profile.documents');
  const te = useTranslations('errors');
  const locale = useLocale();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ text: string; kind: 'success' | 'error' } | null>(null);
  const [selectedType, setSelectedType] = useState(customerType);
  const [consentRead, setConsentRead] = useState(false);
  const consentScroll = useRef<HTMLDivElement>(null);
  const consentStorageKey = `haup-document-consent:${userId}:identity-docs-2026-12-08-v1`;
  const subscribeConsent = useCallback((notify: () => void) => {
    window.addEventListener('storage', notify);
    window.addEventListener('haup-document-consent', notify);
    return () => {
      window.removeEventListener('storage', notify);
      window.removeEventListener('haup-document-consent', notify);
    };
  }, []);
  const getConsentSnapshot = useCallback(() => documents.length > 0 || window.localStorage.getItem(consentStorageKey) === 'accepted', [consentStorageKey, documents.length]);
  const getConsentServerSnapshot = useCallback(() => documents.length > 0, [documents.length]);
  const consentAccepted = useSyncExternalStore(subscribeConsent, getConsentSnapshot, getConsentServerSnapshot);
  const showConsent = !consentAccepted;
  useEffect(() => {
    if (documents.length > 0) window.localStorage.setItem(consentStorageKey, 'accepted');
  }, [consentStorageKey, documents.length]);
  useEffect(() => {
    const element = consentScroll.current;
    if (showConsent && element && element.scrollHeight <= element.clientHeight + 1) setConsentRead(true);
  }, [showConsent]);
  const required: [string, string][] = selectedType === 'thai'
    ? [['driving_license','front'],['identity','front']]
    : [['driving_license','front'],['passport','front']];
  const latest = (type: string, side: string) => {
    const matches = documents.filter((d) => d.type === type && d.side === side);
    return matches.find((d) => d.status === 'pending') ?? matches.find((d) => d.status === 'approved') ?? matches[0];
  };
  return <div className="space-y-4">
    {!documents.length && <form className="flex items-center gap-3" action={(form) => start(async () => { const result = await setCustomerType(form.get('customerType') === 'foreign' ? 'foreign' : 'thai'); if (result.ok) { setMessage({ text: t('typeSaved'), kind: 'success' }); router.refresh(); } else { setSelectedType(customerType); setMessage({ text: result.error === 'CUSTOMER_TYPE_LOCKED' ? t('typeLocked') : te(result.error), kind: 'error' }); } })}>
      <label htmlFor="customerType" className="text-sm font-medium">{t('customerType')}</label>
      <select id="customerType" name="customerType" value={selectedType} disabled={pending || !consentAccepted} onChange={(event) => { setSelectedType(event.target.value === 'foreign' ? 'foreign' : 'thai'); setMessage(null); }} className="rounded-lg border p-2 disabled:opacity-50"><option value="thai">{t('thai')}</option><option value="foreign">{t('foreign')}</option></select>
      <Button type="submit" variant="outline" disabled={pending || !consentAccepted}>{t('saveType')}</Button>
    </form>}
    <p className="text-sm text-ink/70">{t('gate')}</p>
    {showConsent && <div className="fixed inset-0 z-50 grid place-items-center bg-slate-950/60 p-4" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="document-consent-title" className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl">
        <header className="border-b border-brand-primary/10 px-6 py-5">
          <h2 id="document-consent-title" className="text-lg font-bold text-brand-navy">{t('consentTitle')}</h2>
          <p className="mt-1 text-sm font-medium text-ink/70">{t('consentScroll')}</p>
        </header>
        <div ref={consentScroll} onScroll={(event) => {
          const node = event.currentTarget;
          if (node.scrollTop + node.clientHeight >= node.scrollHeight - 8) setConsentRead(true);
        }} className="min-h-0 flex-1 overflow-y-auto px-6 py-5 text-sm leading-7 text-ink">
          <p>{t('consentText')}</p>
        </div>
        <footer className="border-t border-brand-primary/10 px-6 py-4">
          <Button type="button" className="w-full" disabled={!consentRead} onClick={() => {
            window.localStorage.setItem(consentStorageKey, 'accepted');
            window.dispatchEvent(new Event('haup-document-consent'));
          }}>{t('consentAccept')}</Button>
        </footer>
      </section>
    </div>}
    {message && <p role={message.kind === 'error' ? 'alert' : 'status'} className={`text-sm font-semibold ${message.kind === 'error' ? 'text-danger' : 'text-brand-navy'}`}>{message.text}</p>}
    <div className="space-y-3">
      {required.map(([type, side]) => {
        const doc = latest(type, side);
        const id = `doc-${type}-${side}`;
        if (doc?.status === 'pending') return <div key={id} className="rounded-lg border border-warning/30 bg-warning/5 p-4">
          <p className="text-sm font-medium">{t(type)} · {t(side)}</p>
          <p className="mt-1 text-sm font-semibold text-brand-navy">{t('pending')} — {t('alreadyPending')}</p>
          {doc.doc_number_masked && <p className="mt-1 text-xs font-medium text-ink">{t('documentNumber')}: {doc.doc_number_masked}</p>}
          {doc.issuing_country && <p className="mt-1 text-xs font-medium text-ink">{t('issuingCountry')}: {doc.issuing_country}</p>}
          {doc.expiry_date && <p className="mt-1 text-xs font-medium text-ink">{t('expiry')}: {doc.expiry_date}</p>}
        </div>;
        if (doc?.status === 'approved') return <div key={id} className="rounded-lg border border-success/30 bg-success/5 p-4">
          <p className="text-sm font-medium">{t(type)} · {t(side)}</p>
          <p className="mt-1 text-sm font-bold text-brand-navy">{t('approved')} — {t('verifiedLocked')}</p>
          {doc.doc_number_masked && <p className="mt-1 text-xs font-medium text-ink">{t('documentNumber')}: {doc.doc_number_masked}</p>}
          {doc.issuing_country && <p className="mt-1 text-xs font-medium text-ink">{t('issuingCountry')}: {doc.issuing_country}</p>}
          {doc.expiry_date && <p className="mt-1 text-xs font-medium text-ink">{t('expiry')}: {doc.expiry_date}</p>}
        </div>;
        return <form key={id} className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-primary/10 p-4" onSubmit={(e) => {
          e.preventDefault(); const form = new FormData(e.currentTarget); form.set('type', type); form.set('side', side); form.set('locale', locale); form.set('consent', consentAccepted ? 'yes' : 'no');
          start(async () => { const result = await uploadIdentityDocument(form); setMessage({ text: result.ok ? t('uploaded') : result.error === 'DOCUMENT_ALREADY_PENDING' ? t('alreadyPending') : result.error === 'DOCUMENT_LOCKED_AFTER_VERIFICATION' ? t('verifiedLocked') : te(result.error), kind: result.ok ? 'success' : 'error' }); if (result.ok) router.refresh(); });
        }}>
          <div className="min-w-40 flex-1 space-y-2"><label className="mb-1 block text-sm font-medium" htmlFor={id}>{t(type)} · {t(side)}</label>
            <input id={id} name="file" type="file" accept="image/jpeg,image/png,application/pdf" required disabled={pending || !consentAccepted || selectedType !== customerType} className="block w-full text-sm disabled:opacity-50" />
            <label className="block text-xs font-medium text-ink">{t('documentNumber')} <input name="documentNumber" type="text" required maxLength={100} autoComplete="off" disabled={!consentAccepted} className="mt-1 h-10 w-full rounded-lg border border-brand-primary/15 bg-white px-3 text-sm disabled:opacity-50" /></label>
            {selectedType === 'foreign' && <label className="block text-xs font-medium text-ink">{t('issuingCountry')} <input name="issuingCountry" type="text" required minLength={2} maxLength={2} pattern="[A-Za-z]{2}" autoCapitalize="characters" placeholder="TH" disabled={!consentAccepted} className="mt-1 h-10 w-24 rounded-lg border border-brand-primary/15 bg-white px-3 text-sm uppercase disabled:opacity-50" /></label>}
            <label className="mt-2 block text-xs text-ink/70">{t('expiry')} <input name="expiry" type="date" required disabled={!consentAccepted} className="ml-2 rounded border p-1 disabled:opacity-50" /></label>
            {doc && <p className="mt-1 text-xs font-medium text-ink">{t(doc.status)}{doc.expiry_date ? ` · ${doc.expiry_date}` : ''}</p>}
          </div><Button type="submit" disabled={pending || selectedType !== customerType || !consentAccepted}>{t('upload')}</Button>
        </form>;
      })}
    </div>
    {selectedType !== customerType && <p className="text-sm text-warning">{t('saveTypeBeforeUpload')}</p>}
    {documents.length > 0 && <p className="text-sm text-ink/70">{t('typeLocked')}</p>}
  </div>;
}
