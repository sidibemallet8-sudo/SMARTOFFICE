import { Lock, ShieldCheck } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_PERMISSIONS_MAP } from '../../services/permissions/rbac';

export function GuardPage() {
  const navigate = useNavigate();
  const { session } = useAuth();

  if (!session.permissions.canAccessGuard) {
    return (
      <Card padding="lg">
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="Accès réservé à l’administration"
          description="La gouvernance des rôles, permissions et journaux de sécurité est réservée aux rôles autorisés."
          actionLabel="Retour à la Vue générale"
          onAction={() => navigate('/')}
        />
      </Card>
    );
  }

  const rolesList = Object.values(ROLE_PERMISSIONS_MAP);

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART GUARD"
        subtitle="Sécurité, gouvernance des rôles, permissions et contrôle d’accès de l’organisation."
        helpText="Consultez la structure des 7 rôles de l’organisation. Toutes les vérifications d’autorisation sont appliquées pour isoler chaque entreprise."
      />

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {rolesList.map((role) => (
          <Card key={role.role} padding="md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                  {role.label}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                  {role.description}
                </p>
              </div>
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400"
                aria-hidden="true"
              />
            </div>

            <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">
              <span>
                Tableau de bord :{' '}
                <strong>
                  {role.dashboardPerspective === 'director'
                    ? 'Direction'
                    : role.dashboardPerspective === 'manager'
                      ? 'Responsable'
                      : 'Personnel'}
                </strong>
              </span>
              {role.canApproveWorkflows && <span>· Validation demandes</span>}
              {role.canManageMembers && <span>· Gestion membres</span>}
              {role.canManageRoles && <span>· Gestion rôles</span>}
            </div>
          </Card>
        ))}
      </div>

      <Card padding="md">
        <CardHeader
          title="Journal des événements de sécurité"
          subtitle="Traçabilité des connexions, invitations et modifications de droits"
        />
        <div className="mt-4">
          <EmptyState
            icon={<ShieldCheck className="h-5 w-5" />}
            title="Aucun événement enregistré"
            description="Les actions sensibles et modifications d’habilitations de votre organisation apparaîtront ici dès que l’espace sera actif."
          />
        </div>
      </Card>
    </div>
  );
}
