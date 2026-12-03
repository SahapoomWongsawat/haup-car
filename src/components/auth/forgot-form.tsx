'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Banner, Field, inputClass } from '@/components/forms/field';
import { forgotPasswordSchema } from '@/lib/validations/auth';
import { forgotPasswordAction } from '@/actions/auth.actions';

type V = { email: string };
export function ForgotForm() {
  const t = useTranslations();
  const locale = useLocale();
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<V>({ resolver: zodResolver(forgotPasswordSchema) });

  if (sent)
    return (
      <div className="space-y-3">
        <Banner kind="success"><p className="font-semibold">{t('auth.forgot.sentTitle')}</p><p className="mt-1">{t('auth.forgot.sentBody')}</p></Banner>
        <Link href="/login" className="text-sm font-medium text-brand-secondary hover:underline">{t('auth.forgot.back')}</Link>
      </div>
    );
  return (
    <form onSubmit={handleSubmit((v) => start(async () => { setError(undefined); const r = await forgotPasswordAction(v, locale); if (r.ok) setSent(true);
    else setError(r.error); }))} className="space-y-4" noValidate>
      {error ? <Banner kind="error">{t(`errors.${error}`)}</Banner> : null}
      <Field label={t('auth.email')} htmlFor="email" error={errors.email?.message ? t(errors.email.message) : undefined}><input id="email" type="email" autoComplete="email" className={inputClass} {...register('email')} /></Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t('auth.submitting') : t('auth.forgot.submit')}</Button>
      <Link href="/login" className="block text-center text-sm text-brand-secondary hover:underline">{t('auth.forgot.back')}</Link>
    </form>
  );
}
