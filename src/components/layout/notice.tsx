import { getTranslations } from 'next-intl/server';
import { Banner } from '@/components/forms/field';

export async function LoadError({ locale }: { locale: string }) {
  const t = await getTranslations({ locale, namespace: 'common' });
  return <Banner kind="error">{t('loadError')}</Banner>;
}
