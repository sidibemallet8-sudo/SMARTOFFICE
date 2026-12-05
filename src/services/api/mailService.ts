import type {
  SmartMailAccount,
  SmartMailMessage,
  SmartMailProvider,
} from '../../types/tools';
import { ApiClientError, apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import {
  getGoogleOAuthStatus,
  getMicrosoftOAuthStatus,
} from './oauthConnectors';

export interface MailOAuthStartResponse {
  authorizationUrl: string;
  state: string;
}

export interface MailConnectorReadiness {
  provider: SmartMailProvider;
  label: string;
  oauthClientConfigured: boolean;
  clientIdFormatValid: boolean;
  clientIdFormatWarning: string | null;
  originAllowed: boolean;
  currentOrigin: string;
  expectedRedirectUri: string | null;
  backendApiConfigured: boolean;
  tenantId?: string;
  requiredScopes: string[];
  envVarName: string;
  readyForAuthLaunch: boolean;
  blockingReasons: string[];
}

export function getMailConnectorReadiness(): MailConnectorReadiness[] {
  const google = getGoogleOAuthStatus();
  const microsoft = getMicrosoftOAuthStatus();

  return [
    {
      provider: 'gmail',
      label: 'Google Workspace / Gmail (OAuth 2.0)',
      oauthClientConfigured: google.clientIdConfigured,
      clientIdFormatValid: google.clientIdFormatValid,
      clientIdFormatWarning: google.clientIdFormatWarning,
      originAllowed: google.originCheck.isAllowedForOAuth,
      currentOrigin: google.originCheck.origin,
      expectedRedirectUri: google.expectedMailRedirectUri,
      backendApiConfigured: google.backendApiConfigured,
      requiredScopes: google.scopesByCapability.mail,
      envVarName: 'VITE_GOOGLE_OAUTH_CLIENT_ID',
      readyForAuthLaunch: google.readyForAuthLaunch,
      blockingReasons: google.blockingReasons,
    },
    {
      provider: 'outlook',
      label: 'Microsoft Outlook / 365 (Graph OAuth 2.0)',
      oauthClientConfigured: microsoft.clientIdConfigured,
      clientIdFormatValid: microsoft.clientIdFormatValid,
      clientIdFormatWarning: microsoft.clientIdFormatWarning,
      originAllowed: microsoft.originCheck.isAllowedForOAuth,
      currentOrigin: microsoft.originCheck.origin,
      expectedRedirectUri: microsoft.expectedMailRedirectUri,
      backendApiConfigured: microsoft.backendApiConfigured,
      tenantId: microsoft.tenantId,
      requiredScopes: microsoft.scopesByCapability.mail,
      envVarName: 'VITE_MICROSOFT_OAUTH_CLIENT_ID',
      readyForAuthLaunch: microsoft.readyForAuthLaunch,
      blockingReasons: microsoft.blockingReasons,
    },
  ];
}

export const mailService = {
  getConnectorReadiness: getMailConnectorReadiness,

  async listConnectedAccounts(): Promise<SmartMailAccount[]> {
    const res = await apiGet<SmartMailAccount[]>(
      PLANNED_MODULE_ENDPOINTS.mail.accounts,
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async startOAuthFlow(
    provider: SmartMailProvider
  ): Promise<MailOAuthStartResponse> {
    const readiness = getMailConnectorReadiness().find(
      (item) => item.provider === provider
    );
    if (readiness && !readiness.readyForAuthLaunch) {
      throw new ApiClientError(
        readiness.blockingReasons.join(' '),
        { statusCode: 400 }
      );
    }

    const res = await apiPost<MailOAuthStartResponse>(
      PLANNED_MODULE_ENDPOINTS.mail.oauthStart(provider),
      {},
      { requiresAuth: true }
    );
    return res.data;
  },

  async listMessages(
    accountId: string,
    folder: 'inbox' | 'sent' | 'drafts' | 'archive'
  ): Promise<SmartMailMessage[]> {
    const res = await apiGet<SmartMailMessage[]>(
      PLANNED_MODULE_ENDPOINTS.mail.messages(accountId, folder),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async sendMessage(
    accountId: string,
    payload: { to: string[]; subject: string; bodyText: string }
  ): Promise<void> {
    await apiPost(PLANNED_MODULE_ENDPOINTS.mail.sendMessage(accountId), payload, {
      requiresAuth: true,
    });
  },
};
