'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { Button } from '@/components/ui/button';
import { Banner, Field, inputClass } from '@/components/forms/field';
import { loginSchema, type LoginInput } from '@/lib/validations/auth';
import { loginAction } from '@/actions/auth.actions';

export function LoginForm({ next, initialError }: { next: string; initialError?: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const [error, setError] = useState<string | undefined>(initialError);
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { remember: true } });

  const onSubmit = (values: LoginInput) =>
    start(async () => {
      setError(undefined);
      const res = await loginAction(values);
      if (!res.ok) return setError(res.error);
      router.replace(next); // `next` was sanitised server-side (same-site path only)
      router.refresh();
    });

  const msg = (k?: string) => (k ? t(k) : undefined);
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {error ? <Banner kind="error">{t(`errors.${error}`)}</Banner> : null}
      <Field label={t('auth.email')} htmlFor="email" error={msg(errors.email?.message)}>
        <input id="email" type="email" autoComplete="email" className={inputClass} {...register('email')} />
      </Field>
      <Field label={t('auth.password')} htmlFor="password" error={msg(errors.password?.message)}>
        <input id="password" type="password" autoComplete="current-password" className={inputClass} {...register('password')} />
      </Field>
      <div className="flex items-center justify-between text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" className="size-4 accent-brand-primary" {...register('remember')} />{t('auth.remember')}</label>
        <Link href="/forgot-password" className="text-brand-secondary hover:underline">{t('auth.login.forgot')}</Link>
      </div>
      <Button type="submit" className="w-full" disabled={pending}>{pending ? t('auth.submitting') : t('auth.login.submit')}</Button>
      <p className="text-center text-sm text-ink/70">
        {t('auth.login.noAccount')}{' '}
        <Link href={{ pathname: '/register', query: { next } }} locale={locale} className="font-medium text-brand-secondary hover:underline">{t('auth.login.signUp')}</Link>
      </p>
    </form>
  );
}
