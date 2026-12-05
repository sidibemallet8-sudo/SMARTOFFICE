import { PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../utils/cn';
import { getVisibleNavItems } from '../navigation/navConfig';
import { Logo } from '../ui/Logo';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const { t } = useTranslation();
  const { session } = useAuth();
  const visibleItems = getVisibleNavItems(
    session.permissions,
    session.workspaceType
  );

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        onCloseMobile();
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const mainItems = visibleItems.filter(
    (item) => item.group === 'core' || item.group === 'modules'
  );
  const supportAndSystem = visibleItems.filter(
    (item) =>
      item.group === 'support' ||
      item.group === 'system' ||
      item.group === 'technical'
  );

  const renderNavLink = (
    item: (typeof visibleItems)[number],
    isMobileDrawer: boolean
  ) => {
    const Icon = item.icon;
    const showLabel = isMobileDrawer || !collapsed;
    const label = t(item.labelKey);

    return (
      <NavLink
        key={item.id}
        to={item.path}
        end={item.path === '/'}
        onClick={() => {
          if (isMobileDrawer) onCloseMobile();
        }}
        title={!showLabel ? label : undefined}
        className={({ isActive }) =>
          cn(
            'group flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600',
            !showLabel && 'justify-center px-0',
            isActive
              ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
          )
        }
      >
        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        {showLabel && (
          <span className="truncate whitespace-nowrap">{label}</span>
        )}
      </NavLink>
    );
  };

  return (
    <>
      <aside
        aria-label="Navigation principale"
        className={cn(
          'hidden lg:flex lg:flex-col lg:shrink-0 border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 transition-[width] duration-200',
          collapsed ? 'lg:w-[72px]' : 'lg:w-[252px]'
        )}
      >
        <div
          className={cn(
            'flex h-16 items-center border-b border-slate-200 px-4 dark:border-slate-800',
            collapsed ? 'justify-center' : 'justify-between'
          )}
        >
          <NavLink
            to="/"
            aria-label="SMARTOFFICE"
            className="focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 rounded-md"
          >
            <Logo compact={collapsed} />
          </NavLink>
          {!collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={t('header.compact')}
              className="flex h-8 w-8 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            >
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {mainItems.map((item) => renderNavLink(item, false))}
        </nav>

        <div className="border-t border-slate-200 px-3 py-3 space-y-1 dark:border-slate-800">
          {supportAndSystem.map((item) => renderNavLink(item, false))}
          {collapsed && (
            <button
              type="button"
              onClick={onToggleCollapse}
              aria-label={t('header.expanded')}
              className="flex h-10 w-full items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 cursor-pointer"
            >
              <PanelLeftOpen className="h-[18px] w-[18px]" aria-hidden="true" />
            </button>
          )}
        </div>
      </aside>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={t('header.openNavigation')}
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside
            aria-label={t('header.openNavigation')}
            className="relative z-10 flex w-[272px] max-w-[85vw] flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex h-14 items-center justify-between border-b border-slate-200 px-4 dark:border-slate-800">
              <Logo />
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label={t('common.close')}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
              {mainItems.map((item) => renderNavLink(item, true))}
            </nav>
            <div className="border-t border-slate-200 px-3 py-3 space-y-1 dark:border-slate-800">
              {supportAndSystem.map((item) => renderNavLink(item, true))}
            </div>
          </aside>
        </div>
      )}
    </>
  );
}
