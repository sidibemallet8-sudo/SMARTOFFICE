import { Cpu, FileSearch, GitMerge, ListChecks } from 'lucide-react';
import { useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Card, CardHeader } from '../../components/ui/Card';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { cn } from '../../utils/cn';

interface AssistantCapability {
  id: string;
  title: string;
  targetModule: string;
  summary: string;
  usageNote: string;
  icon: typeof Cpu;
}

const CAPABILITIES: AssistantCapability[] = [
  {
    id: 'doc-summary',
    title: 'Synthèse documentaire',
    targetModule: 'SMART DRIVE',
    summary:
      'Résumer un document interne et en extraire les décisions clés tout en respectant strictement vos autorisations d’accès.',
    usageNote:
      'L’assistant ne consulte jamais les documents auxquels votre profil n’a pas accès.',
    icon: FileSearch,
  },
  {
    id: 'work-structuring',
    title: 'Aide à la structuration de projets',
    targetModule: 'SMART WORK',
    summary:
      'Proposer un découpage en étapes et échéances à partir d’un cahier des charges, toujours soumis à votre validation.',
    usageNote:
      'Aucune tâche n’est créée automatiquement sans confirmation explicite de votre part.',
    icon: ListChecks,
  },
  {
    id: 'flow-guidance',
    title: 'Orientation des procédures internes',
    targetModule: 'SMART FLOW',
    summary:
      'Identifier le formulaire adapté et vérifier les éléments attendus avant de soumettre une demande administrative.',
    usageNote:
      'Les règles d’approbation de votre organisation restent souveraines.',
    icon: GitMerge,
  },
];

export function AiPage() {
  const [selectedId, setSelectedId] = useState(CAPABILITIES[0].id);
  const selected =
    CAPABILITIES.find((c) => c.id === selectedId) ?? CAPABILITIES[0];

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART AI"
        subtitle="Assistance intelligente destinée aux collaborateurs et responsables de l’organisation."
        helpText="SMART AI vous accompagne dans vos tâches quotidiennes (synthèse documentaire, structuration de projets, orientation de demandes) dans le respect de vos permissions."
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-5">
          <CardHeader
            title="Capacités prévues"
            subtitle="Sélectionnez un domaine d’assistance"
          />

          <div className="mt-4 space-y-2">
            {CAPABILITIES.map((cap) => {
              const Icon = cap.icon;
              const isSelected = cap.id === selected.id;
              return (
                <button
                  key={cap.id}
                  type="button"
                  onClick={() => setSelectedId(cap.id)}
                  className={cn(
                    'flex w-full items-start gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer',
                    isSelected
                      ? 'border-blue-700 bg-blue-50/70 dark:border-blue-500 dark:bg-blue-950/40'
                      : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50'
                  )}
                >
                  <Icon
                    className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {cap.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                      {cap.targetModule}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-7 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4 dark:border-slate-800">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
                  {selected.title}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Espace associé : {selected.targetModule}
                </p>
              </div>
              <StatusIndicator
                tone="neutral"
                label="Bientôt disponible"
              />
            </div>

            <div className="mt-5 space-y-4 text-sm">
              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  À quoi sert cette fonction ?
                </p>
                <p className="mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                  {selected.summary}
                </p>
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  Confidentialité & contrôle
                </p>
                <p className="mt-1 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {selected.usageNote}
                </p>
              </div>
            </div>
          </div>

          <p className="mt-6 border-t border-slate-100 pt-4 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            L’activation de SMART AI dépend des paramètres et autorisations de
            votre organisation.
          </p>
        </Card>
      </div>
    </div>
  );
}
