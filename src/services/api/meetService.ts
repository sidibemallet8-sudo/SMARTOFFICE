import { MEET_API_URL, SERVICES_CONFIG } from '../../config/services';
import type {
  SmartMeetAccessRequest,
  SmartMeetEngineMode,
  SmartMeetRoom,
  SmartMeetRoomType,
  SmartMeetSecurityLevel,
} from '../../types/tools';
import { ApiClientError, apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS, PUBLIC_APP_CONFIG } from './config';
import { getGoogleOAuthStatus } from './oauthConnectors';
import { assertOrganizationId } from './serviceHelpers';

export interface CreateMeetRoomPayload {
  title: string;
  type: SmartMeetRoomType;
  scheduledFor?: string;
  securityLevel: SmartMeetSecurityLevel;
  invitedMemberIds: string[];
  engineMode?: SmartMeetEngineMode;
  externalMeetUrl?: string;
}

export interface MeetJoinTokenResponse {
  provider: 'livekit' | 'mediasoup' | 'jitsi';
  signalingUrl: string;
  roomName: string;
  participantToken: string;
  expiresAt: string;
}

export interface GoogleMeetExternalResponse {
  meetUrl: string;
  calendarEventId?: string;
  createdAt: string;
}

export interface MeetInfrastructureStatus {
  sfuConfigured: boolean;
  provider: 'livekit' | 'mediasoup' | 'jitsi' | 'unconfigured';
  signalingUrl: string;
  signalingValid: boolean;
  meetApiConfigured: boolean;
  livekitSdkInstalled: boolean;
  browserWebRtcSupported: boolean;
  browserDisplayMediaSupported: boolean;
  dualMode: {
    livekitReady: boolean;
    livekitBlockingReasons: string[];
    googleMeetOAuthReady: boolean;
    googleMeetBlockingReasons: string[];
  };
}

export function isValidGoogleMeetUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname.toLowerCase() === 'meet.google.com' &&
      parsed.pathname.length > 1
    );
  } catch {
    return false;
  }
}

export function getMeetInfrastructureStatus(): MeetInfrastructureStatus {
  const providerRaw = PUBLIC_APP_CONFIG.meetSfuProvider;
  const provider: MeetInfrastructureStatus['provider'] =
    providerRaw === 'livekit' ||
    providerRaw === 'mediasoup' ||
    providerRaw === 'jitsi'
      ? providerRaw
      : 'unconfigured';

  const hasBrowserMedia =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia);

  const hasDisplayMedia =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getDisplayMedia);

  const signalingValid = SERVICES_CONFIG.meetWs.isValid;
  const meetApiConfigured = SERVICES_CONFIG.meetApi.configured;
  const sfuConfigured = provider !== 'unconfigured' && signalingValid;

  const livekitBlockingReasons: string[] = [];
  if (provider !== 'livekit') {
    livekitBlockingReasons.push(
      'Variable VITE_MEET_SFU_PROVIDER non définie sur "livekit".'
    );
  }
  if (!signalingValid) {
    livekitBlockingReasons.push(
      SERVICES_CONFIG.meetWs.validationError ??
        'URL WebSocket LiveKit (VITE_MEET_WS_URL) non configurée.'
    );
  }
  if (!meetApiConfigured) {
    livekitBlockingReasons.push(
      'URL API SMART MEET (VITE_MEET_API_URL ou VITE_API_BASE_URL) requise pour obtenir un jeton LiveKit.'
    );
  }

  const googleOAuth = getGoogleOAuthStatus();
  const googleMeetBlockingReasons = [...googleOAuth.blockingReasons];

  return {
    sfuConfigured,
    provider,
    signalingUrl: SERVICES_CONFIG.meetWs.url,
    signalingValid,
    meetApiConfigured,
    livekitSdkInstalled: true,
    browserWebRtcSupported: hasBrowserMedia,
    browserDisplayMediaSupported: hasDisplayMedia,
    dualMode: {
      livekitReady:
        provider === 'livekit' && signalingValid && meetApiConfigured,
      livekitBlockingReasons,
      googleMeetOAuthReady: googleOAuth.readyForAuthLaunch,
      googleMeetBlockingReasons,
    },
  };
}

export const meetService = {
  getInfrastructureStatus: getMeetInfrastructureStatus,
  isValidGoogleMeetUrl,

  async listRooms(
    scope: 'personal_workspace' | 'organization_workspace',
    organizationId?: string | null
  ): Promise<SmartMeetRoom[]> {
    const endpoint =
      scope === 'organization_workspace'
        ? PLANNED_MODULE_ENDPOINTS.meet.rooms(assertOrganizationId(organizationId))
        : PLANNED_MODULE_ENDPOINTS.solo.meetRooms;
    const res = await apiGet<SmartMeetRoom[]>(endpoint, {
      requiresAuth: true,
      customBaseUrl: MEET_API_URL || undefined,
    });
    return Array.isArray(res.data) ? res.data : [];
  },

  async createRoom(
    scope: 'personal_workspace' | 'organization_workspace',
    payload: CreateMeetRoomPayload,
    organizationId?: string | null
  ): Promise<SmartMeetRoom> {
    if (
      payload.engineMode === 'google_meet' &&
      payload.externalMeetUrl &&
      !isValidGoogleMeetUrl(payload.externalMeetUrl)
    ) {
      throw new ApiClientError(
        'Le lien Google Meet externe doit commencer par https://meet.google.com/.'
      );
    }

    const endpoint =
      scope === 'organization_workspace'
        ? PLANNED_MODULE_ENDPOINTS.meet.rooms(assertOrganizationId(organizationId))
        : PLANNED_MODULE_ENDPOINTS.solo.meetRooms;
    const res = await apiPost<SmartMeetRoom>(endpoint, payload, {
      requiresAuth: true,
      customBaseUrl: MEET_API_URL || undefined,
    });
    return res.data;
  },

  async createGoogleMeetExternalLink(
    scope: 'personal_workspace' | 'organization_workspace',
    payload: { title: string; scheduledFor?: string },
    organizationId?: string | null
  ): Promise<GoogleMeetExternalResponse> {
    const google = getGoogleOAuthStatus();
    if (!google.readyForAuthLaunch) {
      throw new ApiClientError(google.blockingReasons.join(' '), {
        statusCode: 400,
      });
    }

    const endpoint =
      scope === 'organization_workspace'
        ? PLANNED_MODULE_ENDPOINTS.meet.orgGoogleMeet(
            assertOrganizationId(organizationId)
          )
        : PLANNED_MODULE_ENDPOINTS.meet.soloGoogleMeet;

    const res = await apiPost<GoogleMeetExternalResponse>(endpoint, payload, {
      requiresAuth: true,
      customBaseUrl: MEET_API_URL || undefined,
    });
    return res.data;
  },

  async requestJoinToken(
    organizationId: string,
    roomId: string
  ): Promise<MeetJoinTokenResponse> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<MeetJoinTokenResponse>(
      PLANNED_MODULE_ENDPOINTS.meet.joinToken(orgId, roomId),
      {},
      {
        requiresAuth: true,
        customBaseUrl: MEET_API_URL || undefined,
      }
    );
    return res.data;
  },

  async requestSoloJoinToken(roomId: string): Promise<MeetJoinTokenResponse> {
    const res = await apiPost<MeetJoinTokenResponse>(
      PLANNED_MODULE_ENDPOINTS.meet.soloJoinToken(roomId),
      {},
      {
        requiresAuth: true,
        customBaseUrl: MEET_API_URL || undefined,
      }
    );
    return res.data;
  },

  async listAccessRequests(
    organizationId: string,
    roomId: string
  ): Promise<SmartMeetAccessRequest[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<SmartMeetAccessRequest[]>(
      PLANNED_MODULE_ENDPOINTS.meet.accessRequests(orgId, roomId),
      {
        requiresAuth: true,
        customBaseUrl: MEET_API_URL || undefined,
      }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async decideAccessRequest(
    organizationId: string,
    roomId: string,
    requestId: string,
    decision: 'approved' | 'rejected'
  ): Promise<SmartMeetAccessRequest> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<SmartMeetAccessRequest>(
      PLANNED_MODULE_ENDPOINTS.meet.decideAccessRequest(
        orgId,
        roomId,
        requestId
      ),
      { decision },
      {
        requiresAuth: true,
        customBaseUrl: MEET_API_URL || undefined,
      }
    );
    return res.data;
  },
};
