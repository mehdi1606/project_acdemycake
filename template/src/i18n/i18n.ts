import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import axios from 'axios';

import en from './locales/en.json';

/** Apply RTL layout + Arabic font when language changes */
const applyDirection = (lng: string) => {
  const isAr = lng.startsWith('ar');
  document.documentElement.setAttribute('dir', isAr ? 'rtl' : 'ltr');
  document.documentElement.setAttribute('lang', lng);
  if (isAr && !document.getElementById('arabic-font')) {
    const link = document.createElement('link');
    link.id = 'arabic-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Cairo:wght@400;500;600;700;800&display=swap';
    document.head.appendChild(link);
    document.body.style.fontFamily = "'Cairo', sans-serif";
  } else if (!isAr) {
    document.body.style.fontFamily = '';
  }
};

/** Sync the Accept-Language header on all axios instances */
const syncAxiosLanguage = (lng: string) => {
  axios.defaults.headers.common['Accept-Language'] = lng;
};

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    // Arabic and French are loaded on demand (own chunks): most visits only need one language.
    resources: {
      en: { translation: en },
    },
    fallbackLng: 'en',
    supportedLngs: ['en', 'fr', 'ar'],
    nonExplicitSupportedLngs: true,
    interpolation: { escapeValue: false },
    detection: {
      order: ['localStorage', 'navigator'],
      caches: ['localStorage'],
      lookupLocalStorage: 'i18nextLng',
    },
  });

/** Load a language's strings once, the first time it is needed. */
const loaders: Record<string, () => Promise<{ default?: object }>> = {
  ar: () => import(/* webpackChunkName: "i18n-ar" */ './locales/ar.json'),
  fr: () => import(/* webpackChunkName: "i18n-fr" */ './locales/fr.json'),
};
const loading: Record<string, Promise<void>> = {};
const loadLanguage = (lng?: string): Promise<void> => {
  const code = (lng || '').slice(0, 2);
  const load = loaders[code];
  if (!load) return Promise.resolve();
  if (!loading[code]) {
    loading[code] = load().then((m) => {
      i18n.addResourceBundle(code, 'translation', (m as { default?: object }).default ?? m, true, true);
    });
  }
  return loading[code];
};

// Switching language waits for its strings, so the page never flashes English.
const changeLanguage = i18n.changeLanguage.bind(i18n);
i18n.changeLanguage = ((lng?: string, cb?: Parameters<typeof changeLanguage>[1]) =>
  loadLanguage(lng).then(() => changeLanguage(lng, cb))) as typeof i18n.changeLanguage;

/** Resolves once the starting language is ready to draw (immediate for English). */
const startLng = (i18n.language || '').slice(0, 2);
export const i18nReady: Promise<unknown> = loaders[startLng]
  ? loadLanguage(startLng).then(() => changeLanguage(startLng))
  : Promise.resolve();

// Apply initial state
applyDirection(i18n.language);
syncAxiosLanguage(i18n.language);

// Apply on every language change
i18n.on('languageChanged', (lng) => {
  applyDirection(lng);
  syncAxiosLanguage(lng);
});

export default i18n;
