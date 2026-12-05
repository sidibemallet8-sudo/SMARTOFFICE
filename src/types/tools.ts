import type { UserRole } from './roles';

export type ToolAvailabilityStatus =
  | 'available'
  | 'connected'
  | 'disconnected'
  | 'configuring'
  | 'in_development'
  | 'unavailable';

export type ToolCategory =
  | 'communication'
  | 'productivity'
  | 'documents'
  | 'ai_automation'
  | 'connectors';

export interface SmartToolDefinition {
  id: string;
  name: string;
  shortDescKey: string;
  category: ToolCategory;
  routePath?: string;
  externalProvider?: 'google' | 'microsoft' | 'livekit' | 'onlyoffice' | 'ollama' | 'docuseal';
  status: ToolAvailabilityStatus;
  supportsSolo: boolean;
  supportsOrganization: boolean;
  requiresBackendRoute?: boolean;
  configHintKey: string;
}

export type SmartMeetSecurityLevel =
  | 'private_invite'
  | 'host_approval'
  | 'department_only'
  | 'directors_only';

export type SmartMeetRoomType = 'instant' | 'scheduled';

export type SmartMeetEngineMode = 'livekit' | 'google_meet';

export interface SmartMeetRoom {
  id: string;
  workspaceKey: string;
  title: string;
  type: SmartMeetRoomType;
  scheduledFor?: string;
  securityLevel: SmartMeetSecurityLevel;
  hostId: string;
  hostName: string;
  invitedMemberIds: string[];
  status: 'scheduled' | 'ready' | 'ended';
  createdAt: string;
  engineMode?: SmartMeetEngineMode;
  externalMeetUrl?: string;
  sfuProvider?: 'livekit' | 'mediasoup' | 'jitsi' | 'unconfigured';
}

export interface SmartMeetAccessRequest {
  id: string;
  roomId: string;
  requesterId: string;
  requesterName: string;
  requesterRole?: UserRole;
  requestedAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface SmartMeetChatMessage {
  id: string;
  senderName: string;
  text: string;
  sentAt: string;
}

export type SmartMailProvider = 'gmail' | 'outlook';

export interface SmartMailAccount {
  id: string;
  provider: SmartMailProvider;
  email: string;
  displayName: string;
  status: 'connected' | 'disconnected' | 'token_expired';
  scopes: string[];
  connectedAt?: string;
}

export interface SmartMailMessage {
  id: string;
  accountId: string;
  folder: 'inbox' | 'sent' | 'drafts' | 'archive';
  from: string;
  to: string[];
  subject: string;
  snippet: string;
  bodyText: string;
  receivedAt: string;
  unread: boolean;
  attachments: Array<{ name: string; sizeBytes: number; mimeType: string }>;
}
