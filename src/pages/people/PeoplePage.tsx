import { KeyRound, Mail, Search, UserPlus, Users } from 'lucide-react';
import { useMemo, useState } from 'react';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { ROLE_PERMISSIONS_MAP } from '../../services/permissions/rbac';
import type { UserRole } from '../../types/roles';
import { cn } from '../../utils/cn';
import { validateEmail } from '../../utils/formatters';

type PeopleTab = 'directory' | 'invitations' | 'approvals';

export function PeoplePage() {
  const { session, scopedData } = useAuth();
  const [activeTab, setActiveTab] = useState<PeopleTab>('directory');
  const [query, setQuery] = useState('');
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('employee');
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);

  const canInvite = session.permissions.canManageInvitations;

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return scopedData.members.filter((m) => {
      if (!q) return true;
      return (
        `${m.firstName} ${m.lastName}`.toLowerCase().includes(q) ||
        m.jobTitle.toLowerCase().includes(q) ||
        (m.department ?? '').toLowerCase().includes(q)
      );
    });
  }, [scopedData.members, query]);

  const pendingMembers = useMemo(
    () => scopedData.members.filter((m) => m.status === 'pending_approval'),
    [scopedData.members]
  );

  const handleInviteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !validateEmail(inviteEmail)) {
      setInviteFeedback(
        'Veuillez saisir une adresse e-mail professionnelle valide.'
      );
      return;
    }
    setInviteFeedback(
      'L’envoi d’invitations nécessite l’API serveur dédiée (non incluse dans les 6 routes backend actuelles).'
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART PEOPLE"
        subtitle="Collaborateurs, équipes, adhésions et responsabilités au sein de votre organisation."
        helpText="Consultez les membres de votre organisation. Les responsables et administrateurs autorisés peuvent gérer les invitations et approuver les nouvelles adhésions."
        actions={
          canInvite ? (
            <Button
              size="sm"
              onClick={() => {
                setInviteFeedback(null);
                setInviteModalOpen(true);
              }}
              leftIcon={<UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Inviter un collaborateur
            </Button>
          ) : undefined
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="w-full sm:max-w-xs">
          <Input
            placeholder="Rechercher par nom, poste ou service..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            leftIcon={<Search className="h-4 w-4" aria-hidden="true" />}
          />
        </div>

        {canInvite && (
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-800">
            {(
              [
                { id: 'directory', label: 'Annuaire' },
                { id: 'invitations', label: 'Codes d’invitation' },
                { id: 'approvals', label: 'Adhésions à valider' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  'rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap cursor-pointer transition-colors',
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-900 dark:text-slate-100'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {activeTab === 'directory' && (
        <Card padding="md">
          <CardHeader
            title="Membres de l’organisation"
            subtitle="Liste filtrée selon votre organisation et vos droits d’accès"
          />
          <div className="mt-4">
            {filteredMembers.length === 0 ? (
              <EmptyState
                icon={<Users className="h-5 w-5" />}
                title="Aucun collaborateur pour le moment"
                description={
                  canInvite
                    ? 'Invitez vos premiers collaborateurs ou partagez un code d’invitation pour constituer vos équipes.'
                    : 'Les membres de votre organisation apparaîtront ici dès qu’ils auront rejoint l’espace.'
                }
                actionLabel={canInvite ? 'Préparer une invitation' : undefined}
                onAction={
                  canInvite
                    ? () => {
                        setInviteFeedback(null);
                        setInviteModalOpen(true);
                      }
                    : undefined
                }
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredMembers.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {member.firstName} {member.lastName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {member.jobTitle}
                        {member.department ? ` · ${member.department}` : ''}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      {ROLE_PERMISSIONS_MAP[member.role].label}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {activeTab === 'invitations' && canInvite && (
        <Card padding="md">
          <CardHeader
            title="Codes d’invitation actifs"
            subtitle="Permettent à vos collaborateurs de rejoindre votre organisation en toute sécurité"
          />
          <div className="mt-4">
            {scopedData.invitations.length === 0 ? (
              <EmptyState
                icon={<KeyRound className="h-5 w-5" />}
                title="Aucun code d’invitation généré"
                description="Créez un code d’invitation dédié pour permettre à un employé de s’inscrire et d’être rattaché automatiquement à votre organisation."
                actionLabel="Nouvelle invitation"
                onAction={() => {
                  setInviteFeedback(null);
                  setInviteModalOpen(true);
                }}
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {scopedData.invitations.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="font-mono text-sm font-medium text-slate-900 dark:text-slate-100">
                        {inv.codePreview}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {inv.email ?? 'Code ouvert'} ·{' '}
                        {ROLE_PERMISSIONS_MAP[inv.targetRole].label} · Expire{' '}
                        {inv.expiresAt}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      {inv.status}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {activeTab === 'approvals' && canInvite && (
        <Card padding="md">
          <CardHeader
            title="Demandes d’adhésion en attente"
            subtitle="Collaborateurs ayant utilisé un code d’invitation nécessitant une approbation"
          />
          <div className="mt-4">
            {pendingMembers.length === 0 ? (
              <EmptyState
                icon={<UserPlus className="h-5 w-5" />}
                title="Aucune adhésion en attente"
                description="Lorsqu’un collaborateur s’inscrira avec un code nécessitant une validation, sa demande apparaîtra ici."
              />
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {pendingMembers.map((member) => (
                  <div
                    key={member.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {member.firstName} {member.lastName}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {member.email} · {member.jobTitle}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-amber-700 dark:text-amber-400">
                      En attente de validation
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      <Modal
        open={inviteModalOpen}
        onClose={() => setInviteModalOpen(false)}
        title="Inviter un collaborateur"
        subtitle="Le rattachement à votre organisation est vérifié avant toute ouverture d’accès."
      >
        <form onSubmit={handleInviteSubmit} className="space-y-4">
          <Input
            label="Adresse e-mail professionnelle"
            type="email"
            placeholder="collegue@organisation.fr"
            value={inviteEmail}
            onChange={(e) => setInviteEmail(e.target.value)}
            leftIcon={<Mail className="h-4 w-4" aria-hidden="true" />}
          />

          <div>
            <label
              htmlFor="invite-role"
              className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300"
            >
              Rôle proposé
            </label>
            <select
              id="invite-role"
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as UserRole)}
              className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            >
              {Object.values(ROLE_PERMISSIONS_MAP).map((r) => (
                <option key={r.role} value={r.role}>
                  {r.label}
                </option>
              ))}
            </select>
          </div>

          {inviteFeedback && (
            <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {inviteFeedback}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setInviteModalOpen(false)}
            >
              Fermer
            </Button>
            <Button type="submit" size="sm">
              Préparer l’invitation
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
