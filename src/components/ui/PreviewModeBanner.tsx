import { Eye, LogIn } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import type { UserRole } from '../../types/roles';
import { cn } from '../../utils/cn';

const PREVIEW_ROLES: Array<{ role: UserRole; shortLabel: string }> = [
  { role: 'director', shortLabel: 'Directeur' },
  { role: 'manager', shortLabel: 'Responsable' },
  { role: 'employee', shortLabel: 'Employé' },
  { role: 'admin', shortLabel: 'Admin' },
];

export function PreviewModeBanner() {
  const navigate = useNavigate();
  const { isPreviewMode, session, setPreviewRole, exitWorkspace } = useAuth();

  if (!isPreviewMode) {
    return null;
  }

  return (
    <div
      role="region"
      aria-label="Mode prévisualisation"
      className="border-b border-blue-200 bg-blue-50/80 px-4 py-2 text-xs text-slate-700 sm:px-6 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-slate-200"
    >
      <div className="mx-auto flex max-w-7xl flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-2">
          <Eye
            className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400"
            aria-hidden="true"
          />
          <p className="leading-snug">
            <strong className="font-semibold text-slate-900 dark:text-white">
              Mode prévisualisation
            </strong>{' '}
            <span aria-hidden="true">·</span> Exploration de l’interface sans
            compte ni enregistrement de données.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <span className="text-slate-500 dark:text-slate-400">
              Vue rôle :
            </span>
            <div className="inline-flex items-center gap-0.5 rounded-md border border-blue-200 bg-white p-0.5 dark:border-blue-900 dark:bg-slate-900">
              {PREVIEW_ROLES.map((item) => {
                const active = session.activeRole === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => setPreviewRole(item.role)}
                    className={cn(
                      'rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer',
                      active
                        ? 'bg-blue-700 text-white dark:bg-blue-600'
                        : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                    )}
                  >
                    {item.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              exitWorkspace();
              navigate('/login');
            }}
            className="inline-flex items-center gap-1.5 font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 dark:text-blue-400 cursor-pointer"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Accès compte</span>
          </button>
        </div>
      </div>
    </div>
  );
}
