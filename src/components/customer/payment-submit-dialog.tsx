'use client';

import { useState } from 'react';
import { X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { submitPaymentSlipAction } from '@/actions/customer-payment.actions';
import { Button } from '@/components/ui/button';
import { inputClass } from '@/components/forms/field';

export function PaymentSubmitDialog({
  bookingId, locale, defaultAmount, balance, depositRemaining, dateDefault,
}: {
  bookingId: string; locale: string; defaultAmount: string; balance: string; depositRemaining: string; dateDefault: string;
}) {
  const t = useTranslations('myBookings');
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  return <>
    <Button type="button" onClick={() => setOpen(true)}>{t('payButton')}</Button>
    {open ? <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-950/60 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setOpen(false); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="pay-dialog-title" onKeyDown={(event) => { if (event.key === 'Escape') setOpen(false); }} className="my-auto max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl">
        <header className="sticky top-0 flex items-start justify-between gap-4 border-b border-brand-primary/10 bg-white px-5 py-4 sm:px-6">
          <div><h2 id="pay-dialog-title" className="text-lg font-bold text-brand-navy">{t('payTitle')}</h2><p className="mt-1 text-sm text-ink/70">{t('submitSlipHelp')}</p></div>
          <button type="button" aria-label={t('closePayment')} onClick={() => setOpen(false)} className="grid size-10 shrink-0 place-items-center rounded-full text-ink/70 hover:bg-slate-100"><X className="size-5" aria-hidden /></button>
        </header>

        <div className="space-y-4 px-5 py-5 sm:px-6">
          <section className="rounded-xl border border-brand-primary/15 bg-brand-light/40 p-4" aria-label={t('promptpayTitle')}>
            <p className="text-xs font-bold text-ink/60">{t('promptpayTitle')}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xl font-bold tracking-wide text-brand-navy">095-396-6996</p>
              <button type="button" onClick={async () => { await navigator.clipboard.writeText('0953966996'); setCopied(true); }} className="rounded-lg border border-brand-primary/20 bg-white px-3 py-2 text-xs font-semibold text-brand-primary">{copied ? t('copied') : t('copyPromptpay')}</button>
            </div>
            <p className="mt-1 text-sm font-medium text-ink">{t('payee')}: <span className="font-bold text-brand-navy">สหภูมิ วงสวัสดิ์</span></p>
            <p className="mt-3 text-xs leading-5 text-ink/70">{t('paymentInstructions')}</p>
          </section>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-ink/60">{t('depositRemaining')}</dt><dd className="mt-1 font-bold text-brand-navy">{depositRemaining}</dd></div>
            <div className="rounded-lg bg-slate-50 p-3"><dt className="text-xs text-ink/60">{t('balance')}</dt><dd className="mt-1 font-bold text-brand-navy">{balance}</dd></div>
          </dl>
          <p className="text-xs leading-5 text-ink/70">{t('balancePaymentHelp')}</p>

          <form action={submitPaymentSlipAction} className="grid gap-3 sm:grid-cols-2">
            <input type="hidden" name="locale" value={locale} /><input type="hidden" name="bookingId" value={bookingId} /><input type="hidden" name="method" value="promptpay" />
            <div><label htmlFor="slip-amount" className="mb-1 block text-xs font-semibold text-ink/70">{t('amount')}</label><input id="slip-amount" name="amount" required inputMode="decimal" defaultValue={defaultAmount} max={balance.replace(/[^0-9.]/g, '')} className={inputClass} /></div>
            <div><label htmlFor="slip-paid-at" className="mb-1 block text-xs font-semibold text-ink/70">{t('paidAt')}</label><input id="slip-paid-at" name="paidAt" type="datetime-local" required defaultValue={dateDefault} className={inputClass} /></div>
            <div className="sm:col-span-2"><label htmlFor="slip-file" className="mb-1 block text-xs font-semibold text-ink/70">{t('slipFile')}</label><input id="slip-file" name="file" type="file" accept="image/jpeg,image/png,application/pdf" required className="block min-h-11 w-full text-sm" /></div>
            <div className="sm:col-span-2"><label htmlFor="slip-note" className="mb-1 block text-xs font-semibold text-ink/70">{t('noteOptional')}</label><input id="slip-note" name="note" maxLength={500} className={inputClass} /></div>
            <div className="flex flex-wrap gap-2 sm:col-span-2"><Button type="submit">{t('submitSlip')}</Button><Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('closePayment')}</Button></div>
          </form>
        </div>
      </section>
    </div> : null}
  </>;
}
