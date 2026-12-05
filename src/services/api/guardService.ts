import type { UserRole } from '../../types/roles';
import { apiGet, apiPatch } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export interface RoleAssignmentRecord {
  memberId: string;
  organizationId: string;
  role: UserRole;
  assignedAt: string;
  assignedBy?: string;
}

export interface SecurityAuditLogRecord {
  id: string;
  organizationId: string;
  actorId: string;
  actorName: string;
  action: string;
  target: string;
  createdAt: string;
}

export const guardService = {
  async listRoleAssignments(
    organizationId: string
  ): Promise<RoleAssignmentRecord[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<RoleAssignmentRecord[]>(
      PLANNED_MODULE_ENDPOINTS.guard.roles(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },

  async updateMemberRole(
    organizationId: string,
    memberId: string,
    role: UserRole
  ): Promise<RoleAssignmentRecord> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiPatch<RoleAssignmentRecord>(
      PLANNED_MODULE_ENDPOINTS.guard.memberRole(orgId, memberId),
      { role },
      { requiresAuth: true }
    );
    return res.data;
  },

  async listAuditLogs(
    organizationId: string
  ): Promise<SecurityAuditLogRecord[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<SecurityAuditLogRecord[]>(
      PLANNED_MODULE_ENDPOINTS.guard.auditLogs(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },
};
