import { MessageSquare } from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { useAuth } from '../../contexts/AuthContext';

export function ConnectPage() {
  const { scopedData } = useAuth();

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART CONNECT"
        subtitle="Communication interne, canaux d’équipe et annonces d’organisation."
        helpText="Échangez avec vos équipes dans des canaux cloisonnés par organisation et retrouvez les annonces officielles."
      />

      <Card padding="md">
        <CardHeader
          title="Canaux et discussions internes"
          subtitle="Espaces de communication rattachés à votre organisation"
        />
        <div className="mt-4">
          {scopedData.channels.length === 0 ? (
            <EmptyState
              icon={<MessageSquare className="h-5 w-5" />}
              title="Aucun canal de discussion ouvert"
              description="Les canaux d’équipe et fils d’annonces de votre organisation apparaîtront ici dès l’activation de votre espace."
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedData.channels.map((ch) => (
                <li key={ch.id} className="py-3">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    # {ch.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {ch.topic}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>
    </div>
  );
}
