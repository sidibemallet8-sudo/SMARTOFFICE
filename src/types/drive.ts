export type OfficeEditorProvider = 'collabora' | 'onlyoffice';

export type DocumentAccessScope =
  | 'private'
  | 'team'
  | 'organization'
  | 'restricted';

export type DocumentSyncState =
  | 'local_only'
  | 'pending_sync'
  | 'synced'
  | 'error';

export interface DocumentVersion {
  versionNumber: string;
  updatedAt: string;
  authorName: string;
  sizeBytes: number;
}

export interface WorkspaceDocument {
  id: string;
  organizationId: string;
  workspaceScope?: 'personal_workspace' | 'organization_workspace';
  name: string;
  folderId: string;
  folderPath: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  updatedAt: string;
  ownerId: string;
  ownerName: string;
  accessScope: DocumentAccessScope;
  currentVersion: string;
  versions: DocumentVersion[];
  localBlobKey?: string;
  syncState?: DocumentSyncState;
}

export interface DriveFolder {
  id: string;
  organizationId: string;
  workspaceScope?: 'personal_workspace' | 'organization_workspace';
  name: string;
  parentId: string | null;
  createdAt?: string;
}

export interface OfficeEditorCapabilities {
  provider: OfficeEditorProvider;
  label: string;
  protocol: 'WOPI' | 'DocumentServer API';
  supportedKinds: Array<'document' | 'spreadsheet' | 'presentation'>;
  configured: boolean;
  choiceRetained?: boolean;
  documentServerUrlConfigured?: boolean;
  pendingReason?: string;
}
