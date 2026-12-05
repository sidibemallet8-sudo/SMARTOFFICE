import type { InvitationRecord, WorkspaceMember } from '../../types/organization';
import type { UserRole } from '../../types/roles';
import { apiGet, apiPost } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export interface CreateInvitationRequest {
  email?: string;
  targetRole: UserRole;
  requiresAdminApproval: boolean;
}

export const peopleService = {
  async listMembers(organizationId: string): Promise<WorkspaceMember[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceMember[]>(
      PLANNED_MODULE_ENDPOINTS.people.members(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async listInvitations(organizationId: string): Promise<InvitationRecord[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<InvitationRecord[]>(
      PLANNED_MODULE_ENDPOINTS.people.invitations(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async createInvitation(
    organizationId: string,
    payload: CreateInvitationRequest
  ): Promise<InvitationRecord> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<InvitationRecord>(
      PLANNED_MODULE_ENDPOINTS.people.invitations(orgId),
      payload,
      { requiresAuth: true }
    );
    return res.data;
  },

  async approveMember(
    organizationId: string,
    memberId: string
  ): Promise<WorkspaceMember> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPost<WorkspaceMember>(
      PLANNED_MODULE_ENDPOINTS.people.approveMember(orgId, memberId),
      {},
      { requiresAuth: true }
    );
    return res.data;
  },
};
