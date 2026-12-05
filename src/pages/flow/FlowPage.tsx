import { GitPullRequest, Plus } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { cn } from '../../utils/cn';

type FlowTab = 'mine' | 'approvals';

export function FlowPage() {
  const { session, scopedData } = useAuth();
  const canApprove = session.permissions.canApproveWorkflows;
  const [activeTab, setActiveTab] = useState<FlowTab>(
    canApprove ? 'approvals' : 'mine'
  );
  const effectiveTab: FlowTab = canApprove ? activeTab : 'mine';
  const [requestOpen, setRequestOpen] = useState(false);
  const [requestTitle, setRequestTitle] = useState('');
  const [requestType, setRequestType] = useState('Congés et absences');
  const [requestNotice, setRequestNotice] = useState<string | null>(null);

  const handleSubmitRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestTitle.trim()) {
      setRequestNotice('Veuillez renseigner l’objet de votre demande.');
      return;
    }
    setRequestNotice(
      'Votre demande sera transmise aux circuits de validation dès que le service SMART FLOW sera exposé par le backend.'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART FLOW"
        subtitle="Demandes administratives, circuits d’approbation et procédures internes."
        helpText="Soumettez vos demandes internes (congés, matériel, accès). Les responsables et directeurs traitent ici les validations de leur périmètre."
        actions={
          <Button
            size="sm"
            onClick={() => {
              setRequestNotice(null);
              setRequestOpen(true);
            }}
            leftIcon={<Plus className="h-3.5 w-3.5" aria-hidden="true" />}
          >
            Nouvelle demande
          </Button>
        }
      />

      {canApprove && (
        <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1 w-fit dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab('approvals')}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
              activeTab === 'approvals'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            À valider
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('mine')}
            className={cn(
              'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
              activeTab === 'mine'
                ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            )}
          >
            Mes demandes
          </button>
        </div>
      )}

      <Card padding="md">
        <CardHeader
          title={
            effectiveTab === 'approvals' && canApprove
              ? 'Demandes en attente de décision'
              : 'Mes demandes administratives'
          }
          subtitle="Historique et suivi en temps réel"
        />
        <div className="mt-4">
          {scopedData.workflowRequests.length === 0 ? (
            <EmptyState
              icon={<GitPullRequest className="h-5 w-5" />}
              title={
                effectiveTab === 'approvals' && canApprove
                  ? 'Aucune demande à valider pour le moment'
                  : 'Aucune demande soumise pour le moment'
              }
              description="Créez une nouvelle demande pour initier un circuit de validation interne."
              actionLabel="Soumettre une demande"
              onAction={() => {
                setRequestNotice(null);
                setRequestOpen(true);
              }}
            />
          ) : (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {scopedData.workflowRequests.map((req) => (
                <li
                  key={req.id}
                  className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {req.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {req.reference} · {req.category} · {req.requesterName} ·{' '}
                      {req.submittedAt}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                    {req.status === 'pending'
                      ? 'En attente'
                      : req.status === 'approved'
                        ? 'Approuvée'
                        : 'Refusée'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Card>

      <Modal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        title="Nouvelle demande interne"
        subtitle="Acheminement automatique vers l’approbateur compétent"
      >
        <form onSubmit={handleSubmitRequest} className="space-y-4">
          <div>
            <label
              htmlFor="req-type"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Type de procédure
            </label>
            <select
              id="req-type"
              value={requestType}
              onChange={(e) => setRequestType(e.target.value)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              <option>Congés et absences</option>
              <option>Achat matériel ou logiciel</option>
              <option>Demande d’accès applicatif</option>
              <option>Note de frais</option>
            </select>
          </div>
          <Input
            label="Objet de la demande"
            placeholder="Décrivez brièvement votre besoin"
            value={requestTitle}
            onChange={(e) => setRequestTitle(e.target.value)}
          />
          {requestNotice && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {requestNotice}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setRequestOpen(false)}
            >
              Fermer
            </Button>
            <Button type="submit" size="sm">
              Préparer la demande
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
