import {
  API_BASE_URL,
  GOOGLE_OAUTH_CLIENT_ID,
  MICROSOFT_OAUTH_CLIENT_ID,
  MICROSOFT_OAUTH_TENANT_ID,
  SERVICES_CONFIG,
} from '../../config/services';

export type OAuthProviderId = 'google' | 'microsoft';

export type OAuthCapabilityScope = 'mail' | 'calendar' | 'meet';

export interface BrowserOriginCheck {
  origin: string;
  isHttps: boolean;
  isLocalhost: boolean;
  isAllowedForOAuth: boolean;
  warning: string | null;
}

export interface GoogleOAuthStatus {
  provider: 'google';
  clientIdConfigured: boolean;
  clientIdFormatValid: boolean;
  clientIdFormatWarning: string | null;
  originCheck: BrowserOriginCheck;
  backendApiConfigured: boolean;
  expectedMailRedirectUri: string | null;
  expectedCalendarRedirectUri: string | null;
  scopesByCapability: Record<OAuthCapabilityScope, string[]>;
  readyForAuthLaunch: boolean;
  blockingReasons: string[];
}

export interface MicrosoftOAuthStatus {
  provider: 'microsoft';
  clientIdConfigured: boolean;
  clientIdFormatValid: boolean;
  clientIdFormatWarning: string | null;
  tenantId: string;
  originCheck: BrowserOriginCheck;
  backendApiConfigured: boolean;
  expectedMailRedirectUri: string | null;
  scopesByCapability: {
    mail: string[];
    calendar: string[];
  };
  readyForAuthLaunch: boolean;
  blockingReasons: string[];
}

export interface OAuthCallbackParseResult {
  hasCallbackParams: boolean;
  provider: OAuthProviderId | null;
  status: 'error' | 'code_received' | 'connected' | null;
  errorCode: string | null;
  userMessage: string | null;
}

const GOOGLE_CLIENT_ID_PATTERN = /^[0-9]+-[a-z0-9._-]+\.apps\.googleusercontent\.com$/i;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const GOOGLE_OAUTH_SCOPES: Record<OAuthCapabilityScope, string[]> = {
  mail: [
    'openid',
    'email',
    'profile',
    'https://www.googleapis.com/auth/gmail.readonly',
    'https://www.googleapis.com/auth/gmail.send',
  ],
  calendar: [
    'openid',
    'email',
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/calendar.events',
  ],
  meet: [
    'https://www.googleapis.com/auth/calendar.events',
  ],
};

export const MICROSOFT_OAUTH_SCOPES = {
  mail: ['offline_access', 'User.Read', 'Mail.Read', 'Mail.Send'],
  calendar: ['offline_access', 'User.Read', 'Calendars.ReadWrite'],
};

export function getBrowserOriginInfo(): BrowserOriginCheck {
  if (typeof window === 'undefined' || !window.location?.origin) {
    return {
      origin: '',
      isHttps: false,
      isLocalhost: false,
      isAllowedForOAuth: false,
      warning: 'Origine navigateur indisponible hors environnement web.',
    };
  }

  const origin = window.location.origin;
  try {
    const parsed = new URL(origin);
    const isHttps = parsed.protocol === 'https:';
    const isLocalhost =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    const isAllowedForOAuth = isHttps || isLocalhost;

    return {
      origin,
      isHttps,
      isLocalhost,
      isAllowedForOAuth,
      warning: isAllowedForOAuth
        ? null
        : `Origine HTTP non sécurisée (${origin}). Google OAuth et Microsoft Entra ID exigent HTTPS ou http://localhost.`,
    };
  } catch {
    return {
      origin,
      isHttps: false,
      isLocalhost: false,
      isAllowedForOAuth: false,
      warning: `Origine navigateur invalide (${origin}).`,
    };
  }
}

export function getGoogleOAuthStatus(): GoogleOAuthStatus {
  const clientId = GOOGLE_OAUTH_CLIENT_ID;
  const clientIdConfigured = Boolean(clientId);
  const clientIdFormatValid = clientIdConfigured
    ? GOOGLE_CLIENT_ID_PATTERN.test(clientId)
    : false;
  const clientIdFormatWarning =
    clientIdConfigured && !clientIdFormatValid
      ? 'Format inhabituel pour VITE_GOOGLE_OAUTH_CLIENT_ID (attendu : *.apps.googleusercontent.com).'
      : null;

  const originCheck = getBrowserOriginInfo();
  const backendApiConfigured = SERVICES_CONFIG.api.configured;
  const expectedMailRedirectUri = backendApiConfigured
    ? `${API_BASE_URL}/me/mail/oauth/gmail/callback`
    : null;
  const expectedCalendarRedirectUri = backendApiConfigured
    ? `${API_BASE_URL}/me/calendar/oauth/google/callback`
    : null;

  const blockingReasons: string[] = [];
  if (!clientIdConfigured) {
    blockingReasons.push(
      'Variable publique VITE_GOOGLE_OAUTH_CLIENT_ID non renseignée.'
    );
  }
  if (!backendApiConfigured) {
    blockingReasons.push(
      'URL backend VITE_API_BASE_URL non configurée (requise pour l’échange OAuth côté FastAPI).'
    );
  }
  if (!originCheck.isAllowedForOAuth && originCheck.warning) {
    blockingReasons.push(originCheck.warning);
  }

  return {
    provider: 'google',
    clientIdConfigured,
    clientIdFormatValid,
    clientIdFormatWarning,
    originCheck,
    backendApiConfigured,
    expectedMailRedirectUri,
    expectedCalendarRedirectUri,
    scopesByCapability: GOOGLE_OAUTH_SCOPES,
    readyForAuthLaunch: blockingReasons.length === 0,
    blockingReasons,
  };
}

export function getMicrosoftOAuthStatus(): MicrosoftOAuthStatus {
  const clientId = MICROSOFT_OAUTH_CLIENT_ID;
  const clientIdConfigured = Boolean(clientId);
  const clientIdFormatValid = clientIdConfigured
    ? UUID_PATTERN.test(clientId)
    : false;
  const clientIdFormatWarning =
    clientIdConfigured && !clientIdFormatValid
      ? 'Format inhabituel pour VITE_MICROSOFT_OAUTH_CLIENT_ID (UUID d’application Entra ID attendu).'
      : null;

  const originCheck = getBrowserOriginInfo();
  const backendApiConfigured = SERVICES_CONFIG.api.configured;
  const expectedMailRedirectUri = backendApiConfigured
    ? `${API_BASE_URL}/me/mail/oauth/outlook/callback`
    : null;

  const blockingReasons: string[] = [];
  if (!clientIdConfigured) {
    blockingReasons.push(
      'Variable publique VITE_MICROSOFT_OAUTH_CLIENT_ID non renseignée (connecteur préparé sans Client ID).'
    );
  }
  if (!backendApiConfigured) {
    blockingReasons.push(
      'URL backend VITE_API_BASE_URL non configurée (requise pour le callback OAuth Microsoft côté FastAPI).'
    );
  }
  if (!originCheck.isAllowedForOAuth && originCheck.warning) {
    blockingReasons.push(originCheck.warning);
  }

  return {
    provider: 'microsoft',
    clientIdConfigured,
    clientIdFormatValid,
    clientIdFormatWarning,
    tenantId: MICROSOFT_OAUTH_TENANT_ID,
    originCheck,
    backendApiConfigured,
    expectedMailRedirectUri,
    scopesByCapability: MICROSOFT_OAUTH_SCOPES,
    readyForAuthLaunch: blockingReasons.length === 0,
    blockingReasons,
  };
}

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
  access_denied:
    'Autorisation refusée par l’utilisateur sur l’écran de consentement OAuth.',
  redirect_uri_mismatch:
    'URI de redirection non autorisée : vérifiez la console Google Cloud / Microsoft Entra ID avec l’URL de callback FastAPI.',
  invalid_client:
    'Identifiant client OAuth (Client ID) invalide ou non reconnu par le fournisseur.',
  unauthorized_client:
    'Cette application n’est pas autorisée à demander ce flux OAuth.',
  invalid_scope:
    'Un ou plusieurs scopes demandés ne sont pas activés sur l’application OAuth.',
  consent_required:
    'Un consentement administrateur ou utilisateur supplémentaire est requis.',
  interaction_required:
    'Une authentification interactive est requise par le fournisseur d’identité.',
  server_error:
    'Erreur temporaire du fournisseur d’identité OAuth.',
  temporarily_unavailable:
    'Service d’authentification OAuth temporairement indisponible.',
};

export function mapOAuthErrorCodeToMessage(
  errorCode: string,
  errorDescription?: string | null
): string {
  const normalized = errorCode.trim().toLowerCase();
  const known = OAUTH_ERROR_MESSAGES[normalized];
  if (known) return known;
  if (errorDescription && errorDescription.trim()) {
    return `Erreur OAuth (${errorCode}) : ${errorDescription.trim()}`;
  }
  return `Échec de l’autorisation OAuth (${errorCode}).`;
}

export function parseOAuthCallbackParams(
  search: string
): OAuthCallbackParseResult {
  const params = new URLSearchParams(search);
  const rawProvider = params.get('provider')?.toLowerCase();
  const provider: OAuthProviderId | null =
    rawProvider === 'google' || rawProvider === 'gmail'
      ? 'google'
      : rawProvider === 'microsoft' || rawProvider === 'outlook'
        ? 'microsoft'
        : null;

  const errorCode = params.get('error');
  const errorDesc = params.get('error_description');
  if (errorCode) {
    return {
      hasCallbackParams: true,
      provider,
      status: 'error',
      errorCode,
      userMessage: mapOAuthErrorCodeToMessage(errorCode, errorDesc),
    };
  }

  const oauthStatus = params.get('oauth_status');
  if (oauthStatus === 'connected') {
    return {
      hasCallbackParams: true,
      provider,
      status: 'connected',
      errorCode: null,
      userMessage:
        'Retour OAuth reçu. Vérification de la liste des comptes synchronisés auprès du serveur...',
    };
  }

  if (params.has('code')) {
    return {
      hasCallbackParams: true,
      provider,
      status: 'code_received',
      errorCode: null,
      userMessage:
        'Code OAuth reçu sur le navigateur : le callback OAuth doit pointer vers le backend FastAPI pour l’échange sécurisé des jetons.',
    };
  }

  return {
    hasCallbackParams: false,
    provider: null,
    status: null,
    errorCode: null,
    userMessage: null,
  };
}
