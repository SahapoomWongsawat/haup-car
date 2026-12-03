import { getTranslations } from 'next-intl/server';
import { Armchair, Fuel, Settings2 } from 'lucide-react';
import { Link } from '@/i18n/navigation';
import { CarImage } from './car-image';
import { formatTHB } from '@/lib/utils/datetime';
import { asLocale } from '@/lib/car-format';
import type { PublicCar } from '@/services/car.service';

export async function CarCard({ car, locale, imageUrl, category, query }: { car: PublicCar; locale: string; imageUrl?: string; category?: string; query?: Record<string, string> }) {
  const t = await getTranslations({ locale, namespace: 'car' });
  const tc = await getTranslations({ locale, namespace: 'common' });
  const l = asLocale(locale);
  return (
    <Link href={{ pathname: `/cars/${car.id}`, query }} className="group flex flex-col overflow-hidden rounded-card bg-surface shadow-soft transition-all hover:-translate-y-0.5 hover:shadow-lg">
      <div
        className="aspect-16/10 overflow-hidden bg-brand-light"
      >
        <CarImage src={imageUrl} alt={t('imageOf', { name: car.name })} className="size-full transition-transform duration-300 group-hover:scale-105" />
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          {category ? <p className="text-xs font-medium text-brand-secondary">{category}</p> : null}
          <h3 className="font-semibold text-brand-primary">{car.name}</h3>
          <p className="text-xs text-ink/60">{t('year', { year: car.year })}</p>
        </div>
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink/70">
          <li className="flex items-center gap-1"><Settings2 className="size-3.5" aria-hidden />{t(`transmission.${car.transmission}`)}</li>
          <li className="flex items-center gap-1"><Fuel className="size-3.5" aria-hidden />{t(`fuel.${car.fuel_type}`)}</li>
          <li className="flex items-center gap-1"><Armchair className="size-3.5" aria-hidden />{t('seats', { count: car.seats })}</li>
        </ul>
        <p className="mt-auto text-lg font-bold text-brand-primary">{formatTHB(car.daily_price, l)} <span className="text-xs font-normal text-ink/60">{tc('perDay')}</span></p>
      </div>
    </Link>
  );
}
