import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  connectService,
  driveService,
  fetchCurrentUser,
  flowService,
  insightService,
  loginUserAccount,
  logoutUserAccount,
  notificationService,
  peopleService,
  workService,
  type BackendUserResponse,
} from '../services/api';
import {
  clearStoredAccessToken,
  getStoredAccessToken,
  subscribeUnauthorizedSession,
} from '../services/api/tokenStorage';
import { recordTechnicalEvent } from '../services/diagnostics/liaBuffer';
import {
  buildWorkspaceKey,
  createEmptySnapshot,
  deleteLocalFileBlob,
  listOutboxOperations,
  loadUserPreferences,
  loadWorkspaceSnapshot,
  purgeUserLocalData,
  saveLocalFileBlob,
  saveUserPreferences,
  saveWorkspaceSnapshot,
  type LocalWorkspaceSnapshot,
} from '../services/local/indexedDbStore';
import {
  enqueueLocalSyncOperation,
  runIncrementalSyncCycle,
} from '../services/local/syncEngine';
import {
  getPermissionsForRole,
  scopeByOrganization,
} from '../services/permissions/rbac';
import type { DriveFolder, WorkspaceDocument } from '../types/drive';
import type {
  InvitationRecord,
  OrganizationProfile,
  OrganizationType,
  WorkspaceMember,
} from '../types/organization';
import type { RolePermissions, UserRole } from '../types/roles';
import type {
  PersonalChecklist,
  PersonalNote,
  PersonalTable,
  SyncConnectionState,
  TaskPriority,
  WorkspaceActivity,
  WorkspaceChannel,
  WorkspaceEvent,
  WorkspaceNotification,
  WorkspaceProject,
  WorkspaceScopeType,
  WorkspaceTask,
  WorkspaceWorkflowRequest,
} from '../types/workspace';

export type SessionMode = 'unauthenticated' | 'preview' | 'authenticated';

export type WorkspaceDataStatus =
  | 'idle'
  | 'unconfigured'
  | 'loading'
  | 'ready'
  | 'unavailable';

export interface ActiveSessionProfile {
  mode: SessionMode;
  workspaceType: WorkspaceScopeType;
  /** Identifiant d'organisation vérifié et renvoyé par /auth/me (null si Mode Solo ou non configuré) */
  organizationId: string | null;
  organization: OrganizationProfile | null;
  member: WorkspaceMember | null;
  /** Rôle utilisé uniquement pour l'affichage UI (jamais une preuve d'autorisation serveur) */
  activeRole: UserRole;
  /** Indique si le rôle a été explicitement fourni et validé par le backend (/auth/me) */
  roleConfigured: boolean;
  /** Indique si organization_id a été explicitement fourni par le backend (/auth/me) */
  organizationConfigured: boolean;
  permissions: RolePermissions;
}

interface WorkspaceDataStore {
  projects: WorkspaceProject[];
  tasks: WorkspaceTask[];
  members: WorkspaceMember[];
  invitations: InvitationRecord[];
  documents: WorkspaceDocument[];
  folders: DriveFolder[];
  workflowRequests: WorkspaceWorkflowRequest[];
  events: WorkspaceEvent[];
  notifications: WorkspaceNotification[];
  activities: WorkspaceActivity[];
  channels: WorkspaceChannel[];
}

interface AuthContextValue {
  session: ActiveSessionProfile;
  isInitializingAuth: boolean;
  workspaceDataStatus: WorkspaceDataStatus;
  sessionExpiredNotice: string | null;
  clearSessionExpiredNotice: () => void;
  isEnteredWorkspace: boolean;
  isPreviewMode: boolean;
  isSoloMode: boolean;
  canSwitchToOrganization: boolean;
  switchWorkspaceType: (target: 'personal_workspace' | 'organization_workspace') => void;
  loginWithCredentials: (
    email: string,
    motDePasse: string
  ) => Promise<BackendUserResponse>;
  refreshWorkspaceData: () => Promise<void>;
  enterPreviewMode: (initialRole?: UserRole) => void;
  exitWorkspace: () => void;
  setPreviewRole: (role: UserRole) => void;
  /** Données réelles strictement filtrées par espace actif (Solo ou Organisation) */
  scopedData: WorkspaceDataStore;
  /** Données complètes Mode Solo (notes, listes, tableaux, dossiers, fichiers, calendrier) */
  personalData: LocalWorkspaceSnapshot;
  /** Actions Mode Solo persistées dans IndexedDB + file de synchronisation */
  createPersonalProject: (name: string, dueDate: string) => Promise<void>;
  createPersonalTask: (
    title: string,
    dueDate: string,
    priority: TaskPriority,
    projectName?: string
  ) => Promise<void>;
  togglePersonalTaskStatus: (taskId: string) => Promise<void>;
  createPersonalNote: (
    title: string,
    content: string,
    category?: string
  ) => Promise<void>;
  deletePersonalNote: (noteId: string) => Promise<void>;
  createPersonalChecklist: (title: string, firstItem?: string) => Promise<void>;
  addChecklistItem: (checklistId: string, text: string) => Promise<void>;
  toggleChecklistItem: (checklistId: string, itemId: string) => Promise<void>;
  createPersonalTable: (title: string, columns: string[]) => Promise<void>;
  addPersonalTableRow: (tableId: string, row: string[]) => Promise<void>;
  createPersonalEvent: (
    title: string,
    dateLabel: string,
    timeRange: string,
    locationOrMode?: string
  ) => Promise<void>;
  createPersonalFolder: (name: string, parentId: string | null) => Promise<DriveFolder>;
  savePersonalDriveFile: (
    file: File,
    folderId: string,
    folderPath: string
  ) => Promise<WorkspaceDocument>;
  deletePersonalDriveFile: (docId: string) => Promise<void>;
  /** Outils favoris persistés */
  favoriteToolIds: string[];
  toggleFavoriteTool: (toolId: string) => Promise<void>;
  /** État hors ligne & synchronisation incrémentale */
  syncState: SyncConnectionState;
  pendingSyncCount: number;
  lastSyncedAt: string | null;
  syncLastError: string | null;
  triggerSyncNow: () => Promise<void>;
  purgeCurrentUserLocalCache: () => Promise<void>;
  /** Onboarding guidé selon le rôle / mode */
  isOnboardingOpen: boolean;
  openOnboarding: () => void;
  closeOnboarding: () => void;
  hasSeenOnboardingForRole: (role: UserRole) => boolean;
}

const PREVIEW_STORAGE_KEY = 'smartoffice_preview_mode_v2';
const ONBOARDING_STORAGE_KEY = 'smartoffice_onboarding_seen_v2';
const WORKSPACE_PREF_KEY = 'smartoffice_workspace_pref_v1';

const VALID_USER_ROLES: readonly UserRole[] = [
  'owner',
  'admin',
  'director',
  'manager',
  'project_lead',
  'employee',
  'external',
];

const EMPTY_DATA_STORE: WorkspaceDataStore = {
  projects: [],
  tasks: [],
  members: [],
  invitations: [],
  documents: [],
  folders: [],
  workflowRequests: [],
  events: [],
  notifications: [],
  activities: [],
  channels: [],
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function generateId(prefix: string): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function getInitialPreviewFlag(): boolean {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(PREVIEW_STORAGE_KEY) === 'active';
}

function getSeenOnboardingRoles(): UserRole[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(ONBOARDING_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as UserRole[]) : [];
  } catch {
    return [];
  }
}

/**
 * Valide strictement le rôle retourné par /auth/me.
 * Aucun rôle administrateur ou directeur n'est attribué par défaut si le champ est absent.
 */
export function parseServerUserRole(
  rawRole: string | null | undefined
): UserRole | null {
  if (typeof rawRole !== 'string') return null;
  const normalized = rawRole.trim().toLowerCase() as UserRole;
  return VALID_USER_ROLES.includes(normalized) ? normalized : null;
}

function parseOrganizationFromUser(user: BackendUserResponse): {
  organizationId: string | null;
  organization: OrganizationProfile | null;
} {
  const rawId =
    (typeof user.organization_id === 'string' ? user.organization_id : '') ||
    (typeof user.organization?.id === 'string' ? user.organization.id : '');
  const organizationId = rawId.trim() || null;

  if (!organizationId) {
    return { organizationId: null, organization: null };
  }

  const orgSummary = user.organization;
  const orgName = (orgSummary?.name ?? orgSummary?.nom ?? '').trim();

  if (!orgSummary || !orgName) {
    return { organizationId, organization: null };
  }

  const organization: OrganizationProfile = {
    id: organizationId,
    name: orgName,
    type: (orgSummary.type as OrganizationType) ?? 'Entreprise privée',
    sector: orgSummary.sector ?? '',
    country: orgSummary.country ?? '',
    city: orgSummary.city ?? '',
    businessEmail: orgSummary.businessEmail ?? orgSummary.email ?? '',
  };

  return { organizationId, organization };
}

function mapBackendUserToMember(
  user: BackendUserResponse,
  resolvedRole: UserRole,
  organizationId: string | null
): WorkspaceMember {
  return {
    id: user.id,
    organizationId: organizationId ?? 'personal_workspace',
    firstName: user.prenom,
    lastName: user.nom,
    email: user.email,
    jobTitle: organizationId ? 'Compte SMARTOFFICE' : 'Mode Solo',
    role: resolvedRole,
    status: user.statut === 'actif' ? 'active' : 'suspended',
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<SessionMode>(() => {
    if (getStoredAccessToken()) {
      return 'unauthenticated';
    }
    return getInitialPreviewFlag() ? 'preview' : 'unauthenticated';
  });
  const [workspaceType, setWorkspaceType] = useState<WorkspaceScopeType>(() =>
    !getStoredAccessToken() && getInitialPreviewFlag()
      ? 'preview'
      : 'personal_workspace'
  );

  const [isInitializingAuth, setIsInitializingAuth] = useState<boolean>(() =>
    Boolean(getStoredAccessToken())
  );
  const [workspaceDataStatus, setWorkspaceDataStatus] =
    useState<WorkspaceDataStatus>('idle');
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<
    string | null
  >(null);

  const [activeRole, setActiveRole] = useState<UserRole>(() =>
    !getStoredAccessToken() && getInitialPreviewFlag() ? 'director' : 'employee'
  );
  const [roleConfigured, setRoleConfigured] = useState(false);
  const [organizationConfigured, setOrganizationConfigured] = useState(false);
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [organization, setOrganization] = useState<OrganizationProfile | null>(
    null
  );
  const [member, setMember] = useState<WorkspaceMember | null>(null);
  const [rawStore, setRawStore] =
    useState<WorkspaceDataStore>(EMPTY_DATA_STORE);

  const [personalData, setPersonalData] = useState<LocalWorkspaceSnapshot>(() =>
    createEmptySnapshot('personal:anonymous', 'anonymous')
  );
  const [favoriteToolIds, setFavoriteToolIds] = useState<string[]>([
    'smart-meet',
    'smart-mail',
  ]);
  const [syncState, setSyncState] = useState<SyncConnectionState>(() =>
    typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online'
  );
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [syncLastError, setSyncLastError] = useState<string | null>(null);

  const [seenOnboardingRoles, setSeenOnboardingRoles] = useState<UserRole[]>(
    getSeenOnboardingRoles
  );
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);

  const refreshSyncQueueStats = useCallback(async (userId: string) => {
    const ops = await listOutboxOperations(userId);
    setPendingSyncCount(ops.length);
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSyncState('offline');
    } else if (ops.length === 0) {
      setSyncState('online');
    }
  }, []);

  const loadWorkspaceDataForOrganization = useCallback(
    async (orgId: string): Promise<void> => {
      setWorkspaceDataStatus('loading');

      const results = await Promise.allSettled([
        peopleService.listMembers(orgId),
        peopleService.listInvitations(orgId),
        workService.listProjects(orgId),
        workService.listTasks(orgId),
        flowService.listRequests(orgId),
        driveService.listDocuments(orgId),
        driveService.listFolders(orgId),
        connectService.listChannels(orgId),
        notificationService.listNotifications(orgId),
        insightService.listActivities(orgId),
      ]);

      const [
        membersRes,
        invitationsRes,
        projectsRes,
        tasksRes,
        requestsRes,
        documentsRes,
        foldersRes,
        channelsRes,
        notificationsRes,
        activitiesRes,
      ] = results;

      const fulfilledCount = results.filter(
        (r) => r.status === 'fulfilled'
      ).length;

      setRawStore({
        members: membersRes.status === 'fulfilled' ? membersRes.value : [],
        invitations:
          invitationsRes.status === 'fulfilled' ? invitationsRes.value : [],
        projects: projectsRes.status === 'fulfilled' ? projectsRes.value : [],
        tasks: tasksRes.status === 'fulfilled' ? tasksRes.value : [],
        workflowRequests:
          requestsRes.status === 'fulfilled' ? requestsRes.value : [],
        documents:
          documentsRes.status === 'fulfilled' ? documentsRes.value : [],
        folders: foldersRes.status === 'fulfilled' ? foldersRes.value : [],
        channels: channelsRes.status === 'fulfilled' ? channelsRes.value : [],
        notifications:
          notificationsRes.status === 'fulfilled'
            ? notificationsRes.value
            : [],
        activities:
          activitiesRes.status === 'fulfilled' ? activitiesRes.value : [],
        events: [],
      });

      if (fulfilledCount === 0) {
        setWorkspaceDataStatus('unavailable');
        recordTechnicalEvent(
          'info',
          'authContext',
          'Les endpoints métiers multi-entreprises ne répondent pas encore sur le serveur.'
        );
      } else {
        setWorkspaceDataStatus('ready');
      }
    },
    []
  );

  const applyAuthenticatedProfile = useCallback(
    async (userProfile: BackendUserResponse) => {
      const serverRole = parseServerUserRole(userProfile.role);
      const hasServerRole = serverRole !== null;
      const effectiveRole: UserRole = serverRole ?? 'employee';

      const parsedOrg = parseOrganizationFromUser(userProfile);
      const hasServerOrg = Boolean(parsedOrg.organizationId);

      // Charger l'espace personnel Mode Solo depuis IndexedDB (isolé par userProfile.id)
      const soloKey = buildWorkspaceKey('personal_workspace', userProfile.id);
      const [soloSnapshot, userPrefs] = await Promise.all([
        loadWorkspaceSnapshot(soloKey, userProfile.id),
        loadUserPreferences(userProfile.id),
      ]);
      setPersonalData(soloSnapshot);
      setFavoriteToolIds(userPrefs.favoriteToolIds);
      setLastSyncedAt(soloSnapshot.lastSyncedAt);
      await refreshSyncQueueStats(userProfile.id);

      const storedPref =
        typeof window !== 'undefined'
          ? window.localStorage.getItem(WORKSPACE_PREF_KEY)
          : null;
      const resolvedWorkspaceType: WorkspaceScopeType =
        hasServerOrg && storedPref !== 'personal_workspace'
          ? 'organization_workspace'
          : 'personal_workspace';

      if (!hasServerOrg) {
        recordTechnicalEvent(
          'info',
          'authContext',
          'Utilisateur authentifié sans organization_id : ouverture automatique du Mode Solo (personal_workspace).'
        );
      }

      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(PREVIEW_STORAGE_KEY);
      }
      setSessionExpiredNotice(null);
      setActiveRole(effectiveRole);
      setRoleConfigured(hasServerRole);
      setOrganizationConfigured(hasServerOrg);
      setOrganizationId(parsedOrg.organizationId);
      setOrganization(parsedOrg.organization);
      setMember(
        mapBackendUserToMember(
          userProfile,
          effectiveRole,
          parsedOrg.organizationId
        )
      );
      setWorkspaceType(resolvedWorkspaceType);
      setMode('authenticated');

      if (parsedOrg.organizationId && resolvedWorkspaceType === 'organization_workspace') {
        await loadWorkspaceDataForOrganization(parsedOrg.organizationId);
      } else {
        setRawStore(EMPTY_DATA_STORE);
        setWorkspaceDataStatus(hasServerOrg ? 'ready' : 'ready');
      }
    },
    [loadWorkspaceDataForOrganization, refreshSyncQueueStats]
  );

  useEffect(() => {
    const existingToken = getStoredAccessToken();
    if (!existingToken) {
      setIsInitializingAuth(false);
      return;
    }

    let cancelled = false;

    fetchCurrentUser()
      .then((userProfile) => {
        if (cancelled) return;
        return applyAuthenticatedProfile(userProfile);
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredAccessToken();
        setMember(null);
        setOrganization(null);
        setOrganizationId(null);
        setRoleConfigured(false);
        setOrganizationConfigured(false);
        setActiveRole('employee');
        setRawStore(EMPTY_DATA_STORE);
        setWorkspaceDataStatus('idle');
        setWorkspaceType('personal_workspace');
        setMode('unauthenticated');
        setSessionExpiredNotice(
          'Votre session a expiré ou n’est plus valide. Veuillez vous reconnecter.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setIsInitializingAuth(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [applyAuthenticatedProfile]);

  useEffect(() => {
    return subscribeUnauthorizedSession(() => {
      setMember(null);
      setOrganization(null);
      setOrganizationId(null);
      setRoleConfigured(false);
      setOrganizationConfigured(false);
      setActiveRole('employee');
      setRawStore(EMPTY_DATA_STORE);
      setWorkspaceDataStatus('idle');
      setWorkspaceType('personal_workspace');
      setMode('unauthenticated');
      setIsOnboardingOpen(false);
      setSessionExpiredNotice(
        'Votre session a expiré. Veuillez vous reconnecter.'
      );
    });
  }, []);

  const triggerSyncNow = useCallback(async () => {
    const userId = member?.id;
    if (!userId) return;
    setSyncState('syncing');
    const result = await runIncrementalSyncCycle(userId);
    setSyncState(result.state);
    setPendingSyncCount(result.pendingCount);
    setSyncLastError(result.lastError);
    if (result.state === 'synced') {
      setLastSyncedAt(result.checkedAt);
    }
  }, [member?.id]);

  // Détection réseau en ligne / hors ligne et relance de synchronisation
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnline = () => {
      setSyncState('online');
      if (member?.id && mode === 'authenticated') {
        void triggerSyncNow();
      }
    };
    const handleOffline = () => {
      setSyncState('offline');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [member?.id, mode, triggerSyncNow]);

  const permissions = useMemo(
    () => getPermissionsForRole(activeRole),
    [activeRole]
  );

  const markOnboardingSeen = useCallback((role: UserRole) => {
    setSeenOnboardingRoles((prev) => {
      if (prev.includes(role)) return prev;
      const next = [...prev, role];
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(ONBOARDING_STORAGE_KEY, JSON.stringify(next));
      }
      return next;
    });
  }, []);

  const loginWithCredentials = useCallback(
    async (email: string, motDePasse: string): Promise<BackendUserResponse> => {
      const userProfile = await loginUserAccount({
        email: email.trim().toLowerCase(),
        mot_de_passe: motDePasse,
      });

      await applyAuthenticatedProfile(userProfile);
      return userProfile;
    },
    [applyAuthenticatedProfile]
  );

  const switchWorkspaceType = useCallback(
    (target: 'personal_workspace' | 'organization_workspace') => {
      if (mode !== 'authenticated') return;
      if (target === 'organization_workspace' && !organizationId) return;
      setWorkspaceType(target);
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(WORKSPACE_PREF_KEY, target);
      }
      if (target === 'organization_workspace' && organizationId) {
        void loadWorkspaceDataForOrganization(organizationId);
      }
    },
    [mode, organizationId, loadWorkspaceDataForOrganization]
  );

  const refreshWorkspaceData = useCallback(async () => {
    if (mode !== 'authenticated') return;
    if (workspaceType === 'personal_workspace') {
      if (member?.id) {
        const soloKey = buildWorkspaceKey('personal_workspace', member.id);
        const snap = await loadWorkspaceSnapshot(soloKey, member.id);
        setPersonalData(snap);
        await refreshSyncQueueStats(member.id);
      }
      return;
    }
    if (!organizationId) {
      setRawStore(EMPTY_DATA_STORE);
      setWorkspaceDataStatus('unconfigured');
      return;
    }
    await loadWorkspaceDataForOrganization(organizationId);
  }, [
    mode,
    workspaceType,
    member?.id,
    organizationId,
    loadWorkspaceDataForOrganization,
    refreshSyncQueueStats,
  ]);

  const mutatePersonalData = useCallback(
    async (
      mutator: (current: LocalWorkspaceSnapshot) => LocalWorkspaceSnapshot,
      syncOp?: {
        entityType:
          | 'project'
          | 'task'
          | 'note'
          | 'checklist'
          | 'table'
          | 'event'
          | 'folder'
          | 'document';
        entityId: string;
        action: 'upsert' | 'delete';
        payload: unknown;
      }
    ) => {
      const userId = member?.id ?? 'anonymous';
      const workspaceKey = buildWorkspaceKey('personal_workspace', userId);
      const next = mutator({
        ...personalData,
        workspaceKey,
        userId,
        updatedAt: new Date().toISOString(),
      });
      setPersonalData(next);
      await saveWorkspaceSnapshot(next);

      if (syncOp && mode === 'authenticated' && member?.id) {
        await enqueueLocalSyncOperation({
          userId: member.id,
          workspaceKey,
          entityType: syncOp.entityType,
          entityId: syncOp.entityId,
          action: syncOp.action,
          payload: syncOp.payload,
        });
        await refreshSyncQueueStats(member.id);
      }
    },
    [member?.id, mode, personalData, refreshSyncQueueStats]
  );

  const createPersonalProject = useCallback(
    async (name: string, dueDate: string) => {
      const cleanName = name.trim();
      if (!cleanName) return;
      const project: WorkspaceProject = {
        id: generateId('proj'),
        organizationId: 'personal_workspace',
        code: `SOLO-${String(personalData.projects.length + 1).padStart(2, '0')}`,
        name: cleanName,
        leadName: member ? `${member.firstName} ${member.lastName}` : 'Moi',
        progress: 0,
        dueDate: dueDate || 'Non définie',
        status: 'active',
        updatedAt: new Date().toISOString(),
      };
      await mutatePersonalData(
        (cur) => ({
          ...cur,
          projects: [project, ...cur.projects],
          activities: [
            {
              id: generateId('act'),
              organizationId: 'personal_workspace',
              actorName: project.leadName,
              action: 'Projet Solo créé',
              target: project.name,
              modulePath: '/work',
              timestamp: new Date().toLocaleTimeString(),
            },
            ...cur.activities.slice(0, 19),
          ],
        }),
        {
          entityType: 'project',
          entityId: project.id,
          action: 'upsert',
          payload: project,
        }
      );
    },
    [member, mutatePersonalData, personalData.projects.length]
  );

  const createPersonalTask = useCallback(
    async (
      title: string,
      dueDate: string,
      priority: TaskPriority,
      projectName?: string
    ) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const task: WorkspaceTask = {
        id: generateId('task'),
        organizationId: 'personal_workspace',
        title: cleanTitle,
        projectName: projectName?.trim() || undefined,
        assigneeId: member?.id ?? 'solo',
        assigneeName: member ? `${member.firstName} ${member.lastName}` : 'Moi',
        dueDate: dueDate || 'Aujourd’hui',
        status: 'todo',
        priority,
        updatedAt: new Date().toISOString(),
      };
      await mutatePersonalData(
        (cur) => ({ ...cur, tasks: [task, ...cur.tasks] }),
        {
          entityType: 'task',
          entityId: task.id,
          action: 'upsert',
          payload: task,
        }
      );
    },
    [member, mutatePersonalData]
  );

  const togglePersonalTaskStatus = useCallback(
    async (taskId: string) => {
      let updatedTask: WorkspaceTask | undefined;
      await mutatePersonalData((cur) => {
        const tasks = cur.tasks.map((t) => {
          if (t.id !== taskId) return t;
          const nextStatus: WorkspaceTask['status'] =
            t.status === 'done' ? 'todo' : 'done';
          updatedTask = {
            ...t,
            status: nextStatus,
            updatedAt: new Date().toISOString(),
          };
          return updatedTask;
        });
        return { ...cur, tasks };
      });
      if (updatedTask && mode === 'authenticated' && member?.id) {
        await enqueueLocalSyncOperation({
          userId: member.id,
          workspaceKey: buildWorkspaceKey('personal_workspace', member.id),
          entityType: 'task',
          entityId: updatedTask.id,
          action: 'upsert',
          payload: updatedTask,
        });
        await refreshSyncQueueStats(member.id);
      }
    },
    [member?.id, mode, mutatePersonalData, refreshSyncQueueStats]
  );

  const createPersonalNote = useCallback(
    async (title: string, content: string, category = 'Général') => {
      const cleanTitle = title.trim();
      if (!cleanTitle && !content.trim()) return;
      const note: PersonalNote = {
        id: generateId('note'),
        ownerId: member?.id ?? 'solo',
        title: cleanTitle || 'Note rapide',
        content: content.trim(),
        category,
        pinned: false,
        updatedAt: new Date().toISOString(),
      };
      await mutatePersonalData(
        (cur) => ({ ...cur, notes: [note, ...cur.notes] }),
        {
          entityType: 'note',
          entityId: note.id,
          action: 'upsert',
          payload: note,
        }
      );
    },
    [member?.id, mutatePersonalData]
  );

  const deletePersonalNote = useCallback(
    async (noteId: string) => {
      await mutatePersonalData(
        (cur) => ({
          ...cur,
          notes: cur.notes.filter((n) => n.id !== noteId),
        }),
        {
          entityType: 'note',
          entityId: noteId,
          action: 'delete',
          payload: { id: noteId },
        }
      );
    },
    [mutatePersonalData]
  );

  const createPersonalChecklist = useCallback(
    async (title: string, firstItem?: string) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const checklist: PersonalChecklist = {
        id: generateId('list'),
        ownerId: member?.id ?? 'solo',
        title: cleanTitle,
        items: firstItem?.trim()
          ? [{ id: generateId('item'), text: firstItem.trim(), done: false }]
          : [],
        updatedAt: new Date().toISOString(),
      };
      await mutatePersonalData(
        (cur) => ({ ...cur, checklists: [checklist, ...cur.checklists] }),
        {
          entityType: 'checklist',
          entityId: checklist.id,
          action: 'upsert',
          payload: checklist,
        }
      );
    },
    [member?.id, mutatePersonalData]
  );

  const addChecklistItem = useCallback(
    async (checklistId: string, text: string) => {
      const clean = text.trim();
      if (!clean) return;
      let updatedChecklist: PersonalChecklist | undefined;
      await mutatePersonalData((cur) => {
        const checklists = cur.checklists.map((cl) => {
          if (cl.id !== checklistId) return cl;
          updatedChecklist = {
            ...cl,
            items: [
              ...cl.items,
              { id: generateId('item'), text: clean, done: false },
            ],
            updatedAt: new Date().toISOString(),
          };
          return updatedChecklist;
        });
        return { ...cur, checklists };
      });
      if (updatedChecklist && mode === 'authenticated' && member?.id) {
        await enqueueLocalSyncOperation({
          userId: member.id,
          workspaceKey: buildWorkspaceKey('personal_workspace', member.id),
          entityType: 'checklist',
          entityId: updatedChecklist.id,
          action: 'upsert',
          payload: updatedChecklist,
        });
        await refreshSyncQueueStats(member.id);
      }
    },
    [member?.id, mode, mutatePersonalData, refreshSyncQueueStats]
  );

  const toggleChecklistItem = useCallback(
    async (checklistId: string, itemId: string) => {
      let updatedChecklist: PersonalChecklist | undefined;
      await mutatePersonalData((cur) => {
        const checklists = cur.checklists.map((cl) => {
          if (cl.id !== checklistId) return cl;
          updatedChecklist = {
            ...cl,
            items: cl.items.map((it) =>
              it.id === itemId ? { ...it, done: !it.done } : it
            ),
            updatedAt: new Date().toISOString(),
          };
          return updatedChecklist;
        });
        return { ...cur, checklists };
      });
      if (updatedChecklist && mode === 'authenticated' && member?.id) {
        await enqueueLocalSyncOperation({
          userId: member.id,
          workspaceKey: buildWorkspaceKey('personal_workspace', member.id),
          entityType: 'checklist',
          entityId: updatedChecklist.id,
          action: 'upsert',
          payload: updatedChecklist,
        });
        await refreshSyncQueueStats(member.id);
      }
    },
    [member?.id, mode, mutatePersonalData, refreshSyncQueueStats]
  );

  const createPersonalTable = useCallback(
    async (title: string, columns: string[]) => {
      const cleanTitle = title.trim();
      const cleanCols = columns.map((c) => c.trim()).filter(Boolean);
      if (!cleanTitle || cleanCols.length === 0) return;
      const table: PersonalTable = {
        id: generateId('tbl'),
        ownerId: member?.id ?? 'solo',
        title: cleanTitle,
        columns: cleanCols,
        rows: [],
        updatedAt: new Date().toISOString(),
      };
      await mutatePersonalData(
        (cur) => ({ ...cur, tables: [table, ...cur.tables] }),
        {
          entityType: 'table',
          entityId: table.id,
          action: 'upsert',
          payload: table,
        }
      );
    },
    [member?.id, mutatePersonalData]
  );

  const addPersonalTableRow = useCallback(
    async (tableId: string, row: string[]) => {
      let updatedTable: PersonalTable | undefined;
      await mutatePersonalData((cur) => {
        const tables = cur.tables.map((t) => {
          if (t.id !== tableId) return t;
          updatedTable = {
            ...t,
            rows: [...t.rows, row],
            updatedAt: new Date().toISOString(),
          };
          return updatedTable;
        });
        return { ...cur, tables };
      });
      if (updatedTable && mode === 'authenticated' && member?.id) {
        await enqueueLocalSyncOperation({
          userId: member.id,
          workspaceKey: buildWorkspaceKey('personal_workspace', member.id),
          entityType: 'table',
          entityId: updatedTable.id,
          action: 'upsert',
          payload: updatedTable,
        });
        await refreshSyncQueueStats(member.id);
      }
    },
    [member?.id, mode, mutatePersonalData, refreshSyncQueueStats]
  );

  const createPersonalEvent = useCallback(
    async (
      title: string,
      dateLabel: string,
      timeRange: string,
      locationOrMode = 'Espace Solo'
    ) => {
      const cleanTitle = title.trim();
      if (!cleanTitle) return;
      const event: WorkspaceEvent = {
        id: generateId('evt'),
        organizationId: 'personal_workspace',
        title: cleanTitle,
        dateLabel: dateLabel.trim() || 'À planifier',
        timeRange: timeRange.trim() || 'Journée',
        locationOrMode,
        category: 'Personnel',
      };
      await mutatePersonalData(
        (cur) => ({ ...cur, events: [event, ...cur.events] }),
        {
          entityType: 'event',
          entityId: event.id,
          action: 'upsert',
          payload: event,
        }
      );
    },
    [mutatePersonalData]
  );

  const createPersonalFolder = useCallback(
    async (name: string, parentId: string | null): Promise<DriveFolder> => {
      const folder: DriveFolder = {
        id: generateId('fld'),
        organizationId: 'personal_workspace',
        workspaceScope: 'personal_workspace',
        name: name.trim(),
        parentId,
        createdAt: new Date().toISOString(),
      };
      await mutatePersonalData(
        (cur) => ({ ...cur, folders: [...cur.folders, folder] }),
        {
          entityType: 'folder',
          entityId: folder.id,
          action: 'upsert',
          payload: folder,
        }
      );
      return folder;
    },
    [mutatePersonalData]
  );

  const savePersonalDriveFile = useCallback(
    async (
      file: File,
      folderId: string,
      folderPath: string
    ): Promise<WorkspaceDocument> => {
      const userId = member?.id ?? 'anonymous';
      const workspaceKey = buildWorkspaceKey('personal_workspace', userId);
      const docId = generateId('doc');
      const blobKey = `${workspaceKey}:${docId}`;
      const ext = file.name.includes('.')
        ? file.name.split('.').pop()?.toLowerCase() ?? ''
        : '';

      await saveLocalFileBlob({
        blobKey,
        userId,
        workspaceKey,
        documentId: docId,
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: file.size,
        blob: file,
        savedAt: new Date().toISOString(),
      });

      const now = new Date().toISOString();
      const doc: WorkspaceDocument = {
        id: docId,
        organizationId: 'personal_workspace',
        workspaceScope: 'personal_workspace',
        name: file.name,
        folderId,
        folderPath,
        mimeType: file.type || 'application/octet-stream',
        extension: ext,
        sizeBytes: file.size,
        updatedAt: now,
        ownerId: userId,
        ownerName: member ? `${member.firstName} ${member.lastName}` : 'Moi',
        accessScope: 'private',
        currentVersion: '1.0',
        versions: [
          {
            versionNumber: '1.0',
            updatedAt: now,
            authorName: member
              ? `${member.firstName} ${member.lastName}`
              : 'Moi',
            sizeBytes: file.size,
          },
        ],
        localBlobKey: blobKey,
        syncState: 'local_only',
      };

      await mutatePersonalData(
        (cur) => ({ ...cur, documents: [doc, ...cur.documents] }),
        {
          entityType: 'document',
          entityId: doc.id,
          action: 'upsert',
          payload: { ...doc, localBlobKey: undefined },
        }
      );

      return doc;
    },
    [member, mutatePersonalData]
  );

  const deletePersonalDriveFile = useCallback(
    async (docId: string) => {
      const target = personalData.documents.find((d) => d.id === docId);
      if (target?.localBlobKey) {
        await deleteLocalFileBlob(target.localBlobKey);
      }
      await mutatePersonalData(
        (cur) => ({
          ...cur,
          documents: cur.documents.filter((d) => d.id !== docId),
        }),
        {
          entityType: 'document',
          entityId: docId,
          action: 'delete',
          payload: { id: docId },
        }
      );
    },
    [mutatePersonalData, personalData.documents]
  );

  const toggleFavoriteTool = useCallback(
    async (toolId: string) => {
      const nextFavs = favoriteToolIds.includes(toolId)
        ? favoriteToolIds.filter((id) => id !== toolId)
        : [...favoriteToolIds, toolId];
      setFavoriteToolIds(nextFavs);
      if (member?.id) {
        const currentPrefs = await loadUserPreferences(member.id);
        const savedPrefs = {
          ...currentPrefs,
          favoriteToolIds: nextFavs,
          updatedAt: new Date().toISOString(),
        };
        await saveUserPreferences(savedPrefs);
        if (mode === 'authenticated') {
          await enqueueLocalSyncOperation({
            userId: member.id,
            workspaceKey: buildWorkspaceKey('personal_workspace', member.id),
            entityType: 'preferences',
            entityId: member.id,
            action: 'upsert',
            payload: savedPrefs,
          });
          await refreshSyncQueueStats(member.id);
        }
      }
    },
    [favoriteToolIds, member?.id, mode, refreshSyncQueueStats]
  );

  const purgeCurrentUserLocalCache = useCallback(async () => {
    const userId = member?.id ?? 'anonymous';
    await purgeUserLocalData(userId);
    const soloKey = buildWorkspaceKey('personal_workspace', userId);
    setPersonalData(createEmptySnapshot(soloKey, userId));
    setPendingSyncCount(0);
    setLastSyncedAt(null);
  }, [member?.id]);

  const enterPreviewMode = useCallback(
    (initialRole: UserRole = 'director') => {
      clearStoredAccessToken();
      setMember(null);
      setOrganization(null);
      setOrganizationId(null);
      setRoleConfigured(false);
      setOrganizationConfigured(false);
      setRawStore(EMPTY_DATA_STORE);
      setWorkspaceDataStatus('idle');
      setSessionExpiredNotice(null);
      setActiveRole(initialRole);
      setWorkspaceType('preview');
      setMode('preview');
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(PREVIEW_STORAGE_KEY, 'active');
      }
      if (!seenOnboardingRoles.includes(initialRole)) {
        setIsOnboardingOpen(true);
      }
    },
    [seenOnboardingRoles]
  );

  const exitWorkspace = useCallback(() => {
    logoutUserAccount();
    setMember(null);
    setOrganization(null);
    setOrganizationId(null);
    setRoleConfigured(false);
    setOrganizationConfigured(false);
    setActiveRole('employee');
    setRawStore(EMPTY_DATA_STORE);
    setPersonalData(createEmptySnapshot('personal:anonymous', 'anonymous'));
    setWorkspaceDataStatus('idle');
    setWorkspaceType('personal_workspace');
    setMode('unauthenticated');
    setIsOnboardingOpen(false);
    if (typeof window !== 'undefined') {
      window.localStorage.removeItem(PREVIEW_STORAGE_KEY);
    }
  }, []);

  const setPreviewRole = useCallback(
    (role: UserRole) => {
      if (mode === 'preview') {
        setActiveRole(role);
      }
    },
    [mode]
  );

  const clearSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(null);
  }, []);

  const openOnboarding = useCallback(() => {
    setIsOnboardingOpen(true);
  }, []);

  const closeOnboarding = useCallback(() => {
    setIsOnboardingOpen(false);
    markOnboardingSeen(activeRole);
  }, [activeRole, markOnboardingSeen]);

  const hasSeenOnboardingForRole = useCallback(
    (role: UserRole) => seenOnboardingRoles.includes(role),
    [seenOnboardingRoles]
  );

  const scopedData = useMemo<WorkspaceDataStore>(() => {
    if (mode === 'authenticated' && workspaceType === 'personal_workspace') {
      return {
        projects: personalData.projects,
        tasks: personalData.tasks,
        members: member ? [member] : [],
        invitations: [],
        documents: personalData.documents,
        folders: personalData.folders,
        workflowRequests: [],
        events: personalData.events,
        notifications: personalData.notifications,
        activities: personalData.activities,
        channels: [],
      };
    }

    const activeOrgId = organizationId ?? organization?.id;
    return {
      projects: scopeByOrganization(rawStore.projects, activeOrgId),
      tasks: scopeByOrganization(rawStore.tasks, activeOrgId),
      members: scopeByOrganization(rawStore.members, activeOrgId),
      invitations: scopeByOrganization(rawStore.invitations, activeOrgId),
      documents: scopeByOrganization(rawStore.documents, activeOrgId),
      folders: scopeByOrganization(rawStore.folders, activeOrgId),
      workflowRequests: scopeByOrganization(
        rawStore.workflowRequests,
        activeOrgId
      ),
      events: scopeByOrganization(rawStore.events, activeOrgId),
      notifications: scopeByOrganization(rawStore.notifications, activeOrgId),
      activities: scopeByOrganization(rawStore.activities, activeOrgId),
      channels: scopeByOrganization(rawStore.channels, activeOrgId),
    };
  }, [
    mode,
    workspaceType,
    personalData,
    member,
    rawStore,
    organizationId,
    organization,
  ]);

  const session = useMemo<ActiveSessionProfile>(
    () => ({
      mode,
      workspaceType,
      organizationId,
      organization,
      member,
      activeRole,
      roleConfigured,
      organizationConfigured,
      permissions,
    }),
    [
      mode,
      workspaceType,
      organizationId,
      organization,
      member,
      activeRole,
      roleConfigured,
      organizationConfigured,
      permissions,
    ]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isInitializingAuth,
      workspaceDataStatus,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      isEnteredWorkspace: mode !== 'unauthenticated',
      isPreviewMode: mode === 'preview',
      isSoloMode: mode === 'authenticated' && workspaceType === 'personal_workspace',
      canSwitchToOrganization: Boolean(organizationId),
      switchWorkspaceType,
      loginWithCredentials,
      refreshWorkspaceData,
      enterPreviewMode,
      exitWorkspace,
      setPreviewRole,
      scopedData,
      personalData,
      createPersonalProject,
      createPersonalTask,
      togglePersonalTaskStatus,
      createPersonalNote,
      deletePersonalNote,
      createPersonalChecklist,
      addChecklistItem,
      toggleChecklistItem,
      createPersonalTable,
      addPersonalTableRow,
      createPersonalEvent,
      createPersonalFolder,
      savePersonalDriveFile,
      deletePersonalDriveFile,
      favoriteToolIds,
      toggleFavoriteTool,
      syncState,
      pendingSyncCount,
      lastSyncedAt,
      syncLastError,
      triggerSyncNow,
      purgeCurrentUserLocalCache,
      isOnboardingOpen,
      openOnboarding,
      closeOnboarding,
      hasSeenOnboardingForRole,
    }),
    [
      session,
      isInitializingAuth,
      workspaceDataStatus,
      sessionExpiredNotice,
      clearSessionExpiredNotice,
      mode,
      workspaceType,
      organizationId,
      switchWorkspaceType,
      loginWithCredentials,
      refreshWorkspaceData,
      enterPreviewMode,
      exitWorkspace,
      setPreviewRole,
      scopedData,
      personalData,
      createPersonalProject,
      createPersonalTask,
      togglePersonalTaskStatus,
      createPersonalNote,
      deletePersonalNote,
      createPersonalChecklist,
      addChecklistItem,
      toggleChecklistItem,
      createPersonalTable,
      addPersonalTableRow,
      createPersonalEvent,
      createPersonalFolder,
      savePersonalDriveFile,
      deletePersonalDriveFile,
      favoriteToolIds,
      toggleFavoriteTool,
      syncState,
      pendingSyncCount,
      lastSyncedAt,
      syncLastError,
      triggerSyncNow,
      purgeCurrentUserLocalCache,
      isOnboardingOpen,
      openOnboarding,
      closeOnboarding,
      hasSeenOnboardingForRole,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth doit être utilisé à l’intérieur de AuthProvider.');
  }
  return ctx;
}
