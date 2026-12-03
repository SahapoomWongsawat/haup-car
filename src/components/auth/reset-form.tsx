'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Banner, Field, inputClass } from '@/components/forms/field';
import { resetPasswordSchema } from '@/lib/validations/auth';
import { resetPasswordAction } from '@/actions/auth.actions';

type V = { password: string; confirmPassword: string };
export function ResetForm() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [done, setDone] = useState(false);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<V>({ resolver: zodResolver(resetPasswordSchema) });
  const m = (k?: string) => (k ? t(k) : undefined);

  if (done) return <Banner kind="success">{t('auth.reset.done')}</Banner>;
  return (
    <form
      onSubmit={handleSubmit((v) => start(async () => {
        setError(undefined);
        const r = await resetPasswordAction(v);
        if (!r.ok) return setError(r.error);
        setDone(true);
        setTimeout(() => { router.replace(`/${locale}`); router.refresh(); }, 1200);
      }))}
      className="space-y-4" noValidate>
      {error ? <Banner kind="error">{t(`errors.${error}`)}</Banner> : null}
      <Field label={t('profile.newPassword')} htmlFor="password" hint={t('auth.passwordHint')} error={m(errors.password?.message)}><input id="password" type="password" autoComplete="new-password" className={inputClass} {...register('password')} /></Field>
      <Field label={t('auth.confirmPassword')} htmlFor="confirmPassword" error={m(errors.confirmPassword?.message)}><input id="confirmPassword" type="password" autoComplete="new-password" className={inputClass} {...register('confirmPassword')} /></Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t('auth.submitting') : t('auth.reset.submit')}</Button>
    </form>
  );
}
