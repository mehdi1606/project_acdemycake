import i18n from '../i18n/i18n';

/** The site language: en / fr / ar. */
export const uiLang = (lng: string = i18n.language || 'en'): 'en' | 'fr' | 'ar' =>
  lng.startsWith('ar') ? 'ar' : lng.startsWith('fr') ? 'fr' : 'en';

/** Locale for dates and numbers in the site language. */
export const uiLocale = (lng?: string): string =>
  ({ ar: 'ar-MA', fr: 'fr-FR', en: 'en-GB' } as const)[uiLang(lng)];
