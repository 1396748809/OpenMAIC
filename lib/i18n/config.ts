import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import resourcesToBackend from 'i18next-resources-to-backend';
import { BRAND_NAME } from '@/lib/branding';
import { supportedLocales } from './locales';
import { defaultLocale } from './types';
import { loadLocaleResource } from './load-resource';

i18n
  .use(initReactI18next)
  .use(resourcesToBackend(loadLocaleResource))
  .init({
    lng: defaultLocale,
    fallbackLng: defaultLocale,
    supportedLngs: supportedLocales.map((l) => l.code),
    interpolation: {
      escapeValue: false,
      // A string that names the product writes `{{brand}}` and is done: the name
      // is injected here once, so no call site passes it and no translation has
      // to be edited per language to change what the product is called.
      defaultVariables: { brand: BRAND_NAME },
    },
  });

export default i18n;
