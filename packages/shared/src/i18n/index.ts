import { SupportedLocale } from '../types';
import { en, TranslationDictionary } from './en';
import { fr } from './fr';
import { de } from './de';

export const DICTIONARIES: Record<SupportedLocale, TranslationDictionary> = {
  en,
  fr,
  de
};

export function getDictionary(locale?: string | null): TranslationDictionary {
  if (locale === 'fr') return fr;
  if (locale === 'de') return de;
  return en;
}

export function normalizeLocale(locale?: string | null): SupportedLocale {
  if (locale === 'fr' || locale === 'de' || locale === 'en') return locale;
  return 'en';
}

export * from './finding-templates';
export type { TranslationDictionary };
