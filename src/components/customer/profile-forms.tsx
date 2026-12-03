'use client';

import { useState, useTransition } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useLocale } from 'next-intl';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Banner, Field, inputClass, SelectField } from '@/components/forms/field';
import { changeEmailSchema, changePasswordSchema, profileSchema } from '@/lib/validations/auth';
import { changeEmailAction, changePasswordAction, updateProfileAction } from '@/actions/auth.actions';

type Msg = { kind: 'success' | 'error'; text: string } | null;
function useMsg() { const [m, setM] = useState<Msg>(null); return [m, setM] as const; }
const Msg = ({ m }: { m: Msg }) => (m ? <Banner kind={m.kind}>{m.text}</Banner> : null);

export function ProfileForm({ defaults }: { defaults: { firstName: string; lastName: string; phone: string; locale: 'th' | 'en' } }) {
  const t = useTranslations();
  const router = useRouter();
  const [msg, setMsg] = useMsg();
  const [pending, start] = useTransition();
  const { register, handleSubmit, formState: { errors } } = useForm({ resolver: zodResolver(profileSchema), defaultValues: defaults });
  const m = (k?: string) => (k ? t(k) : undefined);
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((v) => start(async () => {
      const r = await updateProfileAction(v);
      setMsg(r.ok ? { kind: 'success', text: t('profile.saved') } : { kind: 'error', text: t(`errors.${r.error}`) });
      if (r.ok) router.refresh();
    }))}>
      <Msg m={msg} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('auth.firstName')} htmlFor="p-first" error={m(errors.firstName?.message)}><input id="p-first" className={inputClass} {...register('firstName')} /></Field>
        <Field label={t('auth.lastName')} htmlFor="p-last" error={m(errors.lastName?.message)}><input id="p-last" className={inputClass} {...register('lastName')} /></Field>
      </div>
      <Field label={t('auth.phone')} htmlFor="p-phone" error={m(errors.phone?.message)}><input id="p-phone" type="tel" className={inputClass} {...register('phone')} /></Field>
      <Field label={t('profile.language')} htmlFor="p-locale"><SelectField id="p-locale" {...register('locale')}><option value="th">ไทย</option><option value="en">English</option></SelectField></Field>
      <Button type="submit" disabled={pending}>{t('profile.save')}</Button>
    </form>
  );
}

export function EmailForm({ currentEmail }: { currentEmail: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const [msg, setMsg] = useMsg();
  const [pending, start] = useTransition();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<{ email: string }>({ resolver: zodResolver(changeEmailSchema) });
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((v) => start(async () => {
      const r = await changeEmailAction(v, locale);
      setMsg(r.ok ? { kind: 'success', text: t('profile.emailSent') } : { kind: 'error', text: t(`errors.${r.error}`) });
      if (r.ok) reset();
    }))}>
      <p className="text-sm text-ink/70">{t('profile.emailHelp', { email: currentEmail })}</p>
      <Msg m={msg} />
      <Field label={t('profile.newEmail')} htmlFor="e-new" error={errors.email?.message ? t(errors.email.message) : undefined}><input id="e-new" type="email" autoComplete="email" className={inputClass} {...register('email')} /></Field>
      <Button type="submit" variant="outline" disabled={pending}>{t('profile.save')}</Button>
    </form>
  );
}

export function PasswordForm() {
  const t = useTranslations();
  const [msg, setMsg] = useMsg();
  const [pending, start] = useTransition();
  const { register, handleSubmit, reset, formState: { errors } } = useForm<{ currentPassword: string; password: string; confirmPassword: string }>({ resolver: zodResolver(changePasswordSchema) });
  const m = (k?: string) => (k ? t(k) : undefined);
  return (
    <form noValidate className="space-y-4" onSubmit={handleSubmit((v) => start(async () => {
      const r = await changePasswordAction(v);
      setMsg(r.ok ? { kind: 'success', text: t('profile.passwordChanged') } : { kind: 'error', text: t(`errors.${r.error}`) });
      if (r.ok) reset();
    }))}>
      <Msg m={msg} />
      <Field label={t('profile.currentPassword')} htmlFor="c-cur" error={m(errors.currentPassword?.message)}><input id="c-cur" type="password" autoComplete="current-password" className={inputClass} {...register('currentPassword')} /></Field>
      <Field label={t('profile.newPassword')} htmlFor="c-new" hint={t('auth.passwordHint')} error={m(errors.password?.message)}><input id="c-new" type="password" autoComplete="new-password" className={inputClass} {...register('password')} /></Field>
      <Field label={t('auth.confirmPassword')} htmlFor="c-conf" error={m(errors.confirmPassword?.message)}><input id="c-conf" type="password" autoComplete="new-password" className={inputClass} {...register('confirmPassword')} /></Field>
      <Button type="submit" variant="outline" disabled={pending}>{t('profile.save')}</Button>
    </form>
  );
}
