import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { buttonVariants } from '@/components/ui/button';

export default function NotFound() {
  const t = useTranslations();
  return (
    <main className="mx-auto grid min-h-dvh max-w-xl place-items-center px-6 text-center">
      <div>
        <p className="text-6xl font-bold text-brand-secondary">404</p>
        <h1 className="mt-4 text-2xl font-semibold text-brand-primary">{t('notFound.title')}</h1>
        <p className="mt-2 text-ink/70">{t('notFound.body')}</p>
        <Link href="/" className={`${buttonVariants()} mt-6`}>
          {t('common.backHome')}
        </Link>
      </div>
    </main>
  );
}
