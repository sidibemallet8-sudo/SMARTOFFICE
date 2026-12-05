import type {
  OutboxSyncOperation,
  SyncConnectionState,
} from '../../types/workspace';
import { ApiClientError, apiPost } from '../api/apiClient';
import { getStoredAccessToken } from '../api/tokenStorage';
import { recordTechnicalEvent } from '../diagnostics/liaBuffer';
import {
  listOutboxOperations,
  putOutboxOperation,
  removeOutboxOperation,
} from './indexedDbStore';

export interface SyncBatchResponse {
  acceptedIds: string[];
  conflicts?: Array<{
    operationId: string;
    reason: string;
    serverUpdatedAt: string;
  }>;
  serverTimestamp: string;
}

export interface SyncCycleResult {
  state: SyncConnectionState;
  pendingCount: number;
  syncedCount: number;
  lastError: string | null;
  checkedAt: string;
}

function generateOperationId(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export async function enqueueLocalSyncOperation(params: {
  userId: string;
  workspaceKey: string;
  entityType: OutboxSyncOperation['entityType'];
  entityId: string;
  action: 'upsert' | 'delete';
  payload: unknown;
}): Promise<OutboxSyncOperation> {
  const operation: OutboxSyncOperation = {
    id: generateOperationId(),
    userId: params.userId,
    workspaceKey: params.workspaceKey,
    entityType: params.entityType,
    entityId: params.entityId,
    action: params.action,
    payload: params.payload,
    updatedAt: new Date().toISOString(),
    attempts: 0,
  };
  await putOutboxOperation(operation);
  return operation;
}

/**
 * Exécute une tentative de synchronisation incrémentale vers le serveur FastAPI.
 * Règle de transparence : si le serveur ne répond pas ou n'expose pas encore la route
 * /me/workspace/sync, les données restent conservées localement dans IndexedDB et le statut
 * reflète honnêtement l'absence de synchronisation distante.
 */
export async function runIncrementalSyncCycle(
  userId: string
): Promise<SyncCycleResult> {
  const isOnline =
    typeof navigator === 'undefined' ? true : navigator.onLine;
  const operations = await listOutboxOperations(userId);
  const nowIso = new Date().toISOString();

  if (!isOnline) {
    return {
      state: 'offline',
      pendingCount: operations.length,
      syncedCount: 0,
      lastError: null,
      checkedAt: nowIso,
    };
  }

  if (operations.length === 0) {
    return {
      state: 'online',
      pendingCount: 0,
      syncedCount: 0,
      lastError: null,
      checkedAt: nowIso,
    };
  }

  const token = getStoredAccessToken();
  if (!token) {
    return {
      state: 'online',
      pendingCount: operations.length,
      syncedCount: 0,
      lastError: null,
      checkedAt: nowIso,
    };
  }

  try {
    const res = await apiPost<SyncBatchResponse>(
      '/me/workspace/sync',
      {
        operations,
        conflictPolicy: 'server_authoritative_with_conflict_copy',
      },
      { requiresAuth: true }
    );

    const accepted = new Set(res.data?.acceptedIds ?? []);
    for (const op of operations) {
      if (accepted.has(op.id)) {
        await removeOutboxOperation(op.id);
      }
    }

    const remaining = await listOutboxOperations(userId);
    return {
      state: remaining.length === 0 ? 'synced' : 'sync_error',
      pendingCount: remaining.length,
      syncedCount: accepted.size,
      lastError:
        remaining.length > 0
          ? 'Certaines opérations nécessitent une résolution de conflit.'
          : null,
      checkedAt: nowIso,
    };
  } catch (err) {
    const message =
      err instanceof ApiClientError
        ? err.message
        : 'Synchronisation distante indisponible pour le moment.';

    for (const op of operations) {
      await putOutboxOperation({
        ...op,
        attempts: op.attempts + 1,
        lastError: message,
      });
    }

    recordTechnicalEvent(
      'info',
      'syncEngine',
      `Synchronisation en attente (${operations.length} opération(s) conservée(s) localement) : ${message}`
    );

    return {
      state: 'sync_error',
      pendingCount: operations.length,
      syncedCount: 0,
      lastError: message,
      checkedAt: nowIso,
    };
  }
}
