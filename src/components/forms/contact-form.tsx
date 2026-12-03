'use client';
import { useActionState } from 'react';
import { useTranslations } from 'next-intl';
import { Banner, Field, inputClass } from '@/components/forms/field';
import { Button } from '@/components/ui/button';
import { submitContact, type ContactState } from '@/actions/contact.actions';

const initial: ContactState = { status: 'idle' };

export function ContactForm({ locale }: { locale: string }) {
  const t = useTranslations('pages.contact.form');
  const [state, action, pending] = useActionState(submitContact, initial);
  const err = (k: 'name' | 'email' | 'phone' | 'message') => (state.fieldErrors?.[k] ? t(`errors.${state.fieldErrors[k]}`) : undefined);

  if (state.status === 'ok') return <Banner kind="success">{t('success')}</Banner>;
  return (
    <form action={action} className="space-y-4" noValidate>
      <input type="hidden" name="locale" value={locale} />
      <div className="absolute -left-[9999px]" aria-hidden>
        <label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>
      {state.status === 'error' && state.code !== 'invalid' ? <Banner kind="error">{t(state.code === 'rate' ? 'errors.rate' : 'errors.generic')}</Banner> : null}
      <Field label={t('name')} htmlFor="c-name" error={err('name')}><input id="c-name" name="name" className={inputClass} autoComplete="name" maxLength={100} /></Field>
      <Field label={t('email')} htmlFor="c-email" error={err('email')}><input id="c-email" name="email" type="email" className={inputClass} autoComplete="email" maxLength={254} /></Field>
      <Field label={t('phone')} htmlFor="c-phone" error={err('phone')}><input id="c-phone" name="phone" type="tel" className={inputClass} autoComplete="tel" maxLength={30} /></Field>
      <Field label={t('message')} htmlFor="c-msg" error={err('message')}>
        <textarea id="c-msg" name="message" rows={5} maxLength={2000} className={`${inputClass} h-auto py-2`} />
      </Field>
      <Button type="submit" disabled={pending}>{pending ? t('sending') : t('submit')}</Button>
    </form>
  );
}