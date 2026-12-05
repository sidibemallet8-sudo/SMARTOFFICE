import {
  Activity,
  BarChart3,
  Cpu,
  FolderKanban,
  GitPullRequest,
  HardDrive,
  HelpCircle,
  LayoutDashboard,
  MessageSquare,
  Settings,
  ShieldCheck,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { NavItemConfig } from '../../types/navigation';
import type { RolePermissions } from '../../types/roles';
import type { WorkspaceScopeType } from '../../types/workspace';

export interface NavItemWithIcon extends NavItemConfig {
  icon: LucideIcon;
  labelKey: string;
  isVisible?: (
    permissions: RolePermissions,
    workspaceType?: WorkspaceScopeType
  ) => boolean;
}

export const SMARTOFFICE_NAV_ITEMS: NavItemWithIcon[] = [
  {
    id: 'overview',
    label: 'Vue générale',
    labelKey: 'nav.overview',
    path: '/',
    description: 'Tableau de bord adapté à votre rôle et synthèse quotidienne',
    group: 'core',
    icon: LayoutDashboard,
  },
  {
    id: 'people',
    label: 'SMART PEOPLE',
    labelKey: 'nav.people',
    path: '/people',
    description: 'Collaborateurs, équipes et responsabilités',
    group: 'modules',
    icon: Users,
    isVisible: (p, ws) => ws !== 'personal_workspace' && p.role !== 'external',
  },
  {
    id: 'work',
    label: 'SMART WORK',
    labelKey: 'nav.work',
    path: '/work',
    description: 'Projets, missions et suivi des tâches',
    group: 'modules',
    icon: FolderKanban,
  },
  {
    id: 'flow',
    label: 'SMART FLOW',
    labelKey: 'nav.flow',
    path: '/flow',
    description: 'Demandes, validations et procédures internes',
    group: 'modules',
    icon: GitPullRequest,
    isVisible: (_p, ws) => ws !== 'personal_workspace',
  },
  {
    id: 'drive',
    label: 'SMART DRIVE',
    labelKey: 'nav.drive',
    path: '/drive',
    description: 'Documents, classement, partage et environnement bureautique',
    group: 'modules',
    icon: HardDrive,
  },
  {
    id: 'connect',
    label: 'SMART CONNECT',
    labelKey: 'nav.connect',
    path: '/connect',
    description: 'Communication interne et canaux d’équipe',
    group: 'modules',
    icon: MessageSquare,
    isVisible: (_p, ws) => ws !== 'personal_workspace',
  },
  {
    id: 'tools',
    label: 'SMART TOOLS',
    labelKey: 'nav.tools',
    path: '/tools',
    description: 'Visioconférence SMART MEET, messagerie SMART MAIL et catalogue d’outils',
    group: 'modules',
    icon: Wrench,
  },
  {
    id: 'insight',
    label: 'SMART INSIGHT',
    labelKey: 'nav.insight',
    path: '/insight',
    description: 'Statistiques, rapports et indicateurs autorisés',
    group: 'modules',
    icon: BarChart3,
    isVisible: (p, ws) => ws !== 'personal_workspace' && p.canViewReports,
  },
  {
    id: 'ai',
    label: 'SMART AI',
    labelKey: 'nav.ai',
    path: '/ai',
    description: 'Espace d’assistance intelligente pour les utilisateurs',
    group: 'modules',
    icon: Cpu,
  },
  {
    id: 'guard',
    label: 'SMART GUARD',
    labelKey: 'nav.guard',
    path: '/guard',
    description: 'Sécurité, permissions et gestion des accès',
    group: 'modules',
    icon: ShieldCheck,
    isVisible: (p, ws) => ws !== 'personal_workspace' && p.canAccessGuard,
  },
  {
    id: 'help',
    label: 'Centre d’aide',
    labelKey: 'nav.help',
    path: '/help',
    description: 'Guide de démarrage, tutoriels par rôle et documentation',
    group: 'support',
    icon: HelpCircle,
  },
  {
    id: 'settings',
    label: 'Paramètres',
    labelKey: 'nav.settings',
    path: '/settings',
    description: 'Profil, sécurité, préférences et organisation',
    group: 'system',
    icon: Settings,
  },
  {
    id: 'lia',
    label: 'LIA · Supervision',
    labelKey: 'nav.lia',
    path: '/lia',
    description: 'Environnement technique privé de diagnostic et supervision',
    group: 'technical',
    icon: Activity,
    isVisible: (p) => p.canAccessLia,
  },
];

export function getVisibleNavItems(
  permissions: RolePermissions,
  workspaceType?: WorkspaceScopeType
): NavItemWithIcon[] {
  return SMARTOFFICE_NAV_ITEMS.filter((item) =>
    item.isVisible ? item.isVisible(permissions, workspaceType) : true
  );
}
