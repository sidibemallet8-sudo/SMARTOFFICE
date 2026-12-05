export type UserRole =
  | 'owner'
  | 'admin'
  | 'director'
  | 'manager'
  | 'project_lead'
  | 'employee'
  | 'external';

export type DashboardPerspective = 'director' | 'manager' | 'employee';

export interface RolePermissions {
  role: UserRole;
  label: string;
  description: string;
  dashboardPerspective: DashboardPerspective;
  canViewOrganizationMetrics: boolean;
  canViewTeamScope: boolean;
  canManageMembers: boolean;
  canManageInvitations: boolean;
  canManageRoles: boolean;
  canManageOrganizationSettings: boolean;
  canApproveWorkflows: boolean;
  canViewAllProjects: boolean;
  canViewReports: boolean;
  canAccessGuard: boolean;
  /** Accès exclusif à l'environnement technique privé LIA */
  canAccessLia: boolean;
}
