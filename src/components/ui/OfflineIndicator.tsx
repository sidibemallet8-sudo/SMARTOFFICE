import { CheckCircle2, RefreshCw, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../../contexts/AuthContext';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function OfflineIndicator() {
  const { t } = useTranslation();
  const isOnline = useOnlineStatus();
  const { syncState, pendingSyncCount, triggerSyncNow, isSoloMode } = useAuth();

  if (isOnline && pendingSyncCount === 0 && syncState !== 'syncing') {
    return null;
  }

  return (
    <div
      role="status"
      className="fixed bottom-18 left-4 z-40 flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white/95 px-3 py-2 text-xs font-medium text-slate-800 shadow-sm backdrop-blur-xs md:bottom-4 dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-200"
    >
      {!isOnline || syncState === 'offline' ? (
        <>
          <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>
            {t('sync.offline')}
            {isSoloMode && pendingSyncCount > 0 ? ` · ${t('sync.pendingCount', { count: pendingSyncCount })}` : ''}
          </span>
        </>
      ) : syncState === 'syncing' ? (
        <>
          <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin text-blue-600 dark:text-blue-400" aria-hidden="true" />
          <span>{t('sync.syncing')}</span>
        </>
      ) : syncState === 'synced' ? (
        <>
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          <span>{t('sync.synced')}</span>
        </>
      ) : (
        <>
          <RefreshCw className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <span>{t('sync.pendingCount', { count: pendingSyncCount })}</span>
          <button
            type="button"
            onClick={() => void triggerSyncNow()}
            className="ml-1 font-semibold text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
          >
            {t('sync.syncNow')}
          </button>
        </>
      )}
    </div>
  );
}
