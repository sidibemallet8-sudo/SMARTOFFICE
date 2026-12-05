import {
  BarChart3,
  Bell,
  FileBarChart2,
  FolderKanban,
  GitPullRequest,
  History,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardHeader } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { KpiGrid, type KpiCardData } from './KpiGrid';

export function DirectorDashboard() {
  const navigate = useNavigate();
  const { scopedData, session } = useAuth();

  const pendingRequests = scopedData.workflowRequests.filter(
    (r) => r.status === 'pending'
  );
  const activeProjects = scopedData.projects.filter(
    (p) => p.status !== 'completed'
  );

  const kpis: KpiCardData[] = [
    {
      id: 'org-headcount',
      label: 'Effectif de l’organisation',
      value: scopedData.members.length,
      emptyLabel: 'Aucun collaborateur rattaché pour le moment',
      contextText: 'Membres actifs de l’organisation',
      href: '/people',
      linkLabel: 'Collaborateurs',
    },
    {
      id: 'org-projects',
      label: 'Projets actifs',
      value: activeProjects.length,
      emptyLabel: 'Aucun projet en cours',
      contextText: 'Portefeuille suivi dans l’organisation',
      href: '/work',
      linkLabel: 'Voir Work',
    },
    {
      id: 'org-requests',
      label: 'Demandes à traiter',
      value: pendingRequests.length,
      emptyLabel: 'Aucune demande en attente',
      contextText: 'En attente de validation',
      href: '/flow',
      linkLabel: 'Ouvrir Flow',
    },
    {
      id: 'org-activities',
      label: 'Activités enregistrées',
      value: scopedData.activities.length,
      emptyLabel: 'Aucune activité récente',
      contextText: 'Mouvements récents dans l’espace',
      href: '/insight',
      linkLabel: 'Rapports',
    },
  ];

  return (
    <div className="space-y-6">
      <KpiGrid items={kpis} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Projets de l'organisation */}
        <Card className="lg:col-span-7" padding="md">
          <CardHeader
            title="Projets de l’organisation"
            subtitle="Supervision transversale des chantiers autorisés"
          />
          <div className="mt-4">
            {scopedData.projects.length === 0 ? (
              <EmptyState
                icon={<FolderKanban className="h-5 w-5" />}
                title="Aucun projet pour le moment"
                description="Créez votre premier projet dans SMART WORK pour suivre son avancement, ses échéances et les équipes impliquées."
                actionLabel="Ouvrir SMART WORK"
                onAction={() => navigate('/work')}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedData.projects.map((prj) => (
                  <li
                    key={prj.id}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {prj.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {prj.leadName} · Échéance {prj.dueDate}
                      </p>
                    </div>
                    <span className="font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                      {prj.progress}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        {/* Demandes à traiter */}
        <Card className="lg:col-span-5" padding="md">
          <CardHeader
            title="Demandes à traiter"
            subtitle="Validations administratives et opérationnelles"
          />
          <div className="mt-4">
            {pendingRequests.length === 0 ? (
              <EmptyState
                icon={<GitPullRequest className="h-5 w-5" />}
                title="Aucune demande en attente"
                description="Les demandes soumises par vos collaborateurs nécessitant une approbation apparaîtront ici."
                actionLabel="Consulter SMART FLOW"
                onAction={() => navigate('/flow')}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingRequests.map((req) => (
                  <li key={req.id} className="py-3 text-sm">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {req.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {req.requesterName} · {req.submittedAt}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Indicateurs & Rapports autorisés */}
        <Card className="lg:col-span-6" padding="md">
          <CardHeader
            title="Indicateurs autorisés & rapports"
            subtitle="Synthèse de pilotage de l’organisation"
          />
          <div className="mt-4">
            <EmptyState
              icon={<BarChart3 className="h-5 w-5" />}
              title="Aucun indicateur disponible"
              description="Les indicateurs et graphiques de pilotage s’afficheront automatiquement dès que des projets, tâches ou procédures existeront dans votre organisation."
              actionLabel="Explorer SMART INSIGHT"
              onAction={() => navigate('/insight')}
            />
          </div>
        </Card>

        {/* Activités récentes & Alertes professionnelles */}
        <Card className="lg:col-span-6" padding="md">
          <CardHeader
            title="Activités récentes et alertes"
            subtitle="Événements notables et alertes de gestion"
          />
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
              <History className="mx-auto h-5 w-5 text-slate-400" />
              <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                Activités récentes
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Aucune activité enregistrée pour le moment.
              </p>
            </div>
            <div className="rounded-lg border border-dashed border-slate-200 p-4 text-center dark:border-slate-800">
              <Bell className="mx-auto h-5 w-5 text-slate-400" />
              <p className="mt-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                Alertes professionnelles
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Aucune alerte à signaler.
              </p>
            </div>
          </div>
          {session.permissions.canManageInvitations && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs dark:border-slate-800">
              <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                <Users className="h-3.5 w-3.5" aria-hidden="true" />
                Invitez vos premiers collaborateurs pour constituer vos équipes.
              </span>
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
              >
                <FileBarChart2 className="h-3.5 w-3.5" aria-hidden="true" />
                Gérer l’organisation
              </button>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
