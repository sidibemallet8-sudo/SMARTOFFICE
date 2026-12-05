import type { RolePermissions, UserRole } from '../../types/roles';

/**
 * Matrice de permissions UI par rôle.
 * RAPPEL DE SÉCURITÉ : le frontend adapte uniquement l'affichage et la navigation.
 * Chaque contrôle d'accès réel et filtrage par organisation doit être vérifié par FastAPI.
 */
export const ROLE_PERMISSIONS_MAP: Record<UserRole, RolePermissions> = {
  owner: {
    role: 'owner',
    label: 'Propriétaire de l’organisation',
    description:
      'Gouvernance complète de l’organisation, des membres, des rôles et des paramètres.',
    dashboardPerspective: 'director',
    canViewOrganizationMetrics: true,
    canViewTeamScope: true,
    canManageMembers: true,
    canManageInvitations: true,
    canManageRoles: true,
    canManageOrganizationSettings: true,
    canApproveWorkflows: true,
    canViewAllProjects: true,
    canViewReports: true,
    canAccessGuard: true,
    canAccessLia: true,
  },
  admin: {
    role: 'admin',
    label: 'Administrateur',
    description:
      'Administration des accès, des utilisateurs, des paramètres et de la supervision technique.',
    dashboardPerspective: 'director',
    canViewOrganizationMetrics: true,
    canViewTeamScope: true,
    canManageMembers: true,
    canManageInvitations: true,
    canManageRoles: true,
    canManageOrganizationSettings: true,
    canApproveWorkflows: true,
    canViewAllProjects: true,
    canViewReports: true,
    canAccessGuard: true,
    canAccessLia: true,
  },
  director: {
    role: 'director',
    label: 'Directeur',
    description:
      'Pilotage global de l’organisation, supervision des projets, validations et rapports.',
    dashboardPerspective: 'director',
    canViewOrganizationMetrics: true,
    canViewTeamScope: true,
    canManageMembers: true,
    canManageInvitations: true,
    canManageRoles: false,
    canManageOrganizationSettings: true,
    canApproveWorkflows: true,
    canViewAllProjects: true,
    canViewReports: true,
    canAccessGuard: true,
    canAccessLia: false,
  },
  manager: {
    role: 'manager',
    label: 'Responsable de service',
    description:
      'Pilotage d’un service, suivi des collaborateurs de l’équipe et validation de proximité.',
    dashboardPerspective: 'manager',
    canViewOrganizationMetrics: false,
    canViewTeamScope: true,
    canManageMembers: false,
    canManageInvitations: false,
    canManageRoles: false,
    canManageOrganizationSettings: false,
    canApproveWorkflows: true,
    canViewAllProjects: false,
    canViewReports: true,
    canAccessGuard: false,
    canAccessLia: false,
  },
  project_lead: {
    role: 'project_lead',
    label: 'Chef de projet',
    description:
      'Coordination des projets assignés, suivi des tâches et échéances d’équipe.',
    dashboardPerspective: 'manager',
    canViewOrganizationMetrics: false,
    canViewTeamScope: true,
    canManageMembers: false,
    canManageInvitations: false,
    canManageRoles: false,
    canManageOrganizationSettings: false,
    canApproveWorkflows: false,
    canViewAllProjects: false,
    canViewReports: false,
    canAccessGuard: false,
    canAccessLia: false,
  },
  employee: {
    role: 'employee',
    label: 'Employé',
    description:
      'Espace personnel : tâches, projets autorisés, documents, demandes et calendrier.',
    dashboardPerspective: 'employee',
    canViewOrganizationMetrics: false,
    canViewTeamScope: false,
    canManageMembers: false,
    canManageInvitations: false,
    canManageRoles: false,
    canManageOrganizationSettings: false,
    canApproveWorkflows: false,
    canViewAllProjects: false,
    canViewReports: false,
    canAccessGuard: false,
    canAccessLia: false,
  },
  external: {
    role: 'external',
    label: 'Collaborateur externe',
    description:
      'Accès restreint aux espaces, tâches et documents explicitement partagés.',
    dashboardPerspective: 'employee',
    canViewOrganizationMetrics: false,
    canViewTeamScope: false,
    canManageMembers: false,
    canManageInvitations: false,
    canManageRoles: false,
    canManageOrganizationSettings: false,
    canApproveWorkflows: false,
    canViewAllProjects: false,
    canViewReports: false,
    canAccessGuard: false,
    canAccessLia: false,
  },
};

export function getPermissionsForRole(role: UserRole): RolePermissions {
  return ROLE_PERMISSIONS_MAP[role];
}

export function scopeByOrganization<T extends { organizationId: string }>(
  items: readonly T[],
  organizationId: string | null | undefined
): T[] {
  if (!organizationId) return [];
  return items.filter((item) => item.organizationId === organizationId);
}
