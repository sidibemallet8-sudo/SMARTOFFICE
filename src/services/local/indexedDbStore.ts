import type { DriveFolder, WorkspaceDocument } from '../../types/drive';
import type {
  OutboxSyncOperation,
  PersonalChecklist,
  PersonalNote,
  PersonalTable,
  WorkspaceActivity,
  WorkspaceChannel,
  WorkspaceEvent,
  WorkspaceNotification,
  WorkspaceProject,
  WorkspaceTask,
  WorkspaceWorkflowRequest,
} from '../../types/workspace';

export interface LocalWorkspaceSnapshot {
  workspaceKey: string;
  userId: string;
  projects: WorkspaceProject[];
  tasks: WorkspaceTask[];
  folders: DriveFolder[];
  documents: WorkspaceDocument[];
  events: WorkspaceEvent[];
  notes: PersonalNote[];
  checklists: PersonalChecklist[];
  tables: PersonalTable[];
  workflowRequests: WorkspaceWorkflowRequest[];
  notifications: WorkspaceNotification[];
  activities: WorkspaceActivity[];
  channels: WorkspaceChannel[];
  updatedAt: string;
  lastSyncedAt: string | null;
}

export interface StoredFileBlobRecord {
  blobKey: string;
  userId: string;
  workspaceKey: string;
  documentId: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  blob: Blob;
  savedAt: string;
}

export interface LocalUserPreferences {
  userId: string;
  favoriteToolIds: string[];
  toolConfigs: Record<string, Record<string, string>>;
  deviceLabel?: string;
  rememberedAt?: string;
  updatedAt: string;
}

const DB_NAME = 'smartoffice_local_db_v1';
const DB_VERSION = 1;
const STORE_WORKSPACES = 'workspaces';
const STORE_FILE_BLOBS = 'fileBlobs';
const STORE_SYNC_OUTBOX = 'syncOutbox';
const STORE_PREFERENCES = 'preferences';

// Fallback mémoire si IndexedDB est indisponible (ex. SSR / Node tests)
const memoryWorkspaces = new Map<string, LocalWorkspaceSnapshot>();
const memoryBlobs = new Map<string, StoredFileBlobRecord>();
const memoryOutbox = new Map<string, OutboxSyncOperation>();
const memoryPrefs = new Map<string, LocalUserPreferences>();

function hasIndexedDb(): boolean {
  return typeof window !== 'undefined' && typeof window.indexedDB !== 'undefined';
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_WORKSPACES)) {
        const wsStore = db.createObjectStore(STORE_WORKSPACES, {
          keyPath: 'workspaceKey',
        });
        wsStore.createIndex('userId', 'userId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_FILE_BLOBS)) {
        const blobStore = db.createObjectStore(STORE_FILE_BLOBS, {
          keyPath: 'blobKey',
        });
        blobStore.createIndex('userId', 'userId', { unique: false });
        blobStore.createIndex('workspaceKey', 'workspaceKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_SYNC_OUTBOX)) {
        const outboxStore = db.createObjectStore(STORE_SYNC_OUTBOX, {
          keyPath: 'id',
        });
        outboxStore.createIndex('userId', 'userId', { unique: false });
        outboxStore.createIndex('workspaceKey', 'workspaceKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_PREFERENCES)) {
        db.createObjectStore(STORE_PREFERENCES, { keyPath: 'userId' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error ?? new Error('IndexedDB open error'));
  });
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export function buildWorkspaceKey(
  scope: 'personal_workspace' | 'organization_workspace',
  userId: string,
  organizationId?: string | null
): string {
  if (scope === 'organization_workspace' && organizationId) {
    return `org:${organizationId}:${userId}`;
  }
  return `personal:${userId}`;
}

export function createEmptySnapshot(
  workspaceKey: string,
  userId: string
): LocalWorkspaceSnapshot {
  return {
    workspaceKey,
    userId,
    projects: [],
    tasks: [],
    folders: [],
    documents: [],
    events: [],
    notes: [],
    checklists: [],
    tables: [],
    workflowRequests: [],
    notifications: [],
    activities: [],
    channels: [],
    updatedAt: new Date().toISOString(),
    lastSyncedAt: null,
  };
}

export async function loadWorkspaceSnapshot(
  workspaceKey: string,
  userId: string
): Promise<LocalWorkspaceSnapshot> {
  if (!hasIndexedDb()) {
    return (
      memoryWorkspaces.get(workspaceKey) ??
      createEmptySnapshot(workspaceKey, userId)
    );
  }
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_WORKSPACES, 'readonly');
    const store = tx.objectStore(STORE_WORKSPACES);
    const existing = await reqToPromise(
      store.get(workspaceKey) as IDBRequest<LocalWorkspaceSnapshot | undefined>
    );
    db.close();
    if (existing && existing.userId === userId) {
      return existing;
    }
    return createEmptySnapshot(workspaceKey, userId);
  } catch {
    return (
      memoryWorkspaces.get(workspaceKey) ??
      createEmptySnapshot(workspaceKey, userId)
    );
  }
}

export async function saveWorkspaceSnapshot(
  snapshot: LocalWorkspaceSnapshot
): Promise<void> {
  const updated: LocalWorkspaceSnapshot = {
    ...snapshot,
    updatedAt: new Date().toISOString(),
  };
  memoryWorkspaces.set(updated.workspaceKey, updated);

  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_WORKSPACES, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_WORKSPACES).put(updated));
    db.close();
  } catch {
    // Fallback mémoire déjà mis à jour
  }
}

export async function saveLocalFileBlob(
  record: StoredFileBlobRecord
): Promise<void> {
  memoryBlobs.set(record.blobKey, record);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_FILE_BLOBS, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_FILE_BLOBS).put(record));
    db.close();
  } catch {
    // Fallback mémoire
  }
}

export async function getLocalFileBlob(
  blobKey: string
): Promise<StoredFileBlobRecord | null> {
  if (!hasIndexedDb()) {
    return memoryBlobs.get(blobKey) ?? null;
  }
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_FILE_BLOBS, 'readonly');
    const record = await reqToPromise(
      tx.objectStore(STORE_FILE_BLOBS).get(blobKey) as IDBRequest<
        StoredFileBlobRecord | undefined
      >
    );
    db.close();
    return record ?? memoryBlobs.get(blobKey) ?? null;
  } catch {
    return memoryBlobs.get(blobKey) ?? null;
  }
}

export async function deleteLocalFileBlob(blobKey: string): Promise<void> {
  memoryBlobs.delete(blobKey);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_FILE_BLOBS, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_FILE_BLOBS).delete(blobKey));
    db.close();
  } catch {
    // ignore
  }
}

export async function listOutboxOperations(
  userId: string
): Promise<OutboxSyncOperation[]> {
  if (!hasIndexedDb()) {
    return Array.from(memoryOutbox.values()).filter(
      (op) => op.userId === userId
    );
  }
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_SYNC_OUTBOX, 'readonly');
    const index = tx.objectStore(STORE_SYNC_OUTBOX).index('userId');
    const items = await reqToPromise(
      index.getAll(userId) as IDBRequest<OutboxSyncOperation[]>
    );
    db.close();
    return Array.isArray(items) ? items : [];
  } catch {
    return Array.from(memoryOutbox.values()).filter(
      (op) => op.userId === userId
    );
  }
}

export async function putOutboxOperation(
  operation: OutboxSyncOperation
): Promise<void> {
  memoryOutbox.set(operation.id, operation);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_SYNC_OUTBOX, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_SYNC_OUTBOX).put(operation));
    db.close();
  } catch {
    // fallback mémoire
  }
}

export async function removeOutboxOperation(operationId: string): Promise<void> {
  memoryOutbox.delete(operationId);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_SYNC_OUTBOX, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_SYNC_OUTBOX).delete(operationId));
    db.close();
  } catch {
    // ignore
  }
}

export async function loadUserPreferences(
  userId: string
): Promise<LocalUserPreferences> {
  const fallback: LocalUserPreferences = {
    userId,
    favoriteToolIds: ['smart-meet', 'smart-mail'],
    toolConfigs: {},
    updatedAt: new Date().toISOString(),
  };

  if (!hasIndexedDb()) {
    return memoryPrefs.get(userId) ?? fallback;
  }
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_PREFERENCES, 'readonly');
    const found = await reqToPromise(
      tx.objectStore(STORE_PREFERENCES).get(userId) as IDBRequest<
        LocalUserPreferences | undefined
      >
    );
    db.close();
    return found ?? fallback;
  } catch {
    return memoryPrefs.get(userId) ?? fallback;
  }
}

export async function saveUserPreferences(
  prefs: LocalUserPreferences
): Promise<void> {
  const next = { ...prefs, updatedAt: new Date().toISOString() };
  memoryPrefs.set(next.userId, next);
  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(STORE_PREFERENCES, 'readwrite');
    await reqToPromise(tx.objectStore(STORE_PREFERENCES).put(next));
    db.close();
  } catch {
    // fallback mémoire
  }
}

/**
 * Purge complète des données locales d'un utilisateur (isolation multi-comptes à la déconnexion / réinitialisation).
 */
export async function purgeUserLocalData(userId: string): Promise<void> {
  for (const [key, val] of memoryWorkspaces.entries()) {
    if (val.userId === userId) memoryWorkspaces.delete(key);
  }
  for (const [key, val] of memoryBlobs.entries()) {
    if (val.userId === userId) memoryBlobs.delete(key);
  }
  for (const [key, val] of memoryOutbox.entries()) {
    if (val.userId === userId) memoryOutbox.delete(key);
  }
  memoryPrefs.delete(userId);

  if (!hasIndexedDb()) return;
  try {
    const db = await openDatabase();
    const tx = db.transaction(
      [STORE_WORKSPACES, STORE_FILE_BLOBS, STORE_SYNC_OUTBOX, STORE_PREFERENCES],
      'readwrite'
    );

    const purgeByIndex = async (storeName: string, keyField: string) => {
      const store = tx.objectStore(storeName);
      const index = store.index('userId');
      const items = await reqToPromise(index.getAll(userId) as IDBRequest<Array<Record<string, unknown>>>);
      for (const item of items) {
        const key = item[keyField];
        if (typeof key === 'string') {
          store.delete(key);
        }
      }
    };

    await Promise.all([
      purgeByIndex(STORE_WORKSPACES, 'workspaceKey'),
      purgeByIndex(STORE_FILE_BLOBS, 'blobKey'),
      purgeByIndex(STORE_SYNC_OUTBOX, 'id'),
      reqToPromise(tx.objectStore(STORE_PREFERENCES).delete(userId)),
    ]);

    db.close();
  } catch {
    // ignore
  }
}
