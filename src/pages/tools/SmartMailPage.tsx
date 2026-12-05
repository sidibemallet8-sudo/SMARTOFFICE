import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Edit3,
  FileEdit,
  Inbox,
  Mail,
  RefreshCw,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';
import { ApiClientError } from '../../services/api/apiClient';
import {
  getMailConnectorReadiness,
  mailService,
} from '../../services/api/mailService';
import { parseOAuthCallbackParams } from '../../services/api/oauthConnectors';
import type {
  SmartMailAccount,
  SmartMailMessage,
  SmartMailProvider,
} from '../../types/tools';
import { cn } from '../../utils/cn';

type MailFolder = 'inbox' | 'sent' | 'drafts' | 'archive';

export function SmartMailPage() {
  const { t } = useTranslation();
  const { isPreviewMode, session } = useAuth();
  const readiness = getMailConnectorReadiness();

  const [accounts, setAccounts] = useState<SmartMailAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(null);
  const [folder, setFolder] = useState<MailFolder>('inbox');
  const [messages, setMessages] = useState<SmartMailMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<SmartMailMessage | null>(
    null
  );
  const [feedback, setFeedback] = useState<string | null>(null);
  const [loadingMessages, setLoadingMessages] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [toInput, setToInput] = useState('');
  const [subjectInput, setSubjectInput] = useState('');
  const [bodyInput, setBodyInput] = useState('');

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const callback = parseOAuthCallbackParams(window.location.search);
    if (callback.hasCallbackParams && callback.userMessage) {
      setFeedback(callback.userMessage);
    }
  }, []);

  useEffect(() => {
    if (isPreviewMode || !session.member) return;
    let cancelled = false;
    mailService
      .listConnectedAccounts()
      .then((list) => {
        if (cancelled) return;
        setAccounts(list);
        if (list.length > 0) {
          setSelectedAccountId(list[0].id);
        }
      })
      .catch(() => {
        // Endpoint SMART MAIL non encore exposé sur le backend FastAPI
      });
    return () => {
      cancelled = true;
    };
  }, [isPreviewMode, session.member]);

  const loadFolderMessages = async (accountId: string, nextFolder: MailFolder) => {
    setLoadingMessages(true);
    setFeedback(null);
    try {
      const list = await mailService.listMessages(accountId, nextFolder);
      setMessages(list);
      setSelectedMessage(list[0] ?? null);
    } catch (err) {
      setMessages([]);
      setFeedback(
        err instanceof ApiClientError
          ? err.message
          : 'Impossible de charger les messages depuis le serveur.'
      );
    } finally {
      setLoadingMessages(false);
    }
  };

  useEffect(() => {
    if (!selectedAccountId) return;
    void loadFolderMessages(selectedAccountId, folder);
  }, [selectedAccountId, folder]);

  const handleStartOAuth = async (provider: SmartMailProvider) => {
    setFeedback(null);
    if (isPreviewMode) {
      setFeedback(
        'Connectez-vous à un compte SMARTOFFICE authentifié pour lier une boîte Gmail ou Outlook via OAuth 2.0.'
      );
      return;
    }
    const target = readiness.find((r) => r.provider === provider);
    if (target && !target.readyForAuthLaunch) {
      setFeedback(
        `Autorisation ${provider === 'gmail' ? 'Gmail' : 'Outlook'} bloquée : ${target.blockingReasons.join(' ')}`
      );
      return;
    }
    try {
      const res = await mailService.startOAuthFlow(provider);
      if (res.authorizationUrl) {
        window.location.assign(res.authorizationUrl);
      }
    } catch (err) {
      const detail =
        err instanceof ApiClientError
          ? err.message
          : 'Route backend OAuth non encore active.';
      setFeedback(
        `Connexion ${provider === 'gmail' ? 'Gmail' : 'Outlook'} en attente de configuration serveur (${detail}). Variable publique attendue : ${target?.envVarName ?? ''}.`
      );
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccountId) {
      setFeedback(
        'Aucun compte OAuth connecté : impossible d’envoyer un e-mail.'
      );
      return;
    }
    const recipients = toInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (recipients.length === 0 || !subjectInput.trim()) {
      setFeedback('Veuillez renseigner au moins un destinataire et un objet.');
      return;
    }
    try {
      await mailService.sendMessage(selectedAccountId, {
        to: recipients,
        subject: subjectInput.trim(),
        bodyText: bodyInput,
      });
      setComposeOpen(false);
      setToInput('');
      setSubjectInput('');
      setBodyInput('');
      void loadFolderMessages(selectedAccountId, folder);
    } catch (err) {
      setFeedback(
        err instanceof ApiClientError
          ? err.message
          : 'L’envoi d’e-mail nécessite le service backend SMART MAIL.'
      );
    }
  };

  const folders: Array<{ id: MailFolder; label: string; icon: typeof Inbox }> = [
    { id: 'inbox', label: t('mail.folderInbox'), icon: Inbox },
    { id: 'sent', label: t('mail.folderSent'), icon: Send },
    { id: 'drafts', label: t('mail.folderDrafts'), icon: FileEdit },
    { id: 'archive', label: t('mail.folderArchive'), icon: Archive },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('mail.title')}
        subtitle={t('mail.subtitle')}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/tools">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                SMART TOOLS
              </Button>
            </Link>
            <Button
              size="sm"
              disabled={!selectedAccountId}
              onClick={() => setComposeOpen(true)}
              leftIcon={<Edit3 className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              {t('mail.compose')}
            </Button>
          </div>
        }
      />

      {/* Avertissement de sécurité OAuth 2.0 (zéro mot de passe messagerie) */}
      <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50/70 p-4 text-xs leading-relaxed text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/30 dark:text-blue-200">
        <ShieldCheck
          className="mt-0.5 h-4 w-4 shrink-0 text-blue-700 dark:text-blue-400"
          aria-hidden="true"
        />
        <div>
          <p className="font-semibold">Connexion exclusivement via OAuth 2.0</p>
          <p className="mt-0.5">{t('mail.securityNotice')}</p>
        </div>
      </div>

      {/* Connecteurs Gmail & Microsoft Outlook */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {readiness.map((connector) => {
          const connectedAcc = accounts.find(
            (a) => a.provider === connector.provider
          );
          return (
            <Card key={connector.provider} padding="md">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {connector.label}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Scopes OAuth : {connector.requiredScopes.join(', ')}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Origine : {connector.currentOrigin || 'N/A'}{' '}
                    {connector.originAllowed ? '(autorisée)' : '(HTTPS requis)'}
                  </p>
                  <p className="mt-0.5 break-all font-mono text-[11px] text-slate-500 dark:text-slate-400">
                    Callback :{' '}
                    {connector.expectedRedirectUri ?? 'VITE_API_BASE_URL requise'}
                  </p>
                  {connector.tenantId && (
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      Tenant Entra ID : {connector.tenantId}
                    </p>
                  )}
                </div>
                <StatusIndicator
                  tone={
                    connectedAcc
                      ? 'success'
                      : connector.readyForAuthLaunch ||
                          connector.oauthClientConfigured
                        ? 'warning'
                        : 'neutral'
                  }
                  label={
                    connectedAcc
                      ? 'Connecté'
                      : connector.readyForAuthLaunch
                        ? 'Prêt à autoriser'
                        : connector.oauthClientConfigured
                          ? 'Configuration incomplète'
                          : 'OAuth non configuré'
                  }
                />
              </div>

              {connector.clientIdFormatWarning && (
                <p className="mt-2.5 text-[11px] text-amber-700 dark:text-amber-300">
                  {connector.clientIdFormatWarning}
                </p>
              )}

              {connector.blockingReasons.length > 0 && (
                <ul className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {connector.blockingReasons.map((reason) => (
                    <li key={reason} className="flex items-start gap-1.5">
                      <AlertCircle
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                        aria-hidden="true"
                      />
                      <span>{reason}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
                  {connector.envVarName}
                </span>
                <Button
                  size="sm"
                  variant={connectedAcc ? 'secondary' : 'primary'}
                  onClick={() => void handleStartOAuth(connector.provider)}
                  leftIcon={<Mail className="h-3.5 w-3.5" aria-hidden="true" />}
                >
                  {connector.provider === 'gmail'
                    ? t('mail.connectGmail')
                    : t('mail.connectOutlook')}
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
        >
          {feedback}
        </div>
      )}

      {/* Interface boîte de réception (zéro faux e-mails) */}
      <Card padding="md">
        <CardHeader
          title="Boîte de réception unifiée"
          subtitle={
            accounts.length > 0
              ? `Compte actif : ${accounts.find((a) => a.id === selectedAccountId)?.email ?? ''}`
              : 'Connectez une messagerie OAuth 2.0 pour synchroniser vos dossiers'
          }
          action={
            selectedAccountId ? (
              <Button
                variant="ghost"
                size="sm"
                isLoading={loadingMessages}
                onClick={() => void loadFolderMessages(selectedAccountId, folder)}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
              >
                {t('common.refresh')}
              </Button>
            ) : undefined
          }
        />

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Dossiers */}
          <div className="space-y-1 lg:col-span-3">
            {folders.map((f) => {
              const Icon = f.icon;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFolder(f.id)}
                  className={cn(
                    'flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                    folder === f.id
                      ? 'bg-blue-50 text-blue-800 dark:bg-blue-950/60 dark:text-blue-300'
                      : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{f.label}</span>
                </button>
              );
            })}
          </div>

          {/* Liste & lecture */}
          <div className="lg:col-span-9">
            {accounts.length === 0 ? (
              <EmptyState
                icon={<Mail className="h-5 w-5" />}
                title={t('mail.emptyTitle')}
                description={t('mail.emptyDesc')}
              />
            ) : messages.length === 0 ? (
              <EmptyState
                icon={<Inbox className="h-5 w-5" />}
                title="Aucun e-mail dans ce dossier"
                description="Votre messagerie synchronisée ne contient aucun message pour le dossier sélectionné."
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
                <ul className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800 md:col-span-5">
                  {messages.map((m) => (
                    <li
                      key={m.id}
                      onClick={() => setSelectedMessage(m)}
                      className={cn(
                        'p-3 text-xs cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50',
                        selectedMessage?.id === m.id &&
                          'bg-blue-50/50 dark:bg-blue-950/30'
                      )}
                    >
                      <p className="font-semibold text-slate-900 dark:text-white truncate">
                        {m.subject || '(Sans objet)'}
                      </p>
                      <p className="mt-0.5 text-slate-500 truncate">{m.from}</p>
                      <p className="mt-1 text-slate-400 line-clamp-2">{m.snippet}</p>
                    </li>
                  ))}
                </ul>

                <div className="rounded-lg border border-slate-200 p-4 dark:border-slate-800 md:col-span-7">
                  {selectedMessage ? (
                    <div className="space-y-3 text-xs">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                        {selectedMessage.subject}
                      </h3>
                      <p className="text-slate-500">
                        De : {selectedMessage.from} · {selectedMessage.receivedAt}
                      </p>
                      <div className="whitespace-pre-wrap border-t border-slate-100 pt-3 leading-relaxed text-slate-700 dark:border-slate-800 dark:text-slate-300">
                        {selectedMessage.bodyText}
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Sélectionnez un message pour le consulter.
                    </p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </Card>

      <Modal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        title={t('mail.compose')}
        subtitle="Envoi sécurisé via le compte OAuth 2.0 autorisé"
      >
        <form onSubmit={(e) => void handleSendMessage(e)} className="space-y-3">
          <Input
            label="Destinataire(s)"
            placeholder="nom@entreprise.fr"
            value={toInput}
            onChange={(e) => setToInput(e.target.value)}
          />
          <Input
            label="Objet"
            placeholder="Objet du message"
            value={subjectInput}
            onChange={(e) => setSubjectInput(e.target.value)}
          />
          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400">
              Message
            </label>
            <textarea
              rows={5}
              value={bodyInput}
              onChange={(e) => setBodyInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setComposeOpen(false)}
            >
              {t('common.cancel')}
            </Button>
            <Button type="submit" size="sm">
              Envoyer
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
