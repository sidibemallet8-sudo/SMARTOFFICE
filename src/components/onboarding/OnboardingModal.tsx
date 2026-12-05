import { ArrowLeft, ArrowRight, CheckCircle2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import type { DashboardPerspective } from '../../types/roles';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

interface OnboardingStep {
  title: string;
  description: string;
  highlights: string[];
}

const STEPS_BY_PERSPECTIVE: Record<DashboardPerspective, OnboardingStep[]> = {
  director: [
    {
      title: 'Bienvenue dans SMARTOFFICE (Vue Direction)',
      description:
        'Cet espace centralise le pilotage global de votre organisation : équipes, portefeuille de projets, validations et conformité.',
      highlights: [
        'Vue générale dédiée aux indicateurs autorisés et à la supervision multi-pôles.',
        'Accès complet à la gestion des membres, invitations et rôles dans les paramètres d’organisation.',
        'Contrôle des habilitations documentaires et journaux dans SMART GUARD.',
      ],
    },
    {
      title: 'Piloter les équipes et les demandes',
      description:
        'Utilisez la barre latérale gauche pour naviguer d’un espace à l’autre selon vos décisions quotidiennes.',
      highlights: [
        'SMART PEOPLE : annuaire, rattachement aux pôles et gestion des invitations.',
        'SMART WORK : supervision de l’ensemble des projets et échéances.',
        'SMART FLOW : validation ou refus des demandes administratives soumises.',
      ],
    },
    {
      title: 'Documents, indicateurs et gouvernance',
      description:
        'Vos documents et rapports respectent strictement le cloisonnement de votre organisation.',
      highlights: [
        'SMART DRIVE : classement par dossiers, versions et préparation d’édition bureautique.',
        'SMART INSIGHT : tableaux de synthèse et rapports autorisés.',
        'Paramètres > Organisation : gestion des accès et des préférences d’entreprise.',
      ],
    },
  ],
  manager: [
    {
      title: 'Bienvenue dans SMARTOFFICE (Vue Responsable)',
      description:
        'Votre tableau de bord met l’accent sur la coordination de votre service, le suivi des tâches d’équipe et les validations de proximité.',
      highlights: [
        'Suivi des activités de votre service et des projets qui vous sont confiés.',
        'Traitement des demandes SMART FLOW relevant de votre périmètre.',
        'Aucune donnée confidentielle hors de votre périmètre n’est exposée.',
      ],
    },
    {
      title: 'Organiser le travail au quotidien',
      description:
        'Coordonnez vos collaborateurs et centralisez les échanges d’équipe au même endroit.',
      highlights: [
        'SMART WORK : répartition des tâches et avancement des jalons.',
        'SMART CONNECT : canaux de communication interne par équipe.',
        'SMART DRIVE : partage documentaire maîtrisé avec votre service.',
      ],
    },
  ],
  employee: [
    {
      title: 'Bienvenue dans votre espace SMARTOFFICE',
      description:
        'Retrouvez dans une interface claire tout ce dont vous avez besoin au quotidien : vos tâches, votre calendrier, vos documents et vos demandes.',
      highlights: [
        'Vue générale personnelle : vos priorités du jour, vos échéances et vos notifications.',
        'Accès simplifié sur téléphone via la barre rapide en bas d’écran.',
        'Respect strict de votre confidentialité : vous ne voyez que vos espaces autorisés.',
      ],
    },
    {
      title: 'Vos espaces essentiels',
      description:
        'Naviguez facilement entre vos outils quotidiens depuis le menu latéral ou la recherche rapide (Ctrl + K).',
      highlights: [
        'SMART WORK : consulter et mettre à jour vos tâches assignées.',
        'SMART FLOW : suivre vos demandes administratives (congés, matériel, accès).',
        'SMART DRIVE & CONNECT : accéder aux documents partagés et échanger avec votre équipe.',
      ],
    },
  ],
};

const SOLO_STEPS: OnboardingStep[] = [
  {
    title: 'Bienvenue dans SMARTOFFICE · Mode Solo',
    description:
      'Votre espace personnel est prêt dès la connexion, sans organisation requise. Vos projets, notes, listes, tableaux et fichiers sont enregistrés localement dans IndexedDB.',
    highlights: [
      'Tableau de bord Mode Solo : créez notes rapides, checklists, tableaux et événements calendrier.',
      'SMART WORK & SMART DRIVE : gérez vos projets, tâches et fichiers locaux jusqu’à 25 Mo par fichier.',
      'SMART TOOLS : accédez à SMART MEET, SMART MAIL et aux paramètres multilingues.',
    ],
  },
  {
    title: 'Hors ligne, personnalisation et évolution',
    description:
      'Continuez à travailler sans connexion réseau et adaptez l’interface à vos préférences.',
    highlights: [
      'Paramètres > Apparence & Langue : 7 langues (dont Arabe RTL), polices, couleurs et densité.',
      'Hors ligne & Synchronisation : chaque action est mise en file d’attente pour votre futur serveur.',
      'Vous pourrez rejoindre ou créer une organisation à tout moment dès que l’API organisationnelle sera active.',
    ],
  },
];

export function OnboardingModal() {
  const { session, isSoloMode, isOnboardingOpen, closeOnboarding } = useAuth();
  const perspective = session.permissions.dashboardPerspective;
  const steps = isSoloMode ? SOLO_STEPS : STEPS_BY_PERSPECTIVE[perspective];

  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (isOnboardingOpen) {
      setStepIndex(0);
    }
  }, [isOnboardingOpen, perspective, isSoloMode]);

  const currentStep = steps[stepIndex] ?? steps[0];
  const isLastStep = stepIndex >= steps.length - 1;

  return (
    <Modal
      open={isOnboardingOpen}
      onClose={closeOnboarding}
      title={currentStep.title}
      subtitle={`Guide de prise en main · ${isSoloMode ? 'Mode Solo' : session.permissions.label} · Étape ${stepIndex + 1} sur ${steps.length}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {currentStep.description}
        </p>

        <ul className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          {currentStep.highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400"
                aria-hidden="true"
              />
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="flex items-center justify-between pt-2">
          <div className="flex items-center gap-1.5">
            {steps.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all ${
                  idx === stepIndex
                    ? 'w-5 bg-blue-700 dark:bg-blue-500'
                    : 'w-1.5 bg-slate-200 dark:bg-slate-700'
                }`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            {stepIndex > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Précédent
              </Button>
            )}
            {isLastStep ? (
              <Button size="sm" onClick={closeOnboarding}>
                Terminer le guide
              </Button>
            ) : (
              <Button
                size="sm"
                onClick={() =>
                  setStepIndex((prev) => Math.min(steps.length - 1, prev + 1))
                }
                leftIcon={<ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                Suivant
              </Button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
