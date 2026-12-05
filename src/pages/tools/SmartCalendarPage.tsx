import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Download,
  Plus,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../components/layout/PageHeader';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Input';
import { StatusIndicator } from '../../components/ui/StatusIndicator';
import { useAuth } from '../../contexts/AuthContext';
import { ApiClientError } from '../../services/api/apiClient';
import {
  buildIcsCalendarFile,
  calendarService,
  getCalendarConnectorStatus,
} from '../../services/api/calendarService';
import { parseOAuthCallbackParams } from '../../services/api/oauthConnectors';
import type { WorkspaceEvent } from '../../types/workspace';

export function SmartCalendarPage() {
  const {
    session,
    scopedData,
    isSoloMode,
    isPreviewMode,
    createPersonalEvent,
  } = useAuth();
  const status = getCalendarConnectorStatus();

  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [eventLocation, setEventLocation] = useState('Local / SMARTOFFICE');
  const [remoteEvents, setRemoteEvents] = useState<WorkspaceEvent[]>([]);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const callback = parseOAuthCallbackParams(window.location.search);
    if (callback.hasCallbackParams && callback.userMessage) {
      setFeedback(callback.userMessage);
    }
  }, []);

  useEffect(() => {
    if (isPreviewMode || !session.member || !status.backendApiConfigured) return;
    if (!isSoloMode && !session.organizationId) return;

    let cancelled = false;
    calendarService
      .listRemoteEvents(
        isSoloMode ? 'personal_workspace' : 'organization_workspace',
        session.organizationId
      )
      .then((list) => {
        if (!cancelled) setRemoteEvents(list);
      })
      .catch(() => {
        // Endpoints SMART CALENDAR non encore exposés sur FastAPI
      });

    return () => {
      cancelled = true;
    };
  }, [
    isPreviewMode,
    isSoloMode,
    session.member,
    session.organizationId,
    status.backendApiConfigured,
  ]);

  const mergedEvents = [...scopedData.events, ...remoteEvents];

  const handleAddLocalEvent = async (e: FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!eventTitle.trim()) {
      setFeedback('Veuillez saisir un intitulé pour l’événement.');
      return;
    }

    if (isSoloMode) {
      await createPersonalEvent(
        eventTitle,
        eventDate,
        eventTime,
        eventLocation
      );
      setEventTitle('');
      setEventDate('');
      setEventTime('');
      setFeedback(
        'Événement enregistré localement dans IndexedDB et ajouté à la file de synchronisation.'
      );
      return;
    }

    if (isPreviewMode || !session.member) {
      setFeedback(
        'En mode prévisualisation, aucun événement n’est enregistré. Connectez-vous en Mode Solo ou Organisation.'
      );
      return;
    }

    if (!status.backendApiConfigured) {
      setFeedback(
        'Aucune URL backend configurée dans VITE_API_BASE_URL : impossible d’enregistrer un événement serveur.'
      );
      return;
    }

    try {
      const created = await calendarService.createRemoteEvent(
        'organization_workspace',
        {
          title: eventTitle.trim(),
          dateLabel: eventDate.trim() || 'À définir',
          timeRange: eventTime.trim() || 'Journée',
          locationOrMode: eventLocation.trim() || 'Organisation',
          category: 'Calendrier',
        },
        session.organizationId
      );
      setRemoteEvents((prev) => [created, ...prev]);
      setEventTitle('');
      setEventDate('');
      setEventTime('');
    } catch (err) {
      setFeedback(
        err instanceof ApiClientError
          ? err.message
          : 'L’enregistrement serveur requiert les routes SMART CALENDAR sur FastAPI.'
      );
    }
  };

  const handleSyncGoogleCalendar = async () => {
    setFeedback(null);
    if (isPreviewMode || !session.member) {
      setFeedback(
        'Connectez-vous à un compte SMARTOFFICE authentifié pour synchroniser Google Calendar.'
      );
      return;
    }

    if (!status.googleSyncReady) {
      setFeedback(
        `Synchronisation Google Calendar impossible : ${status.blockingReasons.join(' ')}`
      );
      return;
    }

    setSyncing(true);
    try {
      const res = await calendarService.syncGoogleCalendar();
      if (Array.isArray(res.events)) {
        setRemoteEvents(res.events);
      }
      setFeedback(
        `Synchronisation terminée (${res.syncedEventsCount} événement(s)).`
      );
    } catch (err) {
      setFeedback(
        err instanceof ApiClientError
          ? `Synchronisation Google Calendar en attente backend : ${err.message}`
          : 'Route backend /me/calendar/google/sync non encore déployée sur FastAPI.'
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleConnectGoogleCalendar = async () => {
    setFeedback(null);
    if (isPreviewMode || !session.member) {
      setFeedback(
        'Connectez-vous à un compte SMARTOFFICE authentifié pour autoriser Google Calendar.'
      );
      return;
    }

    if (!status.googleSyncReady) {
      setFeedback(status.blockingReasons.join(' '));
      return;
    }

    try {
      const res = await calendarService.startGoogleCalendarOAuth();
      if (res.authorizationUrl) {
        window.location.assign(res.authorizationUrl);
      }
    } catch (err) {
      setFeedback(
        err instanceof ApiClientError
          ? err.message
          : 'Route OAuth Google Calendar (/me/calendar/oauth/google/start) non encore exposée sur FastAPI.'
      );
    }
  };

  const handleExportIcs = () => {
    if (mergedEvents.length === 0) return;
    const icsContent = buildIcsCalendarFile(mergedEvents);
    const blob = new Blob([icsContent], {
      type: 'text/calendar;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smartoffice-calendar.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="SMART CALENDAR"
        subtitle="Événements locaux (IndexedDB / Mode Solo) et synchronisation préparée avec Google Calendar via OAuth 2.0."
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
              variant="secondary"
              size="sm"
              disabled={mergedEvents.length === 0}
              onClick={handleExportIcs}
              leftIcon={<Download className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Exporter .ics
            </Button>
          </div>
        }
      />

      {/* État du connecteur Google Calendar & stockage local */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Card padding="md">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Agenda local (IndexedDB)
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {isSoloMode
                  ? 'Actif en Mode Solo avec mise en file de synchronisation incrémentale.'
                  : 'Stockage local disponible pour le Mode Solo ; mode Organisation relié à FastAPI.'}
              </p>
            </div>
            <StatusIndicator
              tone={status.localIndexedDbAvailable ? 'success' : 'warning'}
              label={
                status.localIndexedDbAvailable
                  ? 'Stockage prêt'
                  : 'IndexedDB indisponible'
              }
            />
          </div>
        </Card>

        <Card padding="md">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                Google Calendar (OAuth 2.0)
              </h2>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Scopes : {status.googleOAuth.scopesByCapability.calendar.join(', ')}
              </p>
              <p className="mt-1 font-mono text-[11px] text-slate-500 dark:text-slate-400">
                Origine : {status.googleOAuth.originCheck.origin || 'N/A'}
              </p>
            </div>
            <StatusIndicator
              tone={status.googleSyncReady ? 'warning' : 'neutral'}
              label={
                status.googleSyncReady
                  ? 'Prêt à autoriser'
                  : 'Configuration requise'
              }
            />
          </div>

          {status.blockingReasons.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
              {status.blockingReasons.map((reason) => (
                <li key={reason} className="flex items-start gap-1.5">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
                  <span>{reason}</span>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleConnectGoogleCalendar()}
              leftIcon={<ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Autoriser Google Calendar
            </Button>
            <Button
              size="sm"
              isLoading={syncing}
              onClick={() => void handleSyncGoogleCalendar()}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              Synchroniser
            </Button>
          </div>
        </Card>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300"
        >
          {feedback}
        </div>
      )}

      {/* Création événement local + liste unifiée */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-5">
          <CardHeader
            title="Nouvel événement"
            subtitle={
              isSoloMode
                ? 'Enregistré dans votre agenda local Mode Solo'
                : 'Enregistrement via API FastAPI (si configurée)'
            }
          />
          <form onSubmit={(e) => void handleAddLocalEvent(e)} className="mt-4 space-y-3">
            <Input
              label="Intitulé"
              placeholder="Ex. Comité produit / Point client"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
            />
            <Input
              label="Date"
              placeholder="Ex. 12 déc. 2026"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
            />
            <Input
              label="Horaire"
              placeholder="Ex. 14:00 - 15:00"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
            />
            <Input
              label="Lieu ou mode"
              placeholder="Ex. Bureau / LiveKit / Google Meet"
              value={eventLocation}
              onChange={(e) => setEventLocation(e.target.value)}
            />
            <Button
              type="submit"
              size="sm"
              className="w-full"
              leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
            >
              Ajouter au calendrier
            </Button>
          </form>
        </Card>

        <Card padding="md" className="lg:col-span-7">
          <CardHeader
            title="Événements enregistrés"
            subtitle="Événements locaux Mode Solo et événements synchronisés"
          />
          <div className="mt-4">
            {mergedEvents.length === 0 ? (
              <EmptyState
                icon={<Calendar className="h-5 w-5" />}
                title="Aucun événement planifié"
                description="Ajoutez vos rendez-vous locaux ci-contre ou synchronisez Google Calendar dès que le backend et OAuth sont configurés."
              />
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                {mergedEvents.map((evt) => (
                  <li
                    key={evt.id}
                    className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        {evt.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {evt.dateLabel} · {evt.timeRange}
                      </p>
                    </div>
                    <span className="text-xs font-medium text-blue-700 dark:text-blue-400">
                      {evt.locationOrMode}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
