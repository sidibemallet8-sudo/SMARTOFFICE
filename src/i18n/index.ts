import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  getLanguageMeta,
  SUPPORTED_LANGUAGE_CODES,
  type SupportedLanguage,
} from './languages';
import { arTranslations } from './locales/ar';
import { deTranslations } from './locales/de';
import { enTranslations } from './locales/en';
import { esTranslations } from './locales/es';
import { frTranslations } from './locales/fr';
import { ruTranslations } from './locales/ru';
import { zhCNTranslations } from './locales/zh-CN';

export const LANGUAGE_STORAGE_KEY = 'smartoffice_language_v1';
export const LANGUAGE_CONFIRMED_KEY = 'smartoffice_language_confirmed_v1';

function resolveInitialLanguage(): SupportedLanguage {
  if (typeof window === 'undefined') return 'fr';
  const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
  if (
    stored &&
    SUPPORTED_LANGUAGE_CODES.includes(stored as SupportedLanguage)
  ) {
    return stored as SupportedLanguage;
  }

  const navLang = (window.navigator.language || 'fr').toLowerCase();
  if (navLang.startsWith('zh')) return 'zh-CN';
  const prefix = navLang.split('-')[0] as SupportedLanguage;
  if (SUPPORTED_LANGUAGE_CODES.includes(prefix)) {
    return prefix;
  }
  return 'fr';
}

export function applyDocumentLanguageAttributes(langCode: string): void {
  if (typeof document === 'undefined') return;
  const meta = getLanguageMeta(langCode);
  document.documentElement.lang = meta.code;
  document.documentElement.dir = meta.dir;
}

const initialLanguage = resolveInitialLanguage();

void i18n.use(initReactI18next).init({
  resources: {
    fr: { translation: frTranslations },
    en: { translation: enTranslations },
    es: { translation: esTranslations },
    de: { translation: deTranslations },
    ru: { translation: ruTranslations },
    ar: { translation: arTranslations },
    'zh-CN': { translation: zhCNTranslations },
  },
  lng: initialLanguage,
  fallbackLng: 'fr',
  interpolation: {
    escapeValue: false,
  },
});

applyDocumentLanguageAttributes(initialLanguage);

export async function changeAppLanguage(
  lang: SupportedLanguage,
  markConfirmed = true
): Promise<void> {
  await i18n.changeLanguage(lang);
  applyDocumentLanguageAttributes(lang);
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    if (markConfirmed) {
      window.localStorage.setItem(LANGUAGE_CONFIRMED_KEY, 'true');
    }
  }
}

export function hasConfirmedLanguageOnFirstRun(): boolean {
  if (typeof window === 'undefined') return true;
  return window.localStorage.getItem(LANGUAGE_CONFIRMED_KEY) === 'true';
}

export function markLanguageConfirmedOnFirstRun(): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(LANGUAGE_CONFIRMED_KEY, 'true');
}

export default i18n;
