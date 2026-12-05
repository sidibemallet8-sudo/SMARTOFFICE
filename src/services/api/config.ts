import { BACKEND_CONFIG } from '../../config/backend';
import {
  GOOGLE_OAUTH_CLIENT_ID,
  MEET_SFU_PROVIDER_CONFIG,
  MEET_WS_URL,
  MICROSOFT_OAUTH_CLIENT_ID,
  MICROSOFT_OAUTH_TENANT_ID,
  NOTIFICATION_API_URL,
  NOTIFICATION_WS_URL,
  OFFICE_EDITOR_PROVIDER_CHOICE,
  ONLYOFFICE_DOCUMENT_SERVER_URL,
  SERVICES_CONFIG,
} from '../../config/services';

const RAW_APP_ENV =
  (import.meta.env?.VITE_APP_ENV as string | undefined) ?? 'production';

export const PUBLIC_APP_CONFIG = {
  apiBaseUrl: SERVICES_CONFIG.api.url,
  isApiValid: SERVICES_CONFIG.api.isValid,
  apiValidationError: SERVICES_CONFIG.api.validationError,
  isLocalTemporary: SERVICES_CONFIG.api.isLocalTemporary,
  isHttps: SERVICES_CONFIG.api.isHttpsOrWss,
  appEnv: RAW_APP_ENV.trim(),
  officeEditorProvider: OFFICE_EDITOR_PROVIDER_CHOICE,
  onlyOfficeDocumentServerUrl: ONLYOFFICE_DOCUMENT_SERVER_URL,
  meetSfuProvider: MEET_SFU_PROVIDER_CONFIG,
  meetSignalingUrl: MEET_WS_URL,
  notificationApiUrl: NOTIFICATION_API_URL,
  notificationWsUrl: NOTIFICATION_WS_URL,
  googleOAuthClientId: GOOGLE_OAUTH_CLIENT_ID,
  microsoftOAuthClientId: MICROSOFT_OAUTH_CLIENT_ID,
  microsoftOAuthTenantId: MICROSOFT_OAUTH_TENANT_ID,
  timeoutMs: BACKEND_CONFIG.timeoutMs,
  isApiConfigured: SERVICES_CONFIG.api.configured,
} as const;

export const API_CONFIG = {
  baseUrl: SERVICES_CONFIG.api.url,
  timeoutMs: BACKEND_CONFIG.timeoutMs,
  isConfigured: SERVICES_CONFIG.api.configured,
} as const;

export const PREPARED_FASTAPI_ENDPOINTS = {
  root: '/',
  health: '/health',
  databaseHealth: '/health/database',
  authRegister: '/auth/register',
  authLogin: '/auth/login',
  authMe: '/auth/me',
} as const;

function orgPrefix(organizationId: string): string {
  return `/organizations/${encodeURIComponent(organizationId.trim())}`;
}

/**
 * Routes métiers attendues sur FastAPI (non encore exposées dans le socle v1.0.0).
 * Chaque endpoint organisationnel est strictement scopé par organizationId côté serveur.
 */
export const PLANNED_MODULE_ENDPOINTS = {
  solo: {
    workspace: '/me/workspace',
    sync: '/me/workspace/sync',
    driveFolders: '/me/drive/folders',
    driveDocuments: '/me/drive/documents',
    uploadIntent: '/me/drive/upload-intent',
    meetRooms: '/me/meet/rooms',
  },
  calendar: {
    soloEvents: '/me/calendar/events',
    googleSync: '/me/calendar/google/sync',
    googleOAuthStart: '/me/calendar/oauth/google/start',
    orgEvents: (orgId: string) => `${orgPrefix(orgId)}/calendar/events`,
  },
  people: {
    members: (orgId: string) => `${orgPrefix(orgId)}/members`,
    approveMember: (orgId: string, memberId: string) =>
      `${orgPrefix(orgId)}/members/${encodeURIComponent(memberId)}/approve`,
    invitations: (orgId: string) => `${orgPrefix(orgId)}/invitations`,
  },
  work: {
    projects: (orgId: string) => `${orgPrefix(orgId)}/projects`,
    tasks: (orgId: string) => `${orgPrefix(orgId)}/tasks`,
    taskDetail: (orgId: string, taskId: string) =>
      `${orgPrefix(orgId)}/tasks/${encodeURIComponent(taskId)}`,
  },
  flow: {
    requests: (orgId: string) => `${orgPrefix(orgId)}/workflow-requests`,
    decision: (orgId: string, requestId: string) =>
      `${orgPrefix(orgId)}/workflow-requests/${encodeURIComponent(requestId)}/decision`,
  },
  drive: {
    folders: (orgId: string) => `${orgPrefix(orgId)}/drive/folders`,
    documents: (orgId: string) => `${orgPrefix(orgId)}/drive/documents`,
    documentDetail: (orgId: string, documentId: string) =>
      `${orgPrefix(orgId)}/drive/documents/${encodeURIComponent(documentId)}`,
    uploadIntent: (orgId: string) => `${orgPrefix(orgId)}/drive/upload-intent`,
    confirmUpload: (orgId: string, documentId: string) =>
      `${orgPrefix(orgId)}/drive/documents/${encodeURIComponent(documentId)}/confirm`,
    downloadUrl: (orgId: string, documentId: string) =>
      `${orgPrefix(orgId)}/drive/documents/${encodeURIComponent(documentId)}/download`,
    officeSession: (orgId: string, documentId: string) =>
      `${orgPrefix(orgId)}/drive/documents/${encodeURIComponent(documentId)}/office-session`,
  },
  meet: {
    soloGoogleMeet: '/me/meet/google',
    orgGoogleMeet: (orgId: string) => `${orgPrefix(orgId)}/meet/google`,
    soloJoinToken: (roomId: string) =>
      `/me/meet/rooms/${encodeURIComponent(roomId)}/token`,
    rooms: (orgId: string) => `${orgPrefix(orgId)}/meet/rooms`,
    roomDetail: (orgId: string, roomId: string) =>
      `${orgPrefix(orgId)}/meet/rooms/${encodeURIComponent(roomId)}`,
    joinToken: (orgId: string, roomId: string) =>
      `${orgPrefix(orgId)}/meet/rooms/${encodeURIComponent(roomId)}/token`,
    accessRequests: (orgId: string, roomId: string) =>
      `${orgPrefix(orgId)}/meet/rooms/${encodeURIComponent(roomId)}/access-requests`,
    decideAccessRequest: (
      orgId: string,
      roomId: string,
      requestId: string
    ) =>
      `${orgPrefix(orgId)}/meet/rooms/${encodeURIComponent(roomId)}/access-requests/${encodeURIComponent(requestId)}`,
  },
  mail: {
    accounts: '/me/mail/accounts',
    oauthStart: (provider: 'gmail' | 'outlook') =>
      `/me/mail/oauth/${provider}/start`,
    messages: (accountId: string, folder: string) =>
      `/me/mail/accounts/${encodeURIComponent(accountId)}/messages?folder=${encodeURIComponent(folder)}`,
    sendMessage: (accountId: string) =>
      `/me/mail/accounts/${encodeURIComponent(accountId)}/send`,
  },
  connect: {
    channels: (orgId: string) => `${orgPrefix(orgId)}/connect/channels`,
    messages: (orgId: string, channelId: string) =>
      `${orgPrefix(orgId)}/connect/channels/${encodeURIComponent(channelId)}/messages`,
  },
  insight: {
    summary: (orgId: string, period: '7d' | '30d' | '90d') =>
      `${orgPrefix(orgId)}/insights?period=${encodeURIComponent(period)}`,
    activities: (orgId: string) => `${orgPrefix(orgId)}/activities`,
  },
  guard: {
    roles: (orgId: string) => `${orgPrefix(orgId)}/guard/roles`,
    memberRole: (orgId: string, memberId: string) =>
      `${orgPrefix(orgId)}/guard/members/${encodeURIComponent(memberId)}/role`,
    auditLogs: (orgId: string) => `${orgPrefix(orgId)}/guard/audit-logs`,
  },
  notifications: {
    list: (orgId: string) => `${orgPrefix(orgId)}/notifications`,
    markRead: (orgId: string, notificationId: string) =>
      `${orgPrefix(orgId)}/notifications/${encodeURIComponent(notificationId)}/read`,
    markAllRead: (orgId: string) => `${orgPrefix(orgId)}/notifications/read-all`,
  },
  ai: {
    status: (orgId: string) => `${orgPrefix(orgId)}/ai/status`,
    assist: (orgId: string) => `${orgPrefix(orgId)}/ai/assist`,
  },
} as const;
