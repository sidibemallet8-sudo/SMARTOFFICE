import {
  Activity,
  Database,
  Lock,
  RefreshCw,
  Server,
  Trash2,
  Wifi,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { StatusIndicator, type SemanticTone } from '../../components/ui/StatusIndicator';
import { BACKEND_CONFIG, BACKEND_URL } from '../../config/backend';
import { SERVICES_CONFIG } from '../../config/services';
import { useAuth } from '../../contexts/AuthContext';
import { useBackendHealth } from '../../hooks/useBackendHealth';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';
import { useTechnicalLogs } from '../../hooks/useTechnicalLogs';
import { getCalendarConnectorStatus } from '../../services/api/calendarService';
import { PUBLIC_APP_CONFIG } from '../../services/api/config';
import { getOfficeEditorCapabilities } from '../../services/api/driveContracts';
import { getMeetInfrastructureStatus } from '../../services/api/meetService';
import { getNotificationConnectorStatus } from '../../services/api/notificationService';
import {
  getGoogleOAuthStatus,
  getMicrosoftOAuthStatus,
} from '../../services/api/oauthConnectors';
import type { ApiProbeResult } from '../../types/api';
import { formatTimeIsoToFrench } from '../../utils/formatters';

function renderProbeRow(
  label: string,
  probe: ApiProbeResult | null,
  hasValidConfig: boolean
) {
  let tone: SemanticTone = 'neutral';
  let statusText = 'Non testé';

  if (!hasValidConfig) {
    tone = 'danger';
    statusText = 'Configuration invalide';
  } else if (probe) {
    if (probe.ok) {
      tone = 'success';
      statusText = `Accessible · HTTP ${probe.statusCode} (${probe.latencyMs} ms)`;
    } else {
      tone = 'danger';
      statusText = probe.statusCode
        ? `Inaccessible · HTTP ${probe.statusCode}`
        : 'Inaccessible';
    }
  }

  return (
    <div
      key={label}
      className="flex flex-col gap-2 py-3.5 sm:flex-row sm:items-start sm:justify-between"
    >
      <div className="min-w-0 flex-1">
        <code className="font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
          GET {label}
        </code>
        {probe?.errorMessage && (
          <p className="mt-1 text-xs text-red-600 dark:text-red-400">
            {probe.errorMessage}
          </p>
        )}
        {probe?.ok && probe.data !== null && (
          <pre className="mt-2 overflow-x-auto rounded-md border border-slate-200 bg-slate-50 p-2.5 font-mono text-[11px] text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
            {JSON.stringify(probe.data, null, 2)}
          </pre>
        )}
      </div>
      <div className="shrink-0">
        <StatusIndicator tone={tone} label={statusText} />
      </div>
    </div>
  );
}

/**
 * LIA — Environnement privé de diagnostic et d'administration technique.
 * Strictement inaccessible aux employés ordinaires. Distinct de SMART AI.
 */
export function LiaPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const isOnline = useOnlineStatus();
  const { diagnostics, isLoading, checkBackend } = useBackendHealth(false);
  const { logs, clearLogs } = useTechnicalLogs();

  if (!session.permissions.canAccessLia) {
    return (
      <Card padding="lg">
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="Accès restreint — Environnement technique LIA"
          description="Cet espace de supervision et de diagnostic est réservé à l’administration technique."
          actionLabel="Retour à la Vue générale"
          onAction={() => navigate('/')}
        />
      </Card>
    );
  }

  const officeIntegrations = getOfficeEditorCapabilities();
  const googleOAuth = getGoogleOAuthStatus();
  const microsoftOAuth = getMicrosoftOAuthStatus();
  const calendarStatus = getCalendarConnectorStatus();
  const meetStatus = getMeetInfrastructureStatus();
  const notificationStatus = getNotificationConnectorStatus();
  const swSupported =
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator;

  const serverAccessible = Boolean(
    diagnostics.root?.ok && diagnostics.health?.ok
  );
  const dbAccessible = Boolean(
    diagnostics.database?.ok && diagnostics.database.data?.status === 'ok'
  );

  const serverBadge: { tone: SemanticTone; label: string } = (() => {
    if (diagnostics.overallStatus === 'loading') {
      return { tone: 'info', label: 'Vérification en cours...' };
    }
    if (diagnostics.overallStatus === 'idle') {
      return { tone: 'neutral', label: 'En attente de test' };
    }
    if (!BACKEND_CONFIG.isValid) {
      return { tone: 'danger', label: 'URL backend invalide' };
    }
    if (serverAccessible && dbAccessible) {
      return { tone: 'success', label: 'Serveur et base accessibles' };
    }
    if (serverAccessible) {
      return { tone: 'warning', label: 'Serveur accessible · Base inaccessible' };
    }
    return { tone: 'danger', label: 'Serveur inaccessible' };
  })();

  return (
    <div className="space-y-6">
      <PageHeader
        title="LIA · Supervision technique"
        subtitle="Diagnostic applicatif en temps réel sur les endpoints officiels FastAPI et PostgreSQL (distinct de SMART AI)."
        actions={
          <StatusIndicator tone={serverBadge.tone} label={serverBadge.label} />
        }
      />

      {/* Diagnostic réel des endpoints */}
      <Card padding="md">
        <CardHeader
          title="Diagnostic Backend FastAPI & Base de données"
          subtitle="Utilise exclusivement la variable publique VITE_API_BASE_URL"
          action={
            <Button
              isLoading={isLoading}
              size="sm"
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              onClick={() => void checkBackend()}
            >
              Tester la connexion
            </Button>
          }
        />

        <div className="mt-4 space-y-4">
          {/* Synthèse d'état réelle */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                URL configurée (VITE_API_BASE_URL)
              </p>
              <p className="mt-1 break-all font-mono text-xs font-semibold text-slate-900 dark:text-white">
                {SERVICES_CONFIG.api.url || BACKEND_URL || '(vide)'}
              </p>
              {BACKEND_CONFIG.isLocalTemporary && (
                <p className="mt-1 text-[11px] text-amber-700 dark:text-amber-400">
                  Valeur locale provisoire en attente de l’URL HTTPS.
                </p>
              )}
              {BACKEND_CONFIG.validationError && (
                <p className="mt-1 text-[11px] text-red-600 dark:text-red-400">
                  {BACKEND_CONFIG.validationError}
                </p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Server className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Serveur API (GET / & /health)</span>
              </div>
              <div className="mt-2">
                {diagnostics.overallStatus === 'idle' ? (
                  <StatusIndicator tone="neutral" label="Non testé" />
                ) : diagnostics.overallStatus === 'loading' ? (
                  <StatusIndicator tone="info" label="Test en cours..." />
                ) : serverAccessible ? (
                  <StatusIndicator tone="success" label="Serveur accessible" />
                ) : (
                  <StatusIndicator tone="danger" label="Serveur inaccessible" />
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Base de données (/health/database)</span>
              </div>
              <div className="mt-2">
                {diagnostics.overallStatus === 'idle' ? (
                  <StatusIndicator tone="neutral" label="Non testée" />
                ) : diagnostics.overallStatus === 'loading' ? (
                  <StatusIndicator tone="info" label="Test en cours..." />
                ) : dbAccessible ? (
                  <StatusIndicator
                    tone="success"
                    label="Base de données accessible"
                  />
                ) : (
                  <StatusIndicator
                    tone="danger"
                    label="Base de données inaccessible"
                  />
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              Environnement :{' '}
              <code className="font-mono">{PUBLIC_APP_CONFIG.appEnv}</code>
            </span>
            <span className="tabular-nums">
              Heure du dernier test :{' '}
              {diagnostics.lastCheckedAt
                ? formatTimeIsoToFrench(diagnostics.lastCheckedAt)
                : 'Aucun test exécuté'}
            </span>
          </div>

          <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
            {renderProbeRow('/', diagnostics.root, BACKEND_CONFIG.isValid)}
            {renderProbeRow(
              '/health',
              diagnostics.health,
              BACKEND_CONFIG.isValid
            )}
            {renderProbeRow(
              '/health/database',
              diagnostics.database,
              BACKEND_CONFIG.isValid
            )}
          </div>
        </div>
      </Card>

      {/* Suivi des intégrations & capacités client */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-6">
          <CardHeader
            title="Suivi des intégrations"
            subtitle="État des modules externes et capacités navigateur"
          />
          <div className="mt-4 divide-y divide-slate-100 text-xs dark:divide-slate-800">
            <div className="flex items-center justify-between py-2.5">
              <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                <Wifi className="h-4 w-4 text-slate-400" />
                Connectivité navigateur
              </span>
              <StatusIndicator
                tone={isOnline ? 'success' : 'warning'}
                label={isOnline ? 'En ligne' : 'Hors ligne'}
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="inline-flex items-center gap-2 font-medium text-slate-700 dark:text-slate-200">
                <Activity className="h-4 w-4 text-slate-400" />
                Service Worker (PWA)
              </span>
              <StatusIndicator
                tone={swSupported ? 'success' : 'neutral'}
                label={swSupported ? 'Supporté' : 'Non supporté'}
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Google OAuth (VITE_GOOGLE_OAUTH_CLIENT_ID)
              </span>
              <StatusIndicator
                tone={
                  googleOAuth.readyForAuthLaunch
                    ? 'success'
                    : googleOAuth.clientIdConfigured
                      ? 'warning'
                      : 'neutral'
                }
                label={
                  googleOAuth.readyForAuthLaunch
                    ? 'Prêt'
                    : googleOAuth.clientIdConfigured
                      ? 'Origine / API requise'
                      : 'Client ID vide'
                }
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Microsoft OAuth (Tenant : {microsoftOAuth.tenantId})
              </span>
              <StatusIndicator
                tone={
                  microsoftOAuth.readyForAuthLaunch
                    ? 'success'
                    : microsoftOAuth.clientIdConfigured
                      ? 'warning'
                      : 'neutral'
                }
                label={
                  microsoftOAuth.readyForAuthLaunch
                    ? 'Prêt'
                    : microsoftOAuth.clientIdConfigured
                      ? 'Origine / API requise'
                      : 'En attente Client ID'
                }
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                SMART CALENDAR (Local + Google Sync)
              </span>
              <StatusIndicator
                tone={calendarStatus.googleSyncReady ? 'success' : 'warning'}
                label={
                  calendarStatus.googleSyncReady
                    ? 'Local + Google prêts'
                    : 'Local prêt · Sync en attente'
                }
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                SMART MEET Dual (LiveKit / Google Meet)
              </span>
              <StatusIndicator
                tone={
                  meetStatus.dualMode.livekitReady &&
                  meetStatus.livekitSdkInstalled
                    ? 'success'
                    : 'warning'
                }
                label={
                  meetStatus.dualMode.livekitReady &&
                  meetStatus.livekitSdkInstalled
                    ? 'SFU actif'
                    : 'Studio local · SFU/OAuth en attente'
                }
              />
            </div>
            <div className="flex items-center justify-between py-2.5">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Notifications (REST API + WebSocket)
              </span>
              <StatusIndicator
                tone={
                  notificationStatus.apiConfigured &&
                  notificationStatus.wsConfigured
                    ? 'success'
                    : notificationStatus.apiConfigured
                      ? 'warning'
                      : 'neutral'
                }
                label={
                  notificationStatus.apiConfigured &&
                  notificationStatus.wsConfigured
                    ? `API + ${notificationStatus.wsProtocol.toUpperCase()} prêts`
                    : notificationStatus.apiConfigured
                      ? 'API prête · WS vide'
                      : 'Non configuré'
                }
              />
            </div>
            {officeIntegrations.map((item) => (
              <div
                key={item.provider}
                className="flex items-center justify-between py-2.5"
              >
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {item.label} ({item.protocol})
                </span>
                <StatusIndicator
                  tone={
                    item.configured
                      ? 'success'
                      : item.choiceRetained
                        ? 'warning'
                        : 'neutral'
                  }
                  label={
                    item.configured
                      ? 'Configuré'
                      : item.choiceRetained
                        ? 'Choix retenu · En attente'
                        : 'Non activé'
                  }
                />
              </div>
            ))}
          </div>
        </Card>

        {/* Journal technique */}
        <Card padding="md" className="lg:col-span-6">
          <CardHeader
            title="Journal des événements techniques"
            subtitle="Historique local des requêtes, sondes et erreurs (sans secrets)"
            action={
              logs.length > 0 ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={clearLogs}
                  leftIcon={<Trash2 className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  Vider
                </Button>
              ) : undefined
            }
          />
          <div className="mt-4 max-h-64 overflow-y-auto">
            {logs.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucun événement technique enregistré sur cette session.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 font-mono text-[11px] dark:divide-slate-800">
                {logs.map((entry) => (
                  <li key={entry.id} className="py-2">
                    <div className="flex items-center justify-between gap-2 text-slate-400">
                      <span>
                        [{entry.level.toUpperCase()}] {entry.source}
                      </span>
                      <span className="tabular-nums">
                        {formatTimeIsoToFrench(entry.timestamp)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                      {entry.message}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
