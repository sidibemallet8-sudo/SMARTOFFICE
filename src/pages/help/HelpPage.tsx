import {
  BookOpen,
  Compass,
  FolderKanban,
  GitPullRequest,
  HardDrive,
  HelpCircle,
  PlayCircle,
  Users,
} from 'lucide-react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { useAuth } from '../../contexts/AuthContext';

export function HelpPage() {
  const { session, isSoloMode, openOnboarding } = useAuth();
  const perspective = session.permissions.dashboardPerspective;

  const roleGuideTitle = isSoloMode
    ? 'Parcours recommandé — Mode Solo'
    : perspective === 'director'
      ? 'Parcours recommandé — Direction'
      : perspective === 'manager'
        ? 'Parcours recommandé — Responsable de service'
        : 'Parcours recommandé — Collaborateur';

  const roleSteps = isSoloMode
    ? [
        'Organisez vos notes rapides, listes, tableaux et rendez-vous depuis la Vue générale Mode Solo.',
        'Créez vos projets et tâches personnels dans SMART WORK (enregistrés dans IndexedDB).',
        'Importez vos fichiers personnels par glisser-déposer dans SMART DRIVE.',
        'Explorez SMART TOOLS (SMART MEET, SMART MAIL) et personnalisez la langue (7 langues) dans Paramètres.',
      ]
    : perspective === 'director'
      ? [
          'Configurez l’identité et les informations de votre entreprise dans Paramètres > Organisation.',
          'Invitez vos responsables et collaborateurs depuis SMART PEOPLE à l’aide de codes d’invitation.',
          'Supervisez l’avancement des projets dans SMART WORK et traitez les validations dans SMART FLOW.',
          'Consultez les indicateurs autorisés dans SMART INSIGHT et vérifiez les rôles dans SMART GUARD.',
        ]
      : perspective === 'manager'
        ? [
            'Consultez les activités et tâches de votre service depuis la Vue générale.',
            'Répartissez les missions de votre équipe dans SMART WORK.',
            'Traitez les demandes en attente dans SMART FLOW et partagez vos fichiers dans SMART DRIVE.',
          ]
        : [
            'Retrouvez vos tâches et échéances prioritaires dès votre arrivée sur la Vue générale.',
            'Mettez à jour l’avancement de vos tâches dans SMART WORK.',
            'Soumettez vos demandes internes (congés, matériel, accès) dans SMART FLOW.',
            'Accédez à vos documents autorisés dans SMART DRIVE et aux échanges dans SMART CONNECT.',
          ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Centre d’aide"
        subtitle="Guide de démarrage, présentation des espaces et assistance d’utilisation."
        actions={
          <Button
            size="sm"
            onClick={openOnboarding}
            leftIcon={<PlayCircle className="h-4 w-4" aria-hidden="true" />}
          >
            Relancer le guide interactif
          </Button>
        }
      />

      {/* Parcours guidé selon le rôle */}
      <Card padding="md">
        <CardHeader
          title={roleGuideTitle}
          subtitle={`Adapté à votre espace actuel : ${isSoloMode ? 'Mode Solo' : session.permissions.label}`}
        />
        <ol className="mt-4 space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
          {roleSteps.map((step, idx) => (
            <li key={step} className="flex items-start gap-3">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-50 text-xs font-semibold text-blue-700 tabular-nums dark:bg-blue-950/60 dark:text-blue-300">
                {idx + 1}
              </span>
              <span className="leading-relaxed">{step}</span>
            </li>
          ))}
        </ol>
      </Card>

      {/* Présentation des fonctions principales */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          {
            title: 'SMART PEOPLE',
            desc: 'Annuaire de l’organisation, équipes, gestion des codes d’invitation et approbation des adhésions.',
            icon: Users,
          },
          {
            title: 'SMART WORK',
            desc: 'Suivi des projets, jalons, tâches assignées et échéances.',
            icon: FolderKanban,
          },
          {
            title: 'SMART FLOW',
            desc: 'Soumission et validation des demandes administratives (congés, achats, accès).',
            icon: GitPullRequest,
          },
          {
            title: 'SMART DRIVE',
            desc: 'Classement documentaire par dossiers, droits d’accès, historique des versions et édition bureautique en ligne.',
            icon: HardDrive,
          },
          {
            title: 'SMART TOOLS · Meet & Mail',
            desc: 'Catalogue d’outils incluant SMART MEET (studio WebRTC, partage d’écran, invitations) et SMART MAIL (OAuth 2.0 Gmail & Outlook).',
            icon: Compass,
          },
          {
            title: 'Application installable',
            desc: 'Installez SMARTOFFICE sur ordinateur ou téléphone depuis votre navigateur pour un lancement direct sur votre espace.',
            icon: BookOpen,
          },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} padding="md">
              <div className="flex items-start gap-3">
                <Icon
                  className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
                  aria-hidden="true"
                />
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {item.desc}
                  </p>
                </div>
              </div>
            </Card>
          );
        })}
      </div>

      <Card padding="md">
        <div className="flex items-start gap-3">
          <HelpCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-blue-700 dark:text-blue-400"
            aria-hidden="true"
          />
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              Besoin d’aide pour démarrer ?
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
              Vous pouvez relancer le tutoriel interactif adapté à votre rôle à
              tout moment depuis cette page ou depuis Paramètres &gt;
              Préférences.
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
