import {
  CheckSquare,
  HardDrive,
  LayoutDashboard,
  User,
  Wrench,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { cn } from '../../utils/cn';

const MOBILE_SHORTCUTS = [
  { labelKey: 'nav.mobileHome', path: '/', icon: LayoutDashboard },
  { labelKey: 'nav.mobileTasks', path: '/work', icon: CheckSquare },
  { labelKey: 'nav.mobileDrive', path: '/drive', icon: HardDrive },
  { labelKey: 'nav.mobileTools', path: '/tools', icon: Wrench },
  { labelKey: 'nav.mobileProfile', path: '/settings', icon: User },
] as const;

/**
 * Barre de navigation mobile dédiée (hauteur 56px, conforme au plafond < 15% sticky).
 * Privilégie les usages mobiles quotidiens : accueil, tâches, documents, outils, profil.
 */
export function MobileBottomNav() {
  const { t } = useTranslation();

  return (
    <nav
      aria-label="Raccourcis mobiles"
      className="fixed bottom-0 left-0 right-0 z-30 flex h-14 items-center justify-around border-t border-slate-200 bg-white/95 backdrop-blur-xs md:hidden dark:border-slate-800 dark:bg-slate-900/95"
    >
      {MOBILE_SHORTCUTS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            end={item.path === '/'}
            className={({ isActive }) =>
              cn(
                'flex min-h-[44px] flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors',
                isActive
                  ? 'text-blue-700 dark:text-blue-400'
                  : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
              )
            }
          >
            <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
            <span className="truncate">{t(item.labelKey)}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
