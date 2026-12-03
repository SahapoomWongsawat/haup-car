import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['th', 'en'],
  defaultLocale: 'th',
  localePrefix: 'always', // /th, /en, /th/cars ...
});
export type Locale = (typeof routing.locales)[number];
