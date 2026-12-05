import {
  BarChart3,
  CheckSquare,
  FolderKanban,
  GitPullRequest,
  Users,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardHeader } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';
import { KpiGrid, type KpiCardData } from './KpiGrid';

export function ManagerDashboard() {
  const navigate = useNavigate();
  const { scopedData, session } = useAuth();

  const teamPendingRequests = scopedData.workflowRequests.filter(
    (r) => r.status === 'pending'
  );
  const teamTasks = scopedData.tasks.filter((t) => t.status !== 'done');

  const kpis: KpiCardData[] = [
    {
      id: 'mgr-activities',
      label: 'Activités du service',
      value: scopedData.activities.length,
      emptyLabel: 'Aucune activité sur votre service',
      contextText: 'Mouvements récents de votre périmètre',
      href: '/work',
      linkLabel: 'Voir Work',
    },
    {
      id: 'mgr-tasks',
      label: 'Tâches de l’équipe',
      value: teamTasks.length,
      emptyLabel: 'Aucune tâche ouverte',
      contextText: 'Tâches en cours dans votre équipe',
      href: '/work',
      linkLabel: 'Suivi',
    },
    {
      id: 'mgr-projects',
      label: 'Projets autorisés',
      value: scopedData.projects.length,
      emptyLabel: 'Aucun projet assigné au service',
      contextText: 'Projets ouverts dans votre périmètre',
      href: '/work',
      linkLabel: 'Projets',
    },
    {
      id: 'mgr-approvals',
      label: 'Demandes à valider',
      value: teamPendingRequests.length,
      emptyLabel: 'Aucune demande à valider',
      contextText: 'Validations relevant de votre service',
      href: '/flow',
      linkLabel: 'Flow',
    },
  ];

  return (
    <div className="space-y-6">
      <KpiGrid items={kpis} />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7" padding="md">
          <CardHeader
            title="Tâches de votre équipe"
            subtitle="Suivi de l’avancement au sein de votre périmètre"
          />
          <div className="mt-4">
            <EmptyState
              icon={<CheckSquare className="h-5 w-5" />}
              title="Aucune tâche d’équipe enregistrée"
              description="Les tâches attribuées aux membres de votre service apparaîtront ici dès leur création."
              actionLabel="Ouvrir SMART WORK"
              onAction={() => navigate('/work')}
            />
          </div>
        </Card>

        <Card className="lg:col-span-5" padding="md">
          <CardHeader
            title="Demandes à valider"
            subtitle={
              session.permissions.canApproveWorkflows
                ? 'Demandes soumises par votre équipe'
                : 'Suivi des demandes de votre périmètre'
            }
          />
          <div className="mt-4">
            <EmptyState
              icon={<GitPullRequest className="h-5 w-5" />}
              title="Aucune demande en attente"
              description="Les demandes d’absence, d’achat ou d’accès de votre service s’afficheront ici."
              actionLabel="Consulter SMART FLOW"
              onAction={() => navigate('/flow')}
            />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-6" padding="md">
          <CardHeader
            title="Projets autorisés"
            subtitle="Projets rattachés à votre service ou responsabilité"
          />
          <div className="mt-4">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="Aucun projet autorisé pour le moment"
              description="Seuls les projets auxquels votre service participe sont affichés dans cette vue."
              actionLabel="Accéder aux projets"
              onAction={() => navigate('/work')}
            />
          </div>
        </Card>

        <Card className="lg:col-span-6" padding="md">
          <CardHeader
            title="Indicateurs de votre périmètre"
            subtitle="Suivi d’activité limité à votre service"
          />
          <div className="mt-4">
            <EmptyState
              icon={
                session.permissions.canViewReports ? (
                  <BarChart3 className="h-5 w-5" />
                ) : (
                  <Users className="h-5 w-5" />
                )
              }
              title="Aucun indicateur calculé"
              description="Les statistiques de votre service apparaîtront dès qu’une activité régulière sera enregistrée."
              actionLabel="Voir mon équipe"
              onAction={() => navigate('/people')}
            />
          </div>
        </Card>
      </div>
    </div>
  );
}
