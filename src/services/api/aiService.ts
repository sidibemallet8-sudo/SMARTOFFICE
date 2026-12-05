import { apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export type AiCapabilityId =
  | 'doc-summary'
  | 'work-structuring'
  | 'flow-guidance';

export interface AiModuleStatusResponse {
  enabled: boolean;
  allowedCapabilities: AiCapabilityId[];
}

export interface AiAssistRequest {
  capability: AiCapabilityId;
  prompt: string;
  resourceId?: string;
}

export interface AiAssistResponse {
  capability: AiCapabilityId;
  answer: string;
  referencedResourceIds?: string[];
}

export const aiService = {
  async getStatus(organizationId: string): Promise<AiModuleStatusResponse> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<AiModuleStatusResponse>(
      PLANNED_MODULE_ENDPOINTS.ai.status(orgId),
      { requiresAuth: true }
    );
    return res.data;
  },

  async requestAssistance(
    organizationId: string,
    payload: AiAssistRequest
  ): Promise<AiAssistResponse> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<AiAssistResponse>(
      PLANNED_MODULE_ENDPOINTS.ai.assist(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },
};
