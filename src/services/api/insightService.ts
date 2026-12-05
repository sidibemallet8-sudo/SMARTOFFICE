import type { WorkspaceActivity } from '../../types/workspace';
import { apiGet } from './apiClient';
import { PLANNED_MODULE_ENDPOINTS } from './config';
import { assertOrganizationId } from './serviceHelpers';

export type InsightPeriod = '7d' | '30d' | '90d';

export interface OrganizationInsightReport {
  period: InsightPeriod;
  generatedAt: string;
  metrics: Array<{
    key: string;
    label: string;
    value: number;
    unit?: string;
  }>;
}

export const insightService = {
  async getSummary(
    organizationId: string,
    period: InsightPeriod = '30d'
  ): Promise<OrganizationInsightReport> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<OrganizationInsightReport>(
      PLANNED_MODULE_ENDPOINTS.insight.summary(orgId, period),
      { requiresAuth: true }
    );
    return res.data;
  },

  async listActivities(organizationId: string): Promise<WorkspaceActivity[]> {
    const orgId = assertOrganizationId(organizationId);
    const res = await apiGet<WorkspaceActivity[]>(
      PLANNED_MODULE_ENDPOINTS.insight.activities(orgId),
      { requiresAuth: true }
    );
    return Array.isArray(res.data) ? res.data : [];
  },
};
