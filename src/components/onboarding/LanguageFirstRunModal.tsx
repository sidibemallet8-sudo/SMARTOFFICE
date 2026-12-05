import { Globe } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  changeAppLanguage,
  hasConfirmedLanguageOnFirstRun,
  markLanguageConfirmedOnFirstRun,
} from '../../i18n';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../i18n/languages';
import { cn } from '../../utils/cn';
import { Button } from '../ui/Button';

export function LanguageFirstRunModal() {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState<boolean>(
    () => !hasConfirmedLanguageOnFirstRun()
  );

  if (!open) return null;

  const activeCode = i18n.language as SupportedLanguage;

  const handleSelect = (code: SupportedLanguage) => {
    void changeAppLanguage(code, false);
  };

  const handleConfirm = () => {
    markLanguageConfirmedOnFirstRun();
    setOpen(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lang-first-run-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-400">
            <Globe className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="lang-first-run-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {t('common.chooseLanguage')}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t('common.chooseLanguageDesc')}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {SUPPORTED_LANGUAGES.map((lang) => {
            const selected = activeCode === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleSelect(lang.code)}
                className={cn(
                  'flex flex-col items-start rounded-xl border p-3 text-left transition-colors cursor-pointer',
                  selected
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-100'
                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60'
                )}
              >
                <span className="text-sm font-semibold">
                  {lang.nativeLabel}
                </span>
                <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {lang.englishName}
                  {lang.dir === 'rtl' ? ' · RTL' : ''}
                </span>
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex justify-end">
          <Button size="md" onClick={handleConfirm}>
            {t('common.confirmLanguage')}
          </Button>
        </div>
      </div>
    </div>
  );
}
