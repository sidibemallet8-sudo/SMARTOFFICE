import {
  Bell,
  Building2,
  ChevronDown,
  Globe,
  HelpCircle,
  LogOut,
  Menu,
  Moon,
  Search,
  Settings,
  SlidersHorizontal,
  Sun,
  User,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { useNotifications } from '../../contexts/NotificationContext';
import { useTheme } from '../../contexts/ThemeContext';
import { changeAppLanguage } from '../../i18n';
import {
  SUPPORTED_LANGUAGES,
  type SupportedLanguage,
} from '../../i18n/languages';
import { cn } from '../../utils/cn';
import { getVisibleNavItems } from '../navigation/navConfig';
import { PWAInstallButton } from '../ui/PWAInstallButton';

interface HeaderProps {
  onOpenMobileMenu: () => void;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
}

type OpenPopover = 'notifications' | 'quickSettings' | 'profile' | null;

export function Header({
  onOpenMobileMenu,
  sidebarCollapsed,
  onToggleSidebarCollapse,
}: HeaderProps) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const { theme, toggleTheme } = useTheme();
  const {
    session,
    isPreviewMode,
    isSoloMode,
    canSwitchToOrganization,
    switchWorkspaceType,
    scopedData,
    exitWorkspace,
    openOnboarding,
  } = useAuth();
  const { notifications, unreadCount, markAsRead, markAllAsRead } =
    useNotifications();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [openPopover, setOpenPopover] = useState<OpenPopover>(null);

  const headerRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const visibleNavItems = useMemo(
    () => getVisibleNavItems(session.permissions, session.workspaceType),
    [session.permissions, session.workspaceType]
  );

  const currentNav = useMemo(() => {
    return (
      visibleNavItems.find((item) =>
        item.path === '/'
          ? location.pathname === '/'
          : location.pathname.startsWith(item.path)
      ) ?? visibleNavItems[0]
    );
  }, [location.pathname, visibleNavItems]);

  useEffect(() => {
    function handleOutsideClick(event: MouseEvent) {
      if (
        headerRef.current &&
        !headerRef.current.contains(event.target as Node)
      ) {
        setOpenPopover(null);
        setSearchFocused(false);
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key === 'Escape') {
        setOpenPopover(null);
        setSearchFocused(false);
      }
    }

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const spaceMatches = visibleNavItems
      .filter(
        (item) =>
          t(item.labelKey).toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q)
      )
      .map((item) => ({
        id: `nav-${item.id}`,
        title: t(item.labelKey),
        subtitle: item.description,
        category: t('nav.overview'),
        path: item.path,
      }));

    const taskMatches = scopedData.tasks
      .filter((task) => task.title.toLowerCase().includes(q))
      .slice(0, 3)
      .map((task) => ({
        id: task.id,
        title: task.title,
        subtitle: task.projectName ?? t('nav.mobileTasks'),
        category: t('nav.mobileTasks'),
        path: '/work',
      }));

    const docMatches = scopedData.documents
      .filter((d) => d.name.toLowerCase().includes(q))
      .slice(0, 3)
      .map((d) => ({
        id: d.id,
        title: d.name,
        subtitle: d.folderPath,
        category: t('nav.mobileDrive'),
        path: '/drive',
      }));

    return [...spaceMatches, ...taskMatches, ...docMatches].slice(0, 8);
  }, [searchQuery, visibleNavItems, scopedData.tasks, scopedData.documents, t]);

  const togglePopover = (target: OpenPopover) => {
    setOpenPopover((prev) => (prev === target ? null : target));
  };

  const organizationLabel = isSoloMode
    ? t('header.soloBadge')
    : session.organization?.name ??
      (session.organizationId
        ? `Organisation (${session.organizationId})`
        : isPreviewMode
          ? t('header.previewBadge')
          : t('header.orgUnconfigured'));

  const memberDisplayName = session.member
    ? `${session.member.firstName} ${session.member.lastName}`
    : isPreviewMode
      ? t('header.visitor')
      : t('header.account');

  const memberInitials = session.member
    ? `${session.member.firstName[0] ?? ''}${session.member.lastName[0] ?? ''}`.toUpperCase()
    : null;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 flex h-14 sm:h-16 shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label={t('header.openNavigation')}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <div className="hidden xl:block min-w-0">
          <span className="text-sm font-semibold text-slate-900 truncate block dark:text-slate-100">
            {currentNav ? t(currentNav.labelKey) : t('common.brand')}
          </span>
        </div>
      </div>

      {/* Recherche rapide */}
      <div className="relative flex-1 max-w-md">
        <label htmlFor="global-search" className="sr-only">
          {t('header.searchPlaceholder')}
        </label>
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
        <input
          ref={searchInputRef}
          id="global-search"
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => setSearchFocused(true)}
          placeholder={t('header.searchPlaceholder')}
          className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-14 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-blue-500 dark:focus:bg-slate-950"
        />
        <kbd className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] text-slate-400 sm:inline-block dark:border-slate-700 dark:bg-slate-900 dark:text-slate-500">
          Ctrl K
        </kbd>

        {searchFocused && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 top-11 z-40 rounded-lg border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            {searchResults.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                {t('common.none')} (« {searchQuery} »)
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {searchResults.map((result) => (
                  <li key={result.id}>
                    <button
                      type="button"
                      onClick={() => {
                        navigate(result.path);
                        setSearchFocused(false);
                        setSearchQuery('');
                      }}
                      className="flex w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/70 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {result.title}
                        </p>
                        <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                          {result.subtitle}
                        </p>
                      </div>
                      <span className="text-xs font-medium text-blue-700 whitespace-nowrap shrink-0 dark:text-blue-400">
                        {result.category}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Zone droite */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <div className="hidden md:block">
          <PWAInstallButton compact />
        </div>

        <button
          type="button"
          disabled={!canSwitchToOrganization}
          onClick={() => {
            if (canSwitchToOrganization) {
              switchWorkspaceType(
                isSoloMode ? 'organization_workspace' : 'personal_workspace'
              );
            }
          }}
          className={cn(
            'hidden sm:flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-200',
            canSwitchToOrganization &&
              'hover:border-blue-400 cursor-pointer'
          )}
          title={organizationLabel}
        >
          {isSoloMode ? (
            <UserCheck
              className="h-4 w-4 text-emerald-600 shrink-0 dark:text-emerald-400"
              aria-hidden="true"
            />
          ) : (
            <Building2
              className="h-4 w-4 text-blue-700 shrink-0 dark:text-blue-400"
              aria-hidden="true"
            />
          )}
          <span className="max-w-[150px] truncate whitespace-nowrap">
            {organizationLabel}
          </span>
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => togglePopover('notifications')}
            aria-expanded={openPopover === 'notifications'}
            aria-label={`${t('header.notifications')} (${unreadCount})`}
            className="relative flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Bell className="h-[18px] w-[18px]" aria-hidden="true" />
            {unreadCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-blue-700 px-1 font-mono text-[10px] font-semibold text-white tabular-nums dark:bg-blue-500">
                {unreadCount}
              </span>
            )}
          </button>

          {openPopover === 'notifications' && (
            <div className="absolute right-0 top-11 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t('header.notifications')}
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllAsRead}
                    className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
                  >
                    {t('header.markAllRead')}
                  </button>
                )}
              </div>
              {notifications.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t('header.noNotifications')}
                </p>
              ) : (
                <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                  {notifications.map((notif) => (
                    <button
                      key={notif.id}
                      type="button"
                      onClick={() => {
                        markAsRead(notif.id);
                        setOpenPopover(null);
                        navigate(notif.targetPath);
                      }}
                      className={cn(
                        'w-full rounded-md p-2.5 text-left transition-colors cursor-pointer',
                        notif.read
                          ? 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                          : 'bg-blue-50/60 hover:bg-blue-50 dark:bg-blue-950/30 dark:hover:bg-blue-950/50'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                          {notif.category}
                        </span>
                        <span className="text-[11px] text-slate-400 tabular-nums">
                          {notif.timestamp}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {notif.title}
                      </p>
                      <p className="mt-0.5 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">
                        {notif.description}
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Préférences rapides */}
        <div className="relative">
          <button
            type="button"
            onClick={() => togglePopover('quickSettings')}
            aria-expanded={openPopover === 'quickSettings'}
            aria-label={t('header.quickSettings')}
            title={t('header.quickSettings')}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
          >
            <SlidersHorizontal
              className="h-[18px] w-[18px]"
              aria-hidden="true"
            />
          </button>

          {openPopover === 'quickSettings' && (
            <div className="absolute right-0 top-11 z-40 w-72 rounded-lg border border-slate-200 bg-white p-3 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <p className="pb-2 text-xs font-semibold text-slate-900 border-b border-slate-100 dark:text-slate-100 dark:border-slate-800">
                {t('header.quickSettings')}
              </p>
              <div className="mt-2 space-y-1">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    {theme === 'dark' ? (
                      <Sun className="h-4 w-4 text-amber-500" />
                    ) : (
                      <Moon className="h-4 w-4 text-slate-600" />
                    )}
                    <span>{t('header.appearance')}</span>
                  </span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {theme === 'dark' ? t('header.dark') : t('header.light')}
                  </span>
                </button>

                <div className="flex items-center justify-between rounded-md px-2.5 py-2 text-sm text-slate-700 dark:text-slate-200">
                  <span className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-slate-500" />
                    <span>{t('common.language')}</span>
                  </span>
                  <select
                    aria-label={t('common.language')}
                    value={i18n.language}
                    onChange={(e) =>
                      void changeAppLanguage(e.target.value as SupportedLanguage)
                    }
                    className="rounded border border-slate-200 bg-white px-1.5 py-0.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
                  >
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.nativeLabel}
                      </option>
                    ))}
                  </select>
                </div>

                {canSwitchToOrganization && (
                  <button
                    type="button"
                    onClick={() => {
                      switchWorkspaceType(
                        isSoloMode
                          ? 'organization_workspace'
                          : 'personal_workspace'
                      );
                      setOpenPopover(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Building2 className="h-4 w-4 text-slate-500" />
                    <span>
                      {isSoloMode
                        ? t('header.switchToOrg')
                        : t('header.switchToSolo')}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={onToggleSidebarCollapse}
                  className="hidden lg:flex w-full items-center justify-between rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <span>{t('header.sidebar')}</span>
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {sidebarCollapsed
                      ? t('header.compact')
                      : t('header.expanded')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    openOnboarding();
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <HelpCircle className="h-4 w-4 text-slate-500" />
                  <span>{t('header.onboardingGuide')}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    navigate('/settings');
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Settings className="h-4 w-4 text-slate-500" />
                  <span>{t('header.allSettings')}</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={t('header.appearance')}
          className="hidden sm:flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
        >
          {theme === 'dark' ? (
            <Sun className="h-[18px] w-[18px]" aria-hidden="true" />
          ) : (
            <Moon className="h-[18px] w-[18px]" aria-hidden="true" />
          )}
        </button>

        {/* Profil */}
        <div className="relative pl-1">
          <button
            type="button"
            onClick={() => togglePopover('profile')}
            aria-expanded={openPopover === 'profile'}
            aria-label={t('header.myProfile')}
            className="flex h-9 items-center gap-2 rounded-lg px-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-blue-700 text-xs font-semibold text-white dark:bg-blue-600">
              {memberInitials ?? <User className="h-4 w-4" aria-hidden="true" />}
            </span>
            <span className="hidden md:inline text-sm font-medium text-slate-700 whitespace-nowrap dark:text-slate-200">
              {memberDisplayName}
            </span>
            <ChevronDown
              className="h-3.5 w-3.5 text-slate-400 hidden md:inline"
              aria-hidden="true"
            />
          </button>

          {openPopover === 'profile' && (
            <div className="absolute right-0 top-11 z-40 w-64 rounded-lg border border-slate-200 bg-white p-2 shadow-lg dark:border-slate-800 dark:bg-slate-900">
              <div className="border-b border-slate-100 px-2.5 py-2 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {memberDisplayName}
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {isSoloMode
                    ? t('header.soloBadge')
                    : isPreviewMode || session.roleConfigured
                      ? session.permissions.label
                      : t('header.roleUnconfigured')}
                </p>
                {session.member?.email && (
                  <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                    {session.member.email}
                  </p>
                )}
              </div>
              <div className="mt-1 space-y-1">
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    navigate('/settings');
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Settings className="h-4 w-4 text-slate-500" />
                  <span>{t('header.myProfile')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    navigate('/help');
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <HelpCircle className="h-4 w-4 text-slate-500" />
                  <span>{t('header.helpCenter')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    exitWorkspace();
                    navigate('/login');
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-sm text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  <span>
                    {isPreviewMode
                      ? t('common.leavePreview')
                      : t('common.signOut')}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
