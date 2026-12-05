import { Building2, HelpCircle, UserCheck } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DirectorDashboard } from '../../components/dashboard/DirectorDashboard';
import { EmployeeDashboard } from '../../components/dashboard/EmployeeDashboard';
import { ManagerDashboard } from '../../components/dashboard/ManagerDashboard';
import { PersonalDashboard } from '../../components/dashboard/PersonalDashboard';
import { Button } from '../../components/ui/Button';
import { useAuth } from '../../contexts/AuthContext';
import { formatLocalizedDate } from '../../utils/formatters';

export function DashboardPage() {
  const { t, i18n } = useTranslation();
  const {
    session,
    isPreviewMode,
    isSoloMode,
    canSwitchToOrganization,
    switchWorkspaceType,
    openOnboarding,
  } = useAuth();
  const perspective = session.permissions.dashboardPerspective;

  const todayFormatted = formatLocalizedDate(new Date(), i18n.language);
  const firstName = session.member?.firstName;

  const contextLabel = isSoloMode
    ? t('header.soloBadge')
    : session.organization?.name ??
      (session.organizationId
        ? `Organisation (${session.organizationId})`
        : isPreviewMode
          ? t('header.previewBadge')
          : t('header.orgUnconfigured'));

  const subtitleByPerspective = isSoloMode
    ? t('dashboard.soloSubtitle')
    : {
        director: t('dashboard.directorSubtitle'),
        manager: t('dashboard.managerSubtitle'),
        employee: t('dashboard.employeeSubtitle'),
      }[perspective];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 capitalize dark:text-slate-400">
            {todayFormatted} · {contextLabel}
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {firstName
              ? t('dashboard.greeting', { name: firstName })
              : t('dashboard.overviewTitle')}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            {subtitleByPerspective}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canSwitchToOrganization && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                switchWorkspaceType(
                  isSoloMode ? 'organization_workspace' : 'personal_workspace'
                )
              }
              leftIcon={
                isSoloMode ? (
                  <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                )
              }
            >
              {isSoloMode
                ? t('dashboard.switchToOrgBtn')
                : t('dashboard.switchToSoloBtn')}
            </Button>
          )}

          <Button
            variant="secondary"
            size="sm"
            onClick={openOnboarding}
            leftIcon={<HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            {t('header.onboardingGuide')}
          </Button>
        </div>
      </div>

      {isSoloMode ? (
        <PersonalDashboard />
      ) : (
        <>
          {perspective === 'director' && <DirectorDashboard />}
          {perspective === 'manager' && <ManagerDashboard />}
          {perspective === 'employee' && <EmployeeDashboard />}
        </>
      )}
    </div>
  );
}
