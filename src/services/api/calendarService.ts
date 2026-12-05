import type { WorkspaceEvent } from '../../types/workspace';
import { apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { getGoogleOAuthStatus, type GoogleOAuthStatus } from './oauthConnectors';
import { assertOrganizationId } from './serviceHelpers';

export interface GoogleCalendarSyncResponse {
  syncedEventsCount: number;
  events: WorkspaceEvent[];
  syncedAt: string;
}

export interface CalendarConnectorStatus {
  localIndexedDbAvailable: boolean;
  backendApiConfigured: boolean;
  googleOAuth: GoogleOAuthStatus;
  googleSyncReady: boolean;
  blockingReasons: string[];
}

export function getCalendarConnectorStatus(): CalendarConnectorStatus {
  const googleOAuth = getGoogleOAuthStatus();
  const localIndexedDbAvailable =
    typeof window !== 'undefined' && 'indexedDB' in window;

  const blockingReasons = [...googleOAuth.blockingReasons];

  return {
    localIndexedDbAvailable,
    backendApiConfigured: googleOAuth.backendApiConfigured,
    googleOAuth,
    googleSyncReady:
      googleOAuth.clientIdConfigured &&
      googleOAuth.backendApiConfigured &&
      googleOAuth.originCheck.isAllowedForOAuth,
    blockingReasons,
  };
}

/**
 * Exporte des événements locaux au format standard iCalendar (.ics) côté navigateur.
 */
export function buildIcsCalendarFile(events: WorkspaceEvent[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SMARTOFFICE//SMART CALENDAR//FR',
    'CALSCALE:GREGORIAN',
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
  for (const evt of events) {
    const safeTitle = evt.title.replace(/[\r\n,;]/g, ' ');
    const safeLocation = evt.locationOrMode.replace(/[\r\n,;]/g, ' ');
    lines.push(
      'BEGIN:VEVENT',
      `UID:${evt.id}@smartoffice.local`,
      `DTSTAMP:${stamp}`,
      `SUMMARY:${safeTitle}`,
      `DESCRIPTION:${evt.dateLabel} · ${evt.timeRange}`,
      `LOCATION:${safeLocation}`,
      'END:VEVENT'
    );
  }

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export const calendarService = {
  getConnectorStatus: getCalendarConnectorStatus,

  async listRemoteEvents(
    scope: 'personal_workspace' | 'organization_workspace',
    organizationId?: string | null
  ): Promise<WorkspaceEvent[]> {
    const endpoint =
      scope === 'organization_workspace'
        ? PLANNED_MODULE_ENDPOINTS.calendar.orgEvents(
            assertOrganizationId(organizationId)
          )
        : PLANNED_MODULE_ENDPOINTS.calendar.soloEvents;
    const res = await apiGet<WorkspaceEvent[]>(endpoint, { requiresAuth: true });
    return Array.isArray(res.data) ? res.data : [];
  },

  async createRemoteEvent(
    scope: 'personal_workspace' | 'organization_workspace',
    payload: Omit<WorkspaceEvent, 'id' | 'organizationId'>,
    organizationId?: string | null
  ): Promise<WorkspaceEvent> {
    const endpoint =
      scope === 'organization_workspace'
        ? PLANNED_MODULE_ENDPOINTS.calendar.orgEvents(
            assertOrganizationId(organizationId)
          )
        : PLANNED_MODULE_ENDPOINTS.calendar.soloEvents;
    const res = await apiPost<WorkspaceEvent>(endpoint, payload, {
      requiresAuth: true,
    });
    return res.data;
  },

  async syncGoogleCalendar(): Promise<GoogleCalendarSyncResponse> {
    const res = await apiPost<GoogleCalendarSyncResponse>(
      PLANNED_MODULE_ENDPOINTS.calendar.googleSync,
      {},
      { requiresAuth: true }
    );
    return res.data;
  },

  async startGoogleCalendarOAuth(): Promise<{ authorizationUrl: string; state: string }> {
    const res = await apiPost<{ authorizationUrl: string; state: string }>(
      PLANNED_MODULE_ENDPOINTS.calendar.googleOAuthStart,
      {},
      { requiresAuth: true }
    );
    return res.data;
  },
};
