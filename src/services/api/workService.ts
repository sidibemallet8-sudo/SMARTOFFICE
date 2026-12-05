import type {
  TaskPriority,
  TaskStatus,
  WorkspaceProject,
  WorkspaceTask,
} from '../../types/workspace';
import { apiGet, apiPatch, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export interface CreateProjectRequest {
  name: string;
  department?: string;
  dueDate?: string;
}

export interface CreateTaskRequest {
  title: string;
  projectId?: string;
  assigneeId?: string;
  dueDate?: string;
  priority?: TaskPriority;
}

export const workService = {
  async listProjects(organizationId: string): Promise<WorkspaceProject[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceProject[]>(
      PLANNED_MODULE_ENDPOINTS.work.projects(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async createProject(
    organizationId: string,
    payload: CreateProjectRequest
  ): Promise<WorkspaceProject> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<WorkspaceProject>(
      PLANNED_MODULE_ENDPOINTS.work.projects(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },

  async listTasks(organizationId: string): Promise<WorkspaceTask[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceTask[]>(
      PLANNED_MODULE_ENDPOINTS.work.tasks(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async createTask(
    organizationId: string,
    payload: CreateTaskRequest
  ): Promise<WorkspaceTask> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<WorkspaceTask>(
      PLANNED_MODULE_ENDPOINTS.work.tasks(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },

  async updateTaskStatus(
    organizationId: string,
    taskId: string,
    status: TaskStatus
  ): Promise<WorkspaceTask> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPatch<WorkspaceTask>(
      PLANNED_MODULE_ENDPOINTS.work.taskDetail(orgId, taskId),
      { status },
      { requiresAuth: true }
    );
    return res.data;
  },
};
