import type {
  DocumentAccessScope,
  DriveFolder,
  OfficeEditorProvider,
  WorkspaceDocument,
} from '../../types/drive';
import { ApiClientError, apiDelete, apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { getOfficeEditorCapabilities } from './driveContracts';
import { assertOrganizationId } from './serviceHelpers';

export interface UploadIntentRequest {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  folderId?: string;
  accessScope: DocumentAccessScope;
}

export interface UploadIntentResponse {
  documentId: string;
  uploadUrl: string;
  method?: 'PUT' | 'POST';
  expiresAt: string;
}

export interface OfficeSessionResponse {
  provider: OfficeEditorProvider;
  editorUrl: string;
  accessToken?: string;
  expiresAt: string;
}

export interface DriveDownloadResponse {
  downloadUrl: string;
  fileName: string;
  expiresAt: string;
}

export const ALLOWED_DRIVE_EXTENSIONS = new Set([
  'pdf',
  'doc',
  'docx',
  'odt',
  'xls',
  'xlsx',
  'ods',
  'csv',
  'ppt',
  'pptx',
  'odp',
  'txt',
  'md',
  'json',
  'png',
  'jpg',
  'jpeg',
  'webp',
  'svg',
  'zip',
]);

export const MAX_LOCAL_SOLO_FILE_BYTES = 25 * 1024 * 1024; // 25 Mo pour stockage IndexedDB

export function validateDriveFileSelection(file: File): {
  valid: boolean;
  extension: string;
  error?: string;
} {
  const parts = file.name.split('.');
  const extension = parts.length > 1 ? parts[parts.length - 1].toLowerCase() : '';

  if (!extension || !ALLOWED_DRIVE_EXTENSIONS.has(extension)) {
    return {
      valid: false,
      extension,
      error: `Format de fichier non autorisé (.${extension || 'inconnu'}). Formats acceptés : PDF, Office/ODF, texte, CSV, JSON, images, ZIP.`,
    };
  }

  if (file.size <= 0) {
    return {
      valid: false,
      extension,
      error: 'Le fichier sélectionné est vide (0 octet).',
    };
  }

  if (file.size > MAX_LOCAL_SOLO_FILE_BYTES) {
    return {
      valid: false,
      extension,
      error: 'La taille du fichier dépasse la limite de 25 Mo par fichier.',
    };
  }

  return { valid: true, extension };
}

export const driveService = {
  getEditorCapabilities: getOfficeEditorCapabilities,

  async listFolders(organizationId: string): Promise<DriveFolder[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<DriveFolder[]>(
      PLANNED_MODULE_ENDPOINTS.drive.folders(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async createFolder(
    organizationId: string,
    payload: { name: string; parentId: string | null }
  ): Promise<DriveFolder> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<DriveFolder>(
      PLANNED_MODULE_ENDPOINTS.drive.folders(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },

  async listDocuments(organizationId: string): Promise<WorkspaceDocument[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceDocument[]>(
      PLANNED_MODULE_ENDPOINTS.drive.documents(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async requestUploadIntent(
    organizationId: string,
    payload: UploadIntentRequest
  ): Promise<UploadIntentResponse> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<UploadIntentResponse>(
      PLANNED_MODULE_ENDPOINTS.drive.uploadIntent(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },

  async uploadBinaryToSignedUrl(
    uploadUrl: string,
    file: File,
    method: 'PUT' | 'POST' = 'PUT'
  ): Promise<void> {
    let parsed: URL;
    try {
      parsed = new URL(uploadUrl);
    } catch {
      throw new ApiClientError('URL de téléversement invalide fournie par le serveur.');
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new ApiClientError('Protocole de téléversement non autorisé.');
    }

    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 30000);
    try {
      const body =
        method === 'POST'
          ? (() => {
              const fd = new FormData();
              fd.append('file', file);
              return fd;
            })()
          : file;

      const headers: Record<string, string> =
        method === 'PUT'
          ? { 'Content-Type': file.type || 'application/octet-stream' }
          : {};

      const response = await fetch(uploadUrl, {
        method,
        headers,
        body,
        signal: controller.signal,
      });

      if (!response.ok) {
        throw new ApiClientError(
          `Échec du transfert binaire (HTTP ${response.status}).`,
          { statusCode: response.status }
        );
      }
    } finally {
      globalThis.clearTimeout(timer);
    }
  },

  async confirmUpload(
    organizationId: string,
    documentId: string
  ): Promise<WorkspaceDocument> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<WorkspaceDocument>(
      PLANNED_MODULE_ENDPOINTS.drive.confirmUpload(orgId, documentId),
      {},
      { requiresAuth: true }
    );
    return res.data;
  },

  async getDownloadUrl(
    organizationId: string,
    documentId: string
  ): Promise<DriveDownloadResponse> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<DriveDownloadResponse>(
      PLANNED_MODULE_ENDPOINTS.drive.downloadUrl(orgId, documentId),
      { requiresAuth: true }
    );
    return res.data;
  },

  async deleteDocument(
    organizationId: string,
    documentId: string
  ): Promise<void> {
    const orgId = assertOrganizationId(organizationId);
    await apiDelete(
      PLANNED_MODULE_ENDPOINTS.drive.documentDetail(orgId, documentId),
      { requiresAuth: true }
    );
  },

  async createOfficeSession(
    organizationId: string,
    documentId: string
  ): Promise<OfficeSessionResponse> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<OfficeSessionResponse>(
      PLANNED_MODULE_ENDPOINTS.drive.officeSession(orgId, documentId),
      {},
      { requiresAuth: true }
    );
    return res.data;
  },
};
