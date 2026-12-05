export type SupportedLanguage =
  | 'fr'
  | 'en'
  | 'es'
  | 'de'
  | 'ru'
  | 'ar'
  | 'zh-CN';

export interface LanguageOption {
  code: SupportedLanguage;
  nativeLabel: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  intlLocale: string;
}

export const SUPPORTED_LANGUAGES: readonly LanguageOption[] = [
  {
    code: 'fr',
    nativeLabel: 'Français',
    englishName: 'French',
    dir: 'ltr',
    intlLocale: 'fr-FR',
  },
  {
    code: 'en',
    nativeLabel: 'English',
    englishName: 'English',
    dir: 'ltr',
    intlLocale: 'en-US',
  },
  {
    code: 'es',
    nativeLabel: 'Español',
    englishName: 'Spanish',
    dir: 'ltr',
    intlLocale: 'es-ES',
  },
  {
    code: 'de',
    nativeLabel: 'Deutsch',
    englishName: 'German',
    dir: 'ltr',
    intlLocale: 'de-DE',
  },
  {
    code: 'ru',
    nativeLabel: 'Русский',
    englishName: 'Russian',
    dir: 'ltr',
    intlLocale: 'ru-RU',
  },
  {
    code: 'ar',
    nativeLabel: 'العربية',
    englishName: 'Arabic',
    dir: 'rtl',
    intlLocale: 'ar-SA',
  },
  {
    code: 'zh-CN',
    nativeLabel: '简体中文',
    englishName: 'Simplified Chinese',
    dir: 'ltr',
    intlLocale: 'zh-CN',
  },
] as const;

export const SUPPORTED_LANGUAGE_CODES: SupportedLanguage[] =
  SUPPORTED_LANGUAGES.map((l) => l.code);

export function getLanguageMeta(code: string): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0]
  );
}
