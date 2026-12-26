import { tr } from './tr';
import { en } from './en';
import { LanguageInfo, TranslationSchema } from '../types';

export const supportedLanguages: LanguageInfo[] = [
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe' },
  { code: 'en', name: 'English', nativeName: 'English' },
  // Easy plug-in point for future languages:
  // { code: 'de', name: 'German', nativeName: 'Deutsch' },
  // { code: 'fr', name: 'French', nativeName: 'Français' },
  // { code: 'es', name: 'Spanish', nativeName: 'Español' },
];

export const translations: Record<string, TranslationSchema> = {
  tr,
  en,
};

export const defaultLanguage = 'tr';
