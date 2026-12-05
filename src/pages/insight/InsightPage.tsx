import { BarChart3, Lock } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../utils/cn';

type PeriodOption = '7d' | '30d' | '90d';

export function InsightPage() {
  const navigate = useNavigate();
  const { session } = useAuth();
  const [period, setPeriod] = useState<PeriodOption>('30d');

  if (!session.permissions.canViewReports) {
    return (
      <Card padding="lg">
        <EmptyState
          icon={<Lock className="h-5 w-5" />}
          title="Accès restreint"
          description="Les indicateurs et rapports d’organisation sont réservés aux rôles d’encadrement et de direction."
          actionLabel="Retour à la Vue générale"
          onAction={() => navigate('/')}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART INSIGHT"
        subtitle="Statistiques, indicateurs de pilotage et rapports autorisés de votre organisation."
        helpText="Consultez les indicateurs d’avancement et générez les rapports correspondant à votre périmètre de responsabilité."
        actions={
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: '7d', label: '7 jours' },
                { id: '30d', label: '30 jours' },
                { id: '90d', label: '90 jours' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPeriod(opt.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
                  period === opt.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        }
      />

      <Card padding="md">
        <CardHeader
          title="Indicateurs de performance et rapports"
          subtitle={`Période sélectionnée : ${
            period === '7d'
              ? '7 derniers jours'
              : period === '30d'
                ? '30 derniers jours'
                : '90 derniers jours'
          }`}
        />
        <div className="mt-4">
          <EmptyState
            icon={<BarChart3 className="h-5 w-5" />}
            title="Aucune statistique disponible pour le moment"
            description="Les indicateurs d’activité, délais de traitement et rapports de synthèse seront calculés automatiquement dès que votre organisation enregistrera ses premiers projets et demandes."
            actionLabel="Ouvrir SMART WORK"
            onAction={() => navigate('/work')}
          />
        </div>
      </Card>
    </div>
  );
}
