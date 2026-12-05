import { BACKEND_CONFIG, validateBackendUrl } from './backend';

/**
 * ============================================================================
 * CONFIGURATION CENTRALISÉE DES SERVICES ET SERVEURS SMARTOFFICE
 * ============================================================================
 * Aucune URL de service ne doit être codée en dur dans les composants UI.
 * Le backend principal utilise EXCLUSIVEMENT `import.meta.env.VITE_API_BASE_URL`.
 *
 * Responsabilités strictes des URLs :
 *   - `API_BASE_URL` : API principale FastAPI (exclusivement `VITE_API_BASE_URL`)
 *   - `STORAGE_API_URL` : API FastAPI Drive (`VITE_STORAGE_API_URL` ou `VITE_API_BASE_URL`)
 *   - `ONLYOFFICE_DOCUMENT_SERVER_URL` : Serveur public ONLYOFFICE DocumentServer
 *   - `MEET_API_URL` : API REST FastAPI pour SMART MEET (`VITE_MEET_API_URL` ou `VITE_API_BASE_URL`)
 *   - `MEET_WS_URL` : Serveur WebRTC SFU LiveKit (`VITE_MEET_WS_URL` / `VITE_MEET_SIGNALING_URL`)
 *   - `NOTIFICATION_API_URL` & `NOTIFICATION_WS_URL` : Notifications temps réel REST/WS
 *
 * IMPORTANT : Ne jamais placer de secrets (clés S3, JWT_SECRET, client_secret)
 * dans ce fichier ni dans les variables `VITE_*`.
 */

function readViteEnv(key: string): string {
  const env = import.meta.env as Record<string, string | undefined> | undefined;
  return (env?.[key] ?? '').trim();
}

export interface ServiceEndpointStatus {
  name: string;
  url: string;
  configured: boolean;
  isValid: boolean;
  isHttpsOrWss: boolean;
  isLocalTemporary: boolean;
  usesDefaultApiOrigin: boolean;
  validationError: string | null;
}

function resolveHttpServiceUrl(
  name: string,
  envKey: string,
  fallbackUrl: string
): ServiceEndpointStatus {
  const raw = readViteEnv(envKey);
  const effectiveRaw = raw || fallbackUrl;
  const usesDefaultApiOrigin = !raw && Boolean(fallbackUrl);

  if (!effectiveRaw) {
    return {
      name,
      url: '',
      configured: false,
      isValid: false,
      isHttpsOrWss: false,
      isLocalTemporary: false,
      usesDefaultApiOrigin: false,
      validationError: `Service non configuré (${envKey} vide).`,
    };
  }

  const parsed = validateBackendUrl(effectiveRaw);
  return {
    name,
    url: parsed.baseUrl,
    configured: parsed.isValid,
    isValid: parsed.isValid,
    isHttpsOrWss: parsed.isHttps,
    isLocalTemporary: parsed.isLocalTemporary,
    usesDefaultApiOrigin,
    validationError: parsed.validationError,
  };
}

function resolveWebSocketServiceUrl(
  name: string,
  primaryEnvKey: string,
  secondaryEnvKey?: string
): ServiceEndpointStatus {
  const raw =
    readViteEnv(primaryEnvKey) ||
    (secondaryEnvKey ? readViteEnv(secondaryEnvKey) : '');

  if (!raw) {
    return {
      name,
      url: '',
      configured: false,
      isValid: false,
      isHttpsOrWss: false,
      isLocalTemporary: false,
      usesDefaultApiOrigin: false,
      validationError: `URL WebSocket non configurée (${primaryEnvKey} vide).`,
    };
  }

  const normalized = raw.replace(/\/+$/, '');
  try {
    const parsed = new URL(normalized);
    if (
      parsed.protocol !== 'ws:' &&
      parsed.protocol !== 'wss:' &&
      parsed.protocol !== 'http:' &&
      parsed.protocol !== 'https:'
    ) {
      return {
        name,
        url: '',
        configured: false,
        isValid: false,
        isHttpsOrWss: false,
        isLocalTemporary: false,
        usesDefaultApiOrigin: false,
        validationError: `Le protocole de ${primaryEnvKey} doit être wss://, ws://, https:// ou http://.`,
      };
    }

    const isLocalTemporary =
      parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    const isSecure =
      parsed.protocol === 'wss:' || parsed.protocol === 'https:';

    return {
      name,
      url: normalized,
      configured: true,
      isValid: true,
      isHttpsOrWss: isSecure,
      isLocalTemporary,
      usesDefaultApiOrigin: false,
      validationError: null,
    };
  } catch {
    return {
      name,
      url: '',
      configured: false,
      isValid: false,
      isHttpsOrWss: false,
      isLocalTemporary: false,
      usesDefaultApiOrigin: false,
      validationError: `L'adresse ${primaryEnvKey} n'est pas une URL valide.`,
    };
  }
}

const resolvedApi: ServiceEndpointStatus = {
  name: 'FastAPI Core API (VITE_API_BASE_URL)',
  url: BACKEND_CONFIG.baseUrl,
  configured: BACKEND_CONFIG.isValid,
  isValid: BACKEND_CONFIG.isValid,
  isHttpsOrWss: BACKEND_CONFIG.isHttps,
  isLocalTemporary: BACKEND_CONFIG.isLocalTemporary,
  usesDefaultApiOrigin: false,
  validationError: BACKEND_CONFIG.validationError,
};

const resolvedStorage = resolveHttpServiceUrl(
  'SMART DRIVE Metadata & Signed-URL API (FastAPI)',
  'VITE_STORAGE_API_URL',
  resolvedApi.url
);

const resolvedOnlyOffice = resolveHttpServiceUrl(
  'ONLYOFFICE DocumentServer',
  'VITE_ONLYOFFICE_DOCUMENT_SERVER_URL',
  ''
);

const resolvedMeetApi = resolveHttpServiceUrl(
  'SMART MEET Signaling API',
  'VITE_MEET_API_URL',
  resolvedApi.url
);

const resolvedMeetWs = resolveWebSocketServiceUrl(
  'SMART MEET WebRTC SFU (LiveKit)',
  'VITE_MEET_WS_URL',
  'VITE_MEET_SIGNALING_URL'
);

const resolvedNotificationApi = resolveHttpServiceUrl(
  'Notifications API',
  'VITE_NOTIFICATION_API_URL',
  resolvedApi.url
);

const resolvedNotificationWs = resolveWebSocketServiceUrl(
  'Notifications Temps Réel (WS/SSE)',
  'VITE_NOTIFICATION_WS_URL'
);

export const API_BASE_URL = resolvedApi.url;
export const STORAGE_API_URL = resolvedStorage.url;
export const ONLYOFFICE_DOCUMENT_SERVER_URL = resolvedOnlyOffice.url;
export const MEET_API_URL = resolvedMeetApi.url;
export const MEET_WS_URL = resolvedMeetWs.url;
export const NOTIFICATION_API_URL = resolvedNotificationApi.url;
export const NOTIFICATION_WS_URL = resolvedNotificationWs.url;

export const OFFICE_EDITOR_PROVIDER_CHOICE = (
  readViteEnv('VITE_OFFICE_EDITOR_PROVIDER').toLowerCase() || 'onlyoffice'
) as string;

export const MEET_SFU_PROVIDER_CONFIG = readViteEnv(
  'VITE_MEET_SFU_PROVIDER'
).toLowerCase();

export const GOOGLE_OAUTH_CLIENT_ID = readViteEnv('VITE_GOOGLE_OAUTH_CLIENT_ID');
export const MICROSOFT_OAUTH_CLIENT_ID = readViteEnv(
  'VITE_MICROSOFT_OAUTH_CLIENT_ID'
);
export const MICROSOFT_OAUTH_TENANT_ID =
  readViteEnv('VITE_MICROSOFT_OAUTH_TENANT_ID') || 'common';

export const SERVICES_CONFIG = {
  api: resolvedApi,
  storage: resolvedStorage,
  onlyoffice: resolvedOnlyOffice,
  meetApi: resolvedMeetApi,
  meetWs: resolvedMeetWs,
  notificationApi: resolvedNotificationApi,
  notificationWs: resolvedNotificationWs,
} as const;

export function getServiceStatusList(): ServiceEndpointStatus[] {
  return Object.values(SERVICES_CONFIG);
}
