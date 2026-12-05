import {
  Bell,
  Calendar,
  CheckSquare,
  FileText,
  FolderKanban,
  GitPullRequest,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Card, CardHeader } from '../ui/Card';
import { EmptyState } from '../ui/EmptyState';

export function EmployeeDashboard() {
  const navigate = useNavigate();
  const { scopedData, session } = useAuth();

  const myMemberId = session.member?.id;
  const myTasks = myMemberId
    ? scopedData.tasks.filter((t) => t.assigneeId === myMemberId)
    : [];

  return (
    <div className="space-y-6">
      {/* Mes tâches & Mes projets */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7" padding="md">
          <CardHeader
            title="Mes tâches"
            subtitle="Vos actions assignées et échéances prioritaires"
          />
          <div className="mt-4">
            {myTasks.length === 0 ? (
              <EmptyState
                icon={<CheckSquare className="h-5 w-5" />}
                title="Aucune tâche assignée pour le moment"
                description="Vos tâches et échéances personnelles apparaîtront ici dès qu’elles vous seront attribuées."
                actionLabel="Consulter SMART WORK"
                onAction={() => navigate('/work')}
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {myTasks.map((t) => (
                  <li key={t.id} className="py-3 text-sm">
                    <p className="font-medium text-slate-900 dark:text-slate-100">
                      {t.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Échéance {t.dueDate}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-5" padding="md">
          <CardHeader
            title="Mon calendrier & mes échéances"
            subtitle="Vos prochains rendez-vous et dates limites"
          />
          <div className="mt-4">
            {scopedData.events.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="Aucun événement planifié"
                description="Votre agenda professionnel et vos échéances de tâches s’afficheront ici."
                actionLabel="Ouvrir SMART CALENDAR"
                onAction={() => navigate('/tools/calendar')}
              />
            ) : (
              <div className="space-y-3">
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {scopedData.events.slice(0, 5).map((evt) => (
                    <li key={evt.id} className="py-2.5 text-sm">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {evt.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {evt.dateLabel} · {evt.timeRange} · {evt.locationOrMode}
                      </p>
                    </li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => navigate('/tools/calendar')}
                  className="text-xs font-medium text-blue-700 hover:underline dark:text-blue-400 cursor-pointer"
                >
                  Ouvrir SMART CALENDAR →
                </button>
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Mes projets, Mes documents, Mes demandes */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card padding="md">
          <CardHeader
            title="Mes projets"
            subtitle="Projets auxquels vous participez"
          />
          <div className="mt-4">
            <EmptyState
              icon={<FolderKanban className="h-5 w-5" />}
              title="Aucun projet autorisé"
              description="Vos projets actifs seront listés ici."
              actionLabel="Voir Work"
              onAction={() => navigate('/work')}
            />
          </div>
        </Card>

        <Card padding="md">
          <CardHeader
            title="Mes documents"
            subtitle="Fichiers partagés avec vous"
          />
          <div className="mt-4">
            <EmptyState
              icon={<FileText className="h-5 w-5" />}
              title="Aucun document disponible"
              description="Accédez à vos dossiers dans SMART DRIVE."
              actionLabel="Ouvrir Drive"
              onAction={() => navigate('/drive')}
            />
          </div>
        </Card>

        <Card padding="md">
          <CardHeader
            title="Mes demandes"
            subtitle="Suivi de vos démarches internes"
          />
          <div className="mt-4">
            <EmptyState
              icon={<GitPullRequest className="h-5 w-5" />}
              title="Aucune demande soumise"
              description="Vos congés et demandes internes apparaîtront ici."
              actionLabel="Ouvrir Flow"
              onAction={() => navigate('/flow')}
            />
          </div>
        </Card>
      </div>

      {/* Mes notifications */}
      <Card padding="md">
        <CardHeader
          title="Mes notifications"
          subtitle="Alertes concernant vos tâches, documents et demandes"
        />
        <div className="mt-4">
          <EmptyState
            icon={<Bell className="h-5 w-5" />}
            title="Aucune notification"
            description="Vous êtes à jour."
          />
        </div>
      </Card>
    </div>
  );
}
