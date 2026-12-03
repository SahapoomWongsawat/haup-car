'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Banner, Field, inputClass } from '@/components/forms/field';
import { registerSchema, type RegisterInput } from '@/lib/validations/auth';
import { registerAction } from '@/actions/auth.actions';

export function RegisterForm({ next }: { next: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<RegisterInput>({ resolver: zodResolver(registerSchema) });

  const onSubmit = (values: RegisterInput) =>
    start(async () => {
      setError(undefined);
      const res = await registerAction(values, locale);
      if (!res.ok) return setError(res.error);
      if (res.data.needsVerification) return setSent(true);
      router.replace(next);
      router.refresh();
    });

  if (sent)
    return (
      <div className="space-y-3">
        <Banner kind="success"><p className="font-semibold">{t('auth.register.checkEmailTitle')}</p><p className="mt-1">{t('auth.register.checkEmailBody')}</p></Banner>
        <Link href="/login" className="text-sm font-medium text-brand-secondary hover:underline">{t('auth.register.signIn')}</Link>
      </div>
    );

  const m = (k?: string) => (k ? t(k) : undefined);
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {error ? <Banner kind="error">{t(`errors.${error}`)}</Banner> : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('auth.firstName')} htmlFor="firstName" error={m(errors.firstName?.message)}><input id="firstName" autoComplete="given-name" className={inputClass} {...register('firstName')} /></Field>
        <Field label={t('auth.lastName')} htmlFor="lastName" error={m(errors.lastName?.message)}><input id="lastName" autoComplete="family-name" className={inputClass} {...register('lastName')} /></Field>
      </div>
      <Field label={t('auth.email')} htmlFor="email" error={m(errors.email?.message)}><input id="email" type="email" autoComplete="email" className={inputClass} {...register('email')} /></Field>
      <Field label={t('auth.phone')} htmlFor="phone" error={m(errors.phone?.message)}><input id="phone" type="tel" autoComplete="tel" placeholder="0812345678" className={inputClass} {...register('phone')} /></Field>
      <Field label={t('auth.password')} htmlFor="password" hint={t('auth.passwordHint')} error={m(errors.password?.message)}><input id="password" type="password" autoComplete="new-password" className={inputClass} {...register('password')} /></Field>
      <Field label={t('auth.confirmPassword')} htmlFor="confirmPassword" error={m(errors.confirmPassword?.message)}><input id="confirmPassword" type="password" autoComplete="new-password" className={inputClass} {...register('confirmPassword')} /></Field>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t('auth.submitting') : t('auth.register.submit')}</Button>
      <p className="text-center text-sm text-ink/70">{t('auth.register.haveAccount')}{' '}<Link href={{ pathname: '/login', query: { next } }} className="font-medium text-brand-secondary hover:underline">{t('auth.register.signIn')}</Link></p>
    </form>
  );
}
