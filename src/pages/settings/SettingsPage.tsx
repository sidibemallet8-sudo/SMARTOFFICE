import {
  Building2,
  Check,
  CloudOff,
  Laptop,
  Lock,
  LogOut,
  Monitor,
  Moon,
  Palette,
  PlayCircle,
  RefreshCw,
  Sliders,
  Sun,
  Trash2,
  User,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { PWAInstallButton } from '../../components/ui/PWAInstallButton';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';
import {
  ACCENT_PALETTE,
  FONT_FAMILY_OPTIONS,
  useTheme,
  type AccentColorId,
  type DisplayDensityOption,
  type FontFamilyOption,
  type FontSizeOption,
} from '../../contexts/ThemeContext';
import { changeAppLanguage } from '../../i18n';
import { SUPPORTED_LANGUAGES, type SupportedLanguage } from '../../i18n/languages';
import { cn } from '../../utils/cn';

type SettingsTab =
  | 'profile'
  | 'security'
  | 'appearance'
  | 'sync'
  | 'organization';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { appearance, setTheme, updateAppearance } = useTheme();
  const {
    session,
    isPreviewMode,
    isSoloMode,
    exitWorkspace,
    openOnboarding,
    syncState,
    pendingSyncCount,
    lastSyncedAt,
    syncLastError,
    triggerSyncNow,
    purgeCurrentUserLocalCache,
  } = useAuth();

  const canManageOrg = session.permissions.canManageOrganizationSettings;
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');

  const [prefSavedMsg, setPrefSavedMsg] = useState<string | null>(null);
  const [purgeNotice, setPurgeNotice] = useState<string | null>(null);

  // Sécurité : formulaire de changement de mot de passe
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdFeedback, setPwdFeedback] = useState<string | null>(null);

  const currentLang = (i18n.resolvedLanguage ?? i18n.language ?? 'fr') as SupportedLanguage;

  const tabs: Array<{ id: SettingsTab; label: string; visible: boolean }> = [
    { id: 'profile', label: t('settings.tabProfile'), visible: true },
    { id: 'security', label: t('settings.tabSecurity'), visible: true },
    { id: 'appearance', label: t('settings.tabAppearance'), visible: true },
    { id: 'sync', label: t('settings.tabSync'), visible: true },
    {
      id: 'organization',
      label: t('settings.tabOrganization'),
      visible: canManageOrg && !isSoloMode,
    },
  ];

  const handlePasswordSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (
      !currentPwd ||
      newPwd.length < 12 ||
      newPwd.length > 128 ||
      newPwd !== confirmPwd
    ) {
      setPwdFeedback(
        'Vérifiez votre mot de passe actuel et saisissez un nouveau mot de passe de 12 à 128 caractères confirmé à l’identique.'
      );
      return;
    }
    setPwdFeedback(
      'La modification du mot de passe nécessite une API serveur dédiée qui n’est pas encore exposée.'
    );
  };

  const handleLanguageChange = (code: SupportedLanguage) => {
    void changeAppLanguage(code, true);
    setPrefSavedMsg(t('settings.savedNotice'));
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('settings.title')}
        subtitle={t('settings.subtitle')}
      />

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-800">
        {tabs
          .filter((tab) => tab.visible)
          .map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={cn(
                'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
                activeTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              )}
            >
              {tab.label}
            </button>
          ))}
      </div>

      {/* A. MON PROFIL */}
      {activeTab === 'profile' && (
        <Card padding="md">
          <CardHeader
            title={t('settings.tabProfile')}
            subtitle="Informations personnelles et mode d’espace actif"
          />
          {!session.member ? (
            <div className="mt-4">
              <EmptyState
                icon={<User className="h-5 w-5" />}
                title="Aucun profil utilisateur connecté"
                description="En mode prévisualisation, aucune donnée personnelle n’est créée ni enregistrée. Connectez-vous ou inscrivez-vous pour afficher votre profil."
                actionLabel="Accéder à la connexion"
                onAction={() => {
                  exitWorkspace();
                  navigate('/login');
                }}
              />
            </div>
          ) : (
            <dl className="mt-5 grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Nom complet
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-white">
                  {session.member.firstName} {session.member.lastName}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  E-mail
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-white">
                  {session.member.email}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Espace actif
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-white">
                  {isSoloMode
                    ? 'Mode Solo (Espace personnel)'
                    : session.organization?.name ??
                      (session.organizationId
                        ? `Organisation (${session.organizationId})`
                        : 'Non configurée')}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">
                  Rôle attribué
                </dt>
                <dd className="mt-1 font-medium text-slate-900 dark:text-white">
                  {session.roleConfigured
                    ? session.permissions.label
                    : isSoloMode
                      ? 'Propriétaire de votre espace personnel'
                      : 'Non configuré par le serveur'}
                </dd>
              </div>
            </dl>
          )}
        </Card>
      )}

      {/* B. SÉCURITÉ & APPAREIL */}
      {activeTab === 'security' && (
        <div className="space-y-4">
          <Card padding="md">
            <CardHeader
              title="Mot de passe"
              subtitle="Renouvellement de votre mot de passe personnel (jamais stocké en clair côté navigateur)"
            />
            <form
              onSubmit={handlePasswordSubmit}
              className="mt-4 max-w-md space-y-3.5"
            >
              <Input
                label="Mot de passe actuel"
                type="password"
                value={currentPwd}
                onChange={(e) => setCurrentPwd(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              />
              <Input
                label="Nouveau mot de passe (12 à 128 caractères)"
                type="password"
                value={newPwd}
                onChange={(e) => setNewPwd(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              />
              <Input
                label="Confirmer le nouveau mot de passe"
                type="password"
                value={confirmPwd}
                onChange={(e) => setConfirmPwd(e.target.value)}
                leftIcon={<Lock className="h-4 w-4" aria-hidden="true" />}
              />
              {pwdFeedback && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {pwdFeedback}
                </p>
              )}
              <Button type="submit" size="sm">
                Mettre à jour le mot de passe
              </Button>
            </form>
          </Card>

          <Card padding="md">
            <CardHeader
              title="Session sur cet appareil"
              subtitle="Aucune mémorisation de mot de passe en clair ; uniquement jeton de session"
              action={
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    exitWorkspace();
                    navigate('/login');
                  }}
                  leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {isPreviewMode ? t('common.leavePreview') : t('common.signOut')}
                </Button>
              }
            />
            <div className="mt-4 flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs dark:border-slate-800 dark:bg-slate-950">
              <Laptop className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  Navigateur / Appareil actuel
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  {typeof navigator !== 'undefined'
                    ? navigator.platform || 'Appareil web'
                    : 'Appareil web'}{' '}
                  · Session JWT cloisonnée par utilisateur
                </p>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* C. APPARENCE & LANGUE (7 langues + thème système + accents + police + taille + densité) */}
      {activeTab === 'appearance' && (
        <div className="space-y-4">
          <Card padding="md">
            <CardHeader
              title={t('settings.tabAppearance')}
              subtitle="Personnalisation visuelle complète appliquée immédiatement à toute l’interface"
            />
            <div className="mt-5 space-y-6">
              {/* Thème */}
              <div>
                <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t('settings.themeLabel')}
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant={appearance.themeMode === 'light' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setTheme('light');
                      setPrefSavedMsg(t('settings.savedNotice'));
                    }}
                    leftIcon={<Sun className="h-4 w-4" aria-hidden="true" />}
                  >
                    {t('settings.themeLight')}
                  </Button>
                  <Button
                    variant={appearance.themeMode === 'dark' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setTheme('dark');
                      setPrefSavedMsg(t('settings.savedNotice'));
                    }}
                    leftIcon={<Moon className="h-4 w-4" aria-hidden="true" />}
                  >
                    {t('settings.themeDark')}
                  </Button>
                  <Button
                    variant={appearance.themeMode === 'system' ? 'primary' : 'secondary'}
                    size="sm"
                    onClick={() => {
                      setTheme('system');
                      setPrefSavedMsg(t('settings.savedNotice'));
                    }}
                    leftIcon={<Monitor className="h-4 w-4" aria-hidden="true" />}
                  >
                    {t('settings.themeSystem')}
                  </Button>
                </div>
              </div>

              {/* Couleur d'accentuation */}
              <div>
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  <Palette className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('settings.accentLabel')}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  {(Object.keys(ACCENT_PALETTE) as AccentColorId[]).map((id) => {
                    const entry = ACCENT_PALETTE[id];
                    const selected = appearance.accentColor === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => {
                          updateAppearance({ accentColor: id });
                          setPrefSavedMsg(t('settings.savedNotice'));
                        }}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors',
                          selected
                            ? 'border-slate-900 bg-slate-100 text-slate-900 dark:border-white dark:bg-slate-800 dark:text-white'
                            : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800/50'
                        )}
                      >
                        <span
                          className="h-3.5 w-3.5 rounded-full"
                          style={{ backgroundColor: entry.hex }}
                        />
                        <span>{entry.label}</span>
                        {selected && <Check className="h-3 w-3" aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Police, taille et densité */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="pref-font"
                    className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    {t('settings.fontFamilyLabel')}
                  </label>
                  <select
                    id="pref-font"
                    value={appearance.fontFamily}
                    onChange={(e) => {
                      updateAppearance({
                        fontFamily: e.target.value as FontFamilyOption,
                      });
                      setPrefSavedMsg(t('settings.savedNotice'));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  >
                    {FONT_FAMILY_OPTIONS.map((font) => (
                      <option key={font} value={font}>
                        {font}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pref-size"
                    className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    {t('settings.fontSizeLabel')}
                  </label>
                  <select
                    id="pref-size"
                    value={appearance.fontSize}
                    onChange={(e) => {
                      updateAppearance({
                        fontSize: e.target.value as FontSizeOption,
                      });
                      setPrefSavedMsg(t('settings.savedNotice'));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="sm">Compacte (92%)</option>
                    <option value="md">Standard (100%)</option>
                    <option value="lg">Grande lecture (108%)</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="pref-density"
                    className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                  >
                    {t('settings.densityLabel')}
                  </label>
                  <select
                    id="pref-density"
                    value={appearance.density}
                    onChange={(e) => {
                      updateAppearance({
                        density: e.target.value as DisplayDensityOption,
                      });
                      setPrefSavedMsg(t('settings.savedNotice'));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  >
                    <option value="compact">{t('settings.densityCompact')}</option>
                    <option value="comfortable">
                      {t('settings.densityComfortable')}
                    </option>
                    <option value="spacious">{t('settings.densitySpacious')}</option>
                  </select>
                </div>
              </div>

              {/* Langue 7 langues */}
              <div className="max-w-sm">
                <label
                  htmlFor="pref-lang"
                  className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  {t('settings.languageLabel')}
                </label>
                <select
                  id="pref-lang"
                  value={currentLang}
                  onChange={(e) =>
                    handleLanguageChange(e.target.value as SupportedLanguage)
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code}>
                      {lang.nativeLabel} ({lang.englishName})
                    </option>
                  ))}
                </select>
                {currentLang === 'ar' && (
                  <p className="mt-1.5 text-[11px] font-medium text-blue-700 dark:text-blue-400">
                    {t('settings.rtlActiveNotice')}
                  </p>
                )}
              </div>

              {prefSavedMsg && (
                <p className="text-xs text-emerald-700 dark:text-emerald-400">
                  {prefSavedMsg}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={openOnboarding}
                  leftIcon={
                    <PlayCircle className="h-4 w-4" aria-hidden="true" />
                  }
                >
                  Relancer le tutoriel de prise en main
                </Button>
                <PWAInstallButton />
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* D. HORS LIGNE & SYNCHRONISATION */}
      {activeTab === 'sync' && (
        <div className="space-y-4">
          <Card padding="md">
            <CardHeader
              title={t('settings.tabSync')}
              subtitle="Stockage local IndexedDB cloisonné par utilisateur et file d’attente incrémentale"
              action={
                <StatusIndicator
                  tone={
                    syncState === 'synced' || syncState === 'online'
                      ? 'success'
                      : syncState === 'offline' || syncState === 'sync_error'
                        ? 'warning'
                        : 'info'
                  }
                  label={t(`sync.${syncState}`)}
                />
              }
            />

            <div className="mt-4 space-y-4 text-xs">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">
                    File de synchronisation
                  </p>
                  <p className="mt-1 text-base font-semibold text-slate-900 dark:text-white tabular-nums">
                    {pendingSyncCount}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">
                    Dernière synchronisation serveur
                  </p>
                  <p className="mt-1 font-medium text-slate-900 dark:text-white">
                    {lastSyncedAt ?? 'Non synchronisé avec le serveur'}
                  </p>
                </div>
                <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                  <p className="text-slate-500 dark:text-slate-400">
                    Cloisonnement local
                  </p>
                  <p className="mt-1 font-medium text-slate-900 dark:text-white">
                    {session.member?.id ?? 'Session anonyme'}
                  </p>
                </div>
              </div>

              {syncLastError && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                  <CloudOff className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{syncLastError}</span>
                </div>
              )}

              {purgeNotice && (
                <p className="text-emerald-700 dark:text-emerald-400">
                  {purgeNotice}
                </p>
              )}

              <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <Button
                  size="sm"
                  onClick={() => void triggerSyncNow()}
                  leftIcon={
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  }
                >
                  {t('sync.syncNow')}
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => {
                    void purgeCurrentUserLocalCache().then(() => {
                      setPurgeNotice(t('settings.purgeLocalDone'));
                    });
                  }}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {t('settings.purgeLocalData')}
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* E. ORGANISATION */}
      {activeTab === 'organization' && canManageOrg && !isSoloMode && (
        <Card padding="md">
          <CardHeader
            title="Paramètres de l’organisation"
            subtitle="Identité, membres, invitations, rôles et règles de l’espace de travail"
          />
          <div className="mt-4">
            {!session.organization && !session.organizationId ? (
              <EmptyState
                icon={<Building2 className="h-5 w-5" />}
                title="Aucune organisation active"
                description="Créez une organisation ou connectez-vous à votre espace pour configurer l’identité visuelle, les membres, les codes d’invitation et la matrice des rôles."
                actionLabel="Gérer les rôles dans SMART GUARD"
                onAction={() => navigate('/guard')}
              />
            ) : (
              <div className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300">
                <Sliders className="h-4 w-4 text-blue-700" />
                <span>
                  {session.organization?.name ??
                    `Organisation (${session.organizationId})`}
                </span>
              </div>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
