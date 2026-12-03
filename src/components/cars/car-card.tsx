import { getTranslations } from 'next-intl/server';
import { Armchair, ArrowUpRight, Fuel, Settings2 } from 'lucide-react';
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
    <Link href={{ pathname: `/cars/${car.id}`, query }} className="group flex flex-col overflow-hidden rounded-card border border-brand-primary/8 bg-surface shadow-soft transition-all duration-300 hover:-translate-y-1.5 hover:border-brand-secondary/30 hover:shadow-lift">
      <div
        className="relative aspect-16/10 overflow-hidden bg-brand-light"
      >
        <CarImage src={imageUrl} alt={t('imageOf', { name: car.name })} className="size-full transition-transform duration-700 ease-out group-hover:scale-110" />
        <div className="absolute inset-x-0 bottom-0 h-1/3 bg-linear-to-t from-brand-navy/40 to-transparent opacity-0 transition-opacity duration-300 group-hover:opacity-100" aria-hidden />
        {category ? <span className="glass absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-semibold text-brand-primary shadow-sm">{category}</span> : null}
        <span className="absolute right-3 top-3 grid size-9 translate-y-1 scale-75 place-items-center rounded-full bg-white text-brand-primary opacity-0 shadow-md transition-all duration-300 group-hover:translate-y-0 group-hover:scale-100 group-hover:opacity-100" aria-hidden><ArrowUpRight className="size-4" /></span>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <h3 className="text-lg font-semibold text-brand-primary transition-colors group-hover:text-brand-secondary">{car.name}</h3>
          <p className="text-xs text-ink/60">{t('year', { year: car.year })}</p>
        </div>
        <ul className="flex flex-wrap gap-2 text-xs text-ink/70">
          <li className="flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1"><Settings2 className="size-3.5" aria-hidden />{t(`transmission.${car.transmission}`)}</li>
          <li className="flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1"><Fuel className="size-3.5" aria-hidden />{t(`fuel.${car.fuel_type}`)}</li>
          <li className="flex items-center gap-1.5 rounded-full bg-canvas px-2.5 py-1"><Armchair className="size-3.5" aria-hidden />{t('seats', { count: car.seats })}</li>
        </ul>
        <p className="mt-auto border-t border-brand-primary/8 pt-3 text-xl font-bold text-brand-primary">{formatTHB(car.daily_price, l)} <span className="text-xs font-normal text-ink/60">{tc('perDay')}</span></p>
      </div>
    </Link>
  );
}
