export type WorkspaceScopeType =
  | 'personal_workspace'
  | 'organization_workspace'
  | 'preview';

export type TaskStatus = 'todo' | 'in_progress' | 'done';
export type TaskPriority = 'high' | 'medium' | 'low';

export interface WorkspaceTask {
  id: string;
  organizationId: string;
  title: string;
  projectName?: string;
  assigneeId: string;
  assigneeName: string;
  dueDate: string;
  status: TaskStatus;
  priority: TaskPriority;
  updatedAt?: string;
}

export interface WorkspaceProject {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  department?: string;
  leadName: string;
  progress: number;
  dueDate: string;
  status: 'active' | 'at_risk' | 'planned' | 'completed';
  updatedAt?: string;
}

export interface WorkspaceWorkflowRequest {
  id: string;
  organizationId: string;
  reference: string;
  title: string;
  category: string;
  requesterId: string;
  requesterName: string;
  submittedAt: string;
  status: 'pending' | 'approved' | 'rejected';
}

export interface WorkspaceEvent {
  id: string;
  organizationId: string;
  title: string;
  dateLabel: string;
  timeRange: string;
  locationOrMode: string;
  category: string;
}

export interface WorkspaceNotification {
  id: string;
  organizationId: string;
  title: string;
  description: string;
  category: string;
  timestamp: string;
  read: boolean;
  targetPath: string;
}

export interface WorkspaceActivity {
  id: string;
  organizationId: string;
  actorName: string;
  action: string;
  target: string;
  modulePath: string;
  timestamp: string;
}

export interface WorkspaceChannel {
  id: string;
  organizationId: string;
  name: string;
  topic: string;
}

export interface PersonalNote {
  id: string;
  ownerId: string;
  title: string;
  content: string;
  category: string;
  pinned: boolean;
  updatedAt: string;
}

export interface PersonalChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface PersonalChecklist {
  id: string;
  ownerId: string;
  title: string;
  items: PersonalChecklistItem[];
  updatedAt: string;
}

export interface PersonalTable {
  id: string;
  ownerId: string;
  title: string;
  columns: string[];
  rows: string[][];
  updatedAt: string;
}

export interface PersonalWorkspaceData {
  ownerId: string;
  notes: PersonalNote[];
  checklists: PersonalChecklist[];
  tables: PersonalTable[];
  updatedAt: string;
}

export type SyncConnectionState =
  | 'online'
  | 'offline'
  | 'syncing'
  | 'synced'
  | 'sync_error';

export interface OutboxSyncOperation {
  id: string;
  userId: string;
  workspaceKey: string;
  entityType:
    | 'project'
    | 'task'
    | 'note'
    | 'checklist'
    | 'table'
    | 'event'
    | 'folder'
    | 'document'
    | 'preferences';
  entityId: string;
  action: 'upsert' | 'delete';
  payload: unknown;
  updatedAt: string;
  attempts: number;
  lastError?: string;
}
