import {
  Bot,
  Building2,
  Calendar,
  CheckCircle2,
  Cloud,
  ExternalLink,
  FileSignature,
  FolderKanban,
  HardDrive,
  Mail,
  Settings2,
  Search,
  Star,
  Video,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';
import { getCalendarConnectorStatus } from '../../services/api/calendarService';
import { getOfficeEditorCapabilities } from '../../services/api/driveContracts';
import { getMailConnectorReadiness } from '../../services/api/mailService';
import { getMeetInfrastructureStatus } from '../../services/api/meetService';
import type {
  SmartToolDefinition,
  ToolAvailabilityStatus,
  ToolCategory,
} from '../../types/tools';
import { cn } from '../../utils/cn';

const CATEGORY_ORDER: Array<{ id: 'all' | ToolCategory; labelKey: string }> = [
  { id: 'all', labelKey: 'tools.allCategories' },
  { id: 'communication', labelKey: 'tools.categoryCommunication' },
  { id: 'productivity', labelKey: 'tools.categoryProductivity' },
  { id: 'documents', labelKey: 'tools.categoryDocuments' },
  { id: 'ai_automation', labelKey: 'tools.categoryAi' },
  { id: 'connectors', labelKey: 'tools.categoryConnectors' },
];

const TOOL_DESCRIPTIONS: Record<
  string,
  {
    summary: string;
    configDetail: string;
    envVars: string[];
    backendNote: string;
  }
> = {
  'smart-meet': {
    summary:
      'SMART MEET Dual : visioconférence intégrée (LiveKit SFU) ou création/liaison de sessions Google Meet externes via OAuth 2.0.',
    configDetail:
      'Le studio caméra/micro/partage d’écran fonctionne localement dans le navigateur. LiveKit multi-participants requiert livekit-client + VITE_MEET_WS_URL + backend FastAPI /token ; Google Meet externe requiert VITE_GOOGLE_OAUTH_CLIENT_ID et backend FastAPI.',
    envVars: [
      'VITE_MEET_SFU_PROVIDER',
      'VITE_MEET_WS_URL',
      'VITE_MEET_API_URL',
      'VITE_GOOGLE_OAUTH_CLIENT_ID',
    ],
    backendNote:
      'Routes prévues : POST/GET /organizations/{org_id}/meet/rooms, /me/meet/rooms, .../google-meet, .../token et .../access-requests.',
  },
  'smart-calendar': {
    summary:
      'Agenda professionnel local (IndexedDB Mode Solo + export .ics) et synchronisation Google Calendar via OAuth 2.0.',
    configDetail:
      'Les événements locaux fonctionnent hors ligne en Mode Solo avec export .ics immédiat. La synchronisation bidirectionnelle Google Calendar nécessite VITE_GOOGLE_OAUTH_CLIENT_ID, une origine HTTPS et les routes /me/calendar/* sur FastAPI.',
    envVars: ['VITE_GOOGLE_OAUTH_CLIENT_ID', 'VITE_API_BASE_URL'],
    backendNote:
      'Routes prévues : GET/POST /me/calendar/events, /organizations/{org_id}/calendar/events, POST /me/calendar/oauth/google/start et POST /me/calendar/google/sync.',
  },
  'smart-mail': {
    summary:
      'Boîte unifiée Gmail (Google Workspace) et Microsoft Outlook / 365 exclusivement via OAuth 2.0 sans stockage de mot de passe.',
    configDetail:
      'Chaque utilisateur autorise son compte Gmail ou Outlook via flux OAuth 2.0 sécurisé. Les jetons OAuth doivent être échangés et rafraîchis côté serveur.',
    envVars: ['VITE_GOOGLE_OAUTH_CLIENT_ID', 'VITE_MICROSOFT_OAUTH_CLIENT_ID'],
    backendNote:
      'Routes prévues : GET /me/mail/accounts, POST /me/mail/oauth/{provider}/start, GET /me/mail/accounts/{id}/messages, POST /me/mail/accounts/{id}/send.',
  },
  'smart-drive': {
    summary:
      'Stockage documentaire hiérarchique par dossiers, import multi-fichiers, aperçu et architecture ONLYOFFICE DocumentServer.',
    configDetail:
      'En Mode Solo, les fichiers (<= 25 Mo) sont enregistrés localement en Blob IndexedDB. En Mode Organisation, le téléversement passe par URL présignée serveur (<= 25 Mo côté validateur client).',
    envVars: ['VITE_OFFICE_EDITOR_PROVIDER', 'VITE_ONLYOFFICE_DOCUMENT_SERVER_URL'],
    backendNote:
      'Routes prévues : /drive/folders, /drive/upload-intent, /drive/documents/{id}/confirm, /drive/documents/{id}/download et /office-session.',
  },
  'smart-work': {
    summary:
      'Gestion des projets, jalons et tâches opérationnelles en Mode Solo (IndexedDB) et en Mode Organisation.',
    configDetail:
      'Disponible immédiatement en Mode Solo avec persistance locale et file de synchronisation incrémentale.',
    envVars: [],
    backendNote:
      'Routes prévues : /me/workspace/sync et /organizations/{org_id}/projects.',
  },
  'smart-ai': {
    summary:
      'Assistant interne de synthèse documentaire, rédaction structurée et aide au pilotage.',
    configDetail:
      'Requiert un proxy IA côté backend FastAPI (aucune clé LLM n’est jamais exposée côté navigateur).',
    envVars: [],
    backendNote: 'Route prévue : POST /organizations/{org_id}/ai/assist.',
  },
  'onlyoffice-docs': {
    summary:
      'Choix principal retenu (en attente de déploiement serveur) : co-édition DOCX, XLSX, PPTX via ONLYOFFICE DocumentServer.',
    configDetail:
      'ONLYOFFICE est conservé comme choix principal (VITE_OFFICE_EDITOR_PROVIDER="onlyoffice"). L’activation finale attend le déploiement de ONLYOFFICE DocumentServer (VITE_ONLYOFFICE_DOCUMENT_SERVER_URL) et la route JWT FastAPI.',
    envVars: [
      'VITE_OFFICE_EDITOR_PROVIDER',
      'VITE_ONLYOFFICE_DOCUMENT_SERVER_URL',
      'VITE_API_BASE_URL',
    ],
    backendNote:
      'Signature JWT DocumentServer et endpoint callback de sauvegarde à implémenter dans FastAPI.',
  },
  'google-workspace': {
    summary:
      'Synchronisation Drive, Agenda et contacts Google Workspace via OAuth 2.0.',
    configDetail:
      'Nécessite un Client ID OAuth Google Cloud autorisant l’origine publique de SMARTOFFICE.',
    envVars: ['VITE_GOOGLE_OAUTH_CLIENT_ID'],
    backendNote: 'À relier au module SMART MAIL / connecteurs OAuth FastAPI.',
  },
  'microsoft-365': {
    summary:
      'Connexion Microsoft Graph (Outlook, Teams Calendar, OneDrive) via Entra ID / OAuth 2.0.',
    configDetail:
      'Nécessite une application enregistrée dans Microsoft Entra ID avec redirection OAuth HTTPS.',
    envVars: ['VITE_MICROSOFT_OAUTH_CLIENT_ID'],
    backendNote: 'À relier au module SMART MAIL / connecteurs Microsoft Graph.',
  },
  'ollama-open-ai': {
    summary:
      'Modèles LLM souverains auto-hébergés (Ollama / vLLM) reliés uniquement via le backend FastAPI.',
    configDetail:
      'Connecteur prévu pour les organisations souhaitant héberger leurs modèles sur infrastructure privée.',
    envVars: [],
    backendNote: 'Connecteur backend en cours de développement.',
  },
  'docuseal-sign': {
    summary:
      'Signature électronique open-source de documents PDF et validations administratives (DocuSeal / OpenSign).',
    configDetail:
      'Intégration prévue avec SMART FLOW et SMART DRIVE pour les parapheurs électroniques.',
    envVars: [],
    backendNote: 'Connecteur webhook & API en cours de développement.',
  },
};

function getToolIcon(id: string): ReactNode {
  switch (id) {
    case 'smart-meet':
      return <Video className="h-5 w-5" aria-hidden="true" />;
    case 'smart-calendar':
      return <Calendar className="h-5 w-5" aria-hidden="true" />;
    case 'smart-mail':
      return <Mail className="h-5 w-5" aria-hidden="true" />;
    case 'smart-drive':
    case 'onlyoffice-docs':
      return <HardDrive className="h-5 w-5" aria-hidden="true" />;
    case 'smart-work':
      return <FolderKanban className="h-5 w-5" aria-hidden="true" />;
    case 'smart-ai':
    case 'ollama-open-ai':
      return <Bot className="h-5 w-5" aria-hidden="true" />;
    case 'google-workspace':
    case 'microsoft-365':
      return <Cloud className="h-5 w-5" aria-hidden="true" />;
    case 'docuseal-sign':
      return <FileSignature className="h-5 w-5" aria-hidden="true" />;
    default:
      return <Building2 className="h-5 w-5" aria-hidden="true" />;
  }
}

export function ToolsCatalogPage() {
  const { t } = useTranslation();
  const { isSoloMode, favoriteToolIds, toggleFavoriteTool } = useAuth();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'all' | ToolCategory>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [configModalTool, setConfigModalTool] = useState<SmartToolDefinition | null>(
    null
  );

  const meetStatus = getMeetInfrastructureStatus();
  const mailReadiness = getMailConnectorReadiness();
  const calendarStatus = getCalendarConnectorStatus();
  const officeCaps = getOfficeEditorCapabilities();

  const toolsCatalog = useMemo<SmartToolDefinition[]>(() => {
    const anyMailConfigured = mailReadiness.some((m) => m.oauthClientConfigured);
    const anyOfficeConfigured = officeCaps.some((o) => o.configured);

    return [
      {
        id: 'smart-meet',
        name: 'SMART MEET Dual',
        shortDescKey: TOOL_DESCRIPTIONS['smart-meet'].summary,
        category: 'communication',
        routePath: '/tools/meet',
        externalProvider: 'livekit',
        status:
          meetStatus.sfuConfigured && meetStatus.livekitSdkInstalled
            ? 'connected'
            : 'available',
        supportsSolo: true,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['smart-meet'].configDetail,
      },
      {
        id: 'smart-calendar',
        name: 'SMART CALENDAR',
        shortDescKey: TOOL_DESCRIPTIONS['smart-calendar'].summary,
        category: 'productivity',
        routePath: '/tools/calendar',
        externalProvider: 'google',
        status: calendarStatus.googleSyncReady ? 'configuring' : 'available',
        supportsSolo: true,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['smart-calendar'].configDetail,
      },
      {
        id: 'smart-mail',
        name: 'SMART MAIL',
        shortDescKey: TOOL_DESCRIPTIONS['smart-mail'].summary,
        category: 'communication',
        routePath: '/tools/mail',
        externalProvider: 'google',
        status: anyMailConfigured ? 'configuring' : 'disconnected',
        supportsSolo: true,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['smart-mail'].configDetail,
      },
      {
        id: 'smart-drive',
        name: 'SMART DRIVE',
        shortDescKey: TOOL_DESCRIPTIONS['smart-drive'].summary,
        category: 'documents',
        routePath: '/drive',
        status: 'available',
        supportsSolo: true,
        supportsOrganization: true,
        configHintKey: TOOL_DESCRIPTIONS['smart-drive'].configDetail,
      },
      {
        id: 'smart-work',
        name: 'SMART WORK',
        shortDescKey: TOOL_DESCRIPTIONS['smart-work'].summary,
        category: 'productivity',
        routePath: '/work',
        status: 'available',
        supportsSolo: true,
        supportsOrganization: true,
        configHintKey: TOOL_DESCRIPTIONS['smart-work'].configDetail,
      },
      {
        id: 'onlyoffice-docs',
        name: 'ONLYOFFICE Docs (Choix retenu)',
        shortDescKey: TOOL_DESCRIPTIONS['onlyoffice-docs'].summary,
        category: 'documents',
        routePath: '/drive',
        externalProvider: 'onlyoffice',
        status: anyOfficeConfigured ? 'connected' : 'configuring',
        supportsSolo: false,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['onlyoffice-docs'].configDetail,
      },
      {
        id: 'smart-ai',
        name: 'SMART AI',
        shortDescKey: TOOL_DESCRIPTIONS['smart-ai'].summary,
        category: 'ai_automation',
        routePath: '/ai',
        status: 'configuring',
        supportsSolo: false,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['smart-ai'].configDetail,
      },
      {
        id: 'google-workspace',
        name: 'Google Workspace (OAuth 2.0)',
        shortDescKey: TOOL_DESCRIPTIONS['google-workspace'].summary,
        category: 'connectors',
        routePath: '/tools/mail',
        externalProvider: 'google',
        status: mailReadiness[0]?.oauthClientConfigured
          ? 'configuring'
          : 'disconnected',
        supportsSolo: true,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['google-workspace'].configDetail,
      },
      {
        id: 'microsoft-365',
        name: 'Microsoft 365 / Outlook',
        shortDescKey: TOOL_DESCRIPTIONS['microsoft-365'].summary,
        category: 'connectors',
        routePath: '/tools/mail',
        externalProvider: 'microsoft',
        status: mailReadiness[1]?.oauthClientConfigured
          ? 'configuring'
          : 'disconnected',
        supportsSolo: true,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['microsoft-365'].configDetail,
      },
      {
        id: 'ollama-open-ai',
        name: 'Ollama / LLM Souverain',
        shortDescKey: TOOL_DESCRIPTIONS['ollama-open-ai'].summary,
        category: 'ai_automation',
        externalProvider: 'ollama',
        status: 'in_development',
        supportsSolo: false,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['ollama-open-ai'].configDetail,
      },
      {
        id: 'docuseal-sign',
        name: 'DocuSeal / Signature PDF',
        shortDescKey: TOOL_DESCRIPTIONS['docuseal-sign'].summary,
        category: 'documents',
        externalProvider: 'docuseal',
        status: 'in_development',
        supportsSolo: true,
        supportsOrganization: true,
        requiresBackendRoute: true,
        configHintKey: TOOL_DESCRIPTIONS['docuseal-sign'].configDetail,
      },
    ];
  }, [
    calendarStatus.googleSyncReady,
    mailReadiness,
    meetStatus.livekitSdkInstalled,
    meetStatus.sfuConfigured,
    officeCaps,
  ]);

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return toolsCatalog.filter((tool) => {
      if (selectedCategory !== 'all' && tool.category !== selectedCategory) {
        return false;
      }
      if (favoritesOnly && !favoriteToolIds.includes(tool.id)) {
        return false;
      }
      if (!q) return true;
      return (
        tool.name.toLowerCase().includes(q) ||
        tool.shortDescKey.toLowerCase().includes(q)
      );
    });
  }, [toolsCatalog, selectedCategory, favoritesOnly, favoriteToolIds, search]);

  const statusPresentation = (
    status: ToolAvailabilityStatus
  ): { tone: 'success' | 'warning' | 'neutral' | 'info' | 'danger'; label: string } => {
    switch (status) {
      case 'available':
        return { tone: 'success', label: t('tools.statusAvailable') };
      case 'connected':
        return { tone: 'success', label: t('tools.statusConnected') };
      case 'disconnected':
        return { tone: 'neutral', label: t('tools.statusDisconnected') };
      case 'configuring':
        return { tone: 'warning', label: t('tools.statusConfiguring') };
      case 'in_development':
        return { tone: 'info', label: t('tools.statusInDev') };
      case 'unavailable':
        return { tone: 'danger', label: t('tools.statusUnavailable') };
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('tools.title')}
        subtitle={t('tools.subtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/tools/meet">
              <Button
                size="sm"
                leftIcon={<Video className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                SMART MEET
              </Button>
            </Link>
            <Link to="/tools/calendar">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Calendar className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                SMART CALENDAR
              </Button>
            </Link>
            <Link to="/tools/mail">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Mail className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                SMART MAIL
              </Button>
            </Link>
          </div>
        }
      />

      {/* Filtres & recherche */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full lg:max-w-xs">
            <Input
              placeholder={t('tools.searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_ORDER.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                  selectedCategory === cat.id
                    ? 'bg-blue-700 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                )}
              >
                {t(cat.labelKey)}
              </button>
            ))}

            <button
              type="button"
              onClick={() => setFavoritesOnly((prev) => !prev)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer',
                favoritesOnly
                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-800'
              )}
            >
              <Star
                className={cn(
                  'h-3.5 w-3.5',
                  favoritesOnly && 'fill-amber-500 text-amber-500'
                )}
                aria-hidden="true"
              />
              <span>{t('tools.favoritesOnly')}</span>
            </button>
          </div>
        </div>
      </Card>

      {/* Grille des outils */}
      {filteredTools.length === 0 ? (
        <Card padding="md">
          <EmptyState
            icon={<Settings2 className="h-5 w-5" />}
            title="Aucun outil ne correspond à votre filtre"
            description="Réinitialisez la recherche ou affichez toutes les catégories."
            actionLabel={t('tools.allCategories')}
            onAction={() => {
              setSearch('');
              setSelectedCategory('all');
              setFavoritesOnly(false);
            }}
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredTools.map((tool) => {
            const isFav = favoriteToolIds.includes(tool.id);
            const badge = statusPresentation(tool.status);
            const modeCompatible = isSoloMode
              ? tool.supportsSolo
              : tool.supportsOrganization;

            return (
              <Card
                key={tool.id}
                padding="md"
                className="flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                        {getToolIcon(tool.id)}
                      </div>
                      <div>
                        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                          {tool.name}
                        </h2>
                        <div className="mt-0.5">
                          <StatusIndicator tone={badge.tone} label={badge.label} />
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => void toggleFavoriteTool(tool.id)}
                      aria-label={
                        isFav ? t('tools.favoriteRemove') : t('tools.favoriteAdd')
                      }
                      className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-amber-500 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <Star
                        className={cn(
                          'h-4 w-4',
                          isFav && 'fill-amber-500 text-amber-500'
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {tool.shortDescKey}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    {modeCompatible
                      ? isSoloMode
                        ? 'Compatible Mode Solo'
                        : 'Mode Organisation'
                      : 'Réservé Mode Organisation'}
                  </span>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setConfigModalTool(tool)}
                    >
                      {t('tools.configureTool')}
                    </Button>
                    {tool.routePath && (
                      <Link to={tool.routePath}>
                        <Button
                          size="sm"
                          variant={
                            tool.status === 'available' ||
                            tool.status === 'connected'
                              ? 'primary'
                              : 'secondary'
                          }
                          leftIcon={
                            <ExternalLink
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          }
                        >
                          {t('tools.openTool')}
                        </Button>
                      </Link>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal de configuration technique honnête */}
      <Modal
        open={Boolean(configModalTool)}
        onClose={() => setConfigModalTool(null)}
        title={configModalTool ? `${configModalTool.name} — Configuration` : ''}
        subtitle="Architecture d’intégration & prérequis serveur"
        maxWidthClass="max-w-lg"
      >
        {configModalTool && (
          <div className="space-y-4 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <span className="font-medium text-slate-900 dark:text-white">
                Statut actuel
              </span>
              <StatusIndicator
                tone={statusPresentation(configModalTool.status).tone}
                label={statusPresentation(configModalTool.status).label}
              />
            </div>

            <p>{configModalTool.configHintKey}</p>

            {TOOL_DESCRIPTIONS[configModalTool.id]?.envVars.length > 0 && (
              <div>
                <p className="font-semibold text-slate-900 dark:text-white">
                  Variables publiques frontend attendues (.env)
                </p>
                <ul className="mt-1.5 space-y-1">
                  {TOOL_DESCRIPTIONS[configModalTool.id].envVars.map((v) => (
                    <li
                      key={v}
                      className="flex items-center gap-2 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400"
                        aria-hidden="true"
                      />
                      <span>{v}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950">
              <p className="font-semibold text-slate-900 dark:text-white">
                Contrat Backend FastAPI
              </p>
              <p className="mt-1">
                {TOOL_DESCRIPTIONS[configModalTool.id]?.backendNote}
              </p>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              {configModalTool.routePath && (
                <Link
                  to={configModalTool.routePath}
                  onClick={() => setConfigModalTool(null)}
                >
                  <Button size="sm">{t('tools.openTool')}</Button>
                </Link>
              )}
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setConfigModalTool(null)}
              >
                {t('common.close')}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      <Card padding="md">
        <CardHeader
          title="Architecture modulaire extensible"
          subtitle="Aucun service externe n’est déclaré connecté sans configuration réelle"
        />
        <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
          Chaque outil affiché dans SMART TOOLS indique fidèlement son état
          technique : disponible localement, en attente de serveur média/OAuth,
          ou en cours de développement. Aucune donnée externe factice n’est
          affichée.
        </p>
      </Card>
    </div>
  );
}
