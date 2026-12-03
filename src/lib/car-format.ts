import type { Category, PublicCar } from '@/services/car.service';

export type Locale = 'th' | 'en';
export const asLocale = (l: string): Locale => (l === 'en' ? 'en' : 'th');

export const carDescription = (c: PublicCar, l: Locale) => (l === 'en' ? c.description_en : c.description_th) || (l === 'en' ? c.description_th : c.description_en) || '';
export const carConditions = (c: PublicCar, l: Locale) => (l === 'en' ? c.conditions_en : c.conditions_th) || (l === 'en' ? c.conditions_th : c.conditions_en) || '';
export const carFeatures = (c: PublicCar, l: Locale): string[] => {
  const primary = l === 'en' ? c.features_en : c.features_th;
  const fallback = l === 'en' ? c.features_th : c.features_en;
  return (Array.isArray(primary) && primary.length ? primary : Array.isArray(fallback) ? fallback : []).filter((x): x is string => typeof x === 'string');
};
export const categoryName = (cat: Category | undefined, l: Locale) => (cat ? (l === 'en' ? cat.name_en : cat.name_th) : '');
/** Intl locale tag with the Gregorian calendar (Thai default would print Buddhist-era years). */
export const intlTag = (l: Locale) => `${l}-u-ca-gregory`;
