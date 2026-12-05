import {
  NOTIFICATION_API_URL,
  NOTIFICATION_WS_URL,
  SERVICES_CONFIG,
} from '../../config/services';
import type { WorkspaceNotification } from '../../types/workspace';
import { apiGet, apiPatch, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export interface NotificationConnectorStatus {
  apiConfigured: boolean;
  apiUrl: string;
  apiUsesDefaultBackend: boolean;
  apiValidationError: string | null;
  wsConfigured: boolean;
  wsUrl: string;
  wsIsSecure: boolean;
  wsProtocol: 'ws' | 'wss' | 'sse_http' | 'unconfigured';
  wsValidationError: string | null;
}

export type NotificationWsState =
  | 'unconfigured'
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export function getNotificationConnectorStatus(): NotificationConnectorStatus {
  const apiStatus = SERVICES_CONFIG.notificationApi;
  const wsStatus = SERVICES_CONFIG.notificationWs;

  let wsProtocol: NotificationConnectorStatus['wsProtocol'] = 'unconfigured';
  if (wsStatus.configured && wsStatus.url) {
    if (wsStatus.url.startsWith('wss://')) wsProtocol = 'wss';
    else if (wsStatus.url.startsWith('ws://')) wsProtocol = 'ws';
    else wsProtocol = 'sse_http';
  }

  return {
    apiConfigured: apiStatus.configured,
    apiUrl: apiStatus.url,
    apiUsesDefaultBackend: apiStatus.usesDefaultApiOrigin,
    apiValidationError: apiStatus.validationError,
    wsConfigured: wsStatus.configured,
    wsUrl: wsStatus.url,
    wsIsSecure: wsStatus.isHttpsOrWss,
    wsProtocol,
    wsValidationError: wsStatus.validationError,
  };
}

export function createNotificationWebSocket(
  accessToken: string,
  handlers: {
    onOpen?: () => void;
    onNotification?: (notification: WorkspaceNotification) => void;
    onError?: () => void;
    onClose?: () => void;
  }
): WebSocket | null {
  const status = getNotificationConnectorStatus();
  if (
    !status.wsConfigured ||
    !NOTIFICATION_WS_URL ||
    (status.wsProtocol !== 'ws' && status.wsProtocol !== 'wss') ||
    !accessToken.trim() ||
    typeof WebSocket === 'undefined'
  ) {
    return null;
  }

  const ws = new WebSocket(NOTIFICATION_WS_URL);
  ws.onopen = () => {
    // Authentification par message initial pour ne jamais exposer le JWT dans l'URL
    try {
      ws.send(JSON.stringify({ type: 'auth', token: accessToken }));
    } catch {
      // Ignorer si la socket se ferme immédiatement
    }
    handlers.onOpen?.();
  };
  ws.onmessage = (event) => {
    try {
      const parsed = JSON.parse(String(event.data)) as WorkspaceNotification;
      if (parsed && typeof parsed.id === 'string' && typeof parsed.title === 'string') {
        handlers.onNotification?.(parsed);
      }
    } catch {
      // Ignorer les trames non JSON (ex. heartbeat)
    }
  };
  ws.onerror = () => handlers.onError?.();
  ws.onclose = () => handlers.onClose?.();
  return ws;
}

export const notificationService = {
  getConnectorStatus: getNotificationConnectorStatus,

  async listNotifications(
    organizationId: string
  ): Promise<WorkspaceNotification[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceNotification[]>(
      PLANNED_MODULE_ENDPOINTS.notifications.list(orgId),
      {
        requiresAuth: true,
        customBaseUrl: NOTIFICATION_API_URL || undefined,
      }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async markAsRead(
    organizationId: string,
    notificationId: string
  ): Promise<void> {
    const orgId = assertOrganizationId(organizationId);
    await apiPatch<null>(
      PLANNED_MODULE_ENDPOINTS.notifications.markRead(orgId, notificationId),
      {},
      {
        requiresAuth: true,
        customBaseUrl: NOTIFICATION_API_URL || undefined,
      }
    );
  },

  async markAllAsRead(organizationId: string): Promise<void> {
    const orgId = assertOrganizationId(organizationId);
    await apiPost<null>(
      PLANNED_MODULE_ENDPOINTS.notifications.markAllRead(orgId),
      {},
      {
        requiresAuth: true,
        customBaseUrl: NOTIFICATION_API_URL || undefined,
      }
    );
  },
};
