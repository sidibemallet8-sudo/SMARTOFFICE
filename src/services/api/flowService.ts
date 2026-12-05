import type { WorkspaceWorkflowRequest } from '../../types/workspace';
import { apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export interface SubmitWorkflowRequestPayload {
  category: string;
  title: string;
  details?: string;
}

export interface WorkflowDecisionPayload {
  decision: 'approved' | 'rejected';
  comment?: string;
}

export const flowService = {
  async listRequests(
    organizationId: string
  ): Promise<WorkspaceWorkflowRequest[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceWorkflowRequest[]>(
      PLANNED_MODULE_ENDPOINTS.flow.requests(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async submitRequest(
    organizationId: string,
    payload: SubmitWorkflowRequestPayload
  ): Promise<WorkspaceWorkflowRequest> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<WorkspaceWorkflowRequest>(
      PLANNED_MODULE_ENDPOINTS.flow.requests(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },

  async decideRequest(
    organizationId: string,
    requestId: string,
    payload: WorkflowDecisionPayload
  ): Promise<WorkspaceWorkflowRequest> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<WorkspaceWorkflowRequest>(
      PLANNED_MODULE_ENDPOINTS.flow.decision(orgId, requestId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },
};
