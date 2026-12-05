import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  Check,
  ExternalLink,
  Globe,
  Lock,
  LogOut,
  MessageSquare,
  Mic,
  MicOff,
  MonitorUp,
  Plus,
  Radio,
  Send,
  ShieldCheck,
  Users,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import {
  ConnectionState,
  Room,
  RoomEvent,
  Track,
  type RemoteParticipant,
  type RemoteTrack,
} from 'livekit-client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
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
  getMeetInfrastructureStatus,
  meetService,
} from '../../services/api/meetService';
import { ROLE_PERMISSIONS_MAP } from '../../services/permissions/rbac';
import type { WorkspaceMember } from '../../types/organization';
import type { UserRole } from '../../types/roles';
import type {
  SmartMeetAccessRequest,
  SmartMeetChatMessage,
  SmartMeetEngineMode,
  SmartMeetRoom,
  SmartMeetRoomType,
  SmartMeetSecurityLevel,
} from '../../types/tools';
import { cn } from '../../utils/cn';

const LIVEKIT_CHAT_TOPIC = 'smartmeet-chat';

interface LiveKitChatPacket {
  type: 'smartmeet_chat';
  id: string;
  senderName: string;
  text: string;
  sentAt: string;
}

interface RemoteParticipantSnapshot {
  sid: string;
  identity: string;
  name: string;
  cameraTrack: RemoteTrack | null;
  screenShareTrack: RemoteTrack | null;
  audioTracks: RemoteTrack[];
  isCameraEnabled: boolean;
  isMicEnabled: boolean;
}

function RemoteAudioTrackPlayer({ track }: { track: RemoteTrack }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    track.attach(el);
    return () => {
      track.detach(el);
    };
  }, [track]);

  return <audio ref={audioRef} autoPlay playsInline className="hidden" />;
}

function RemoteParticipantTile({
  participant,
}: {
  participant: RemoteParticipantSnapshot;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const screenRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !participant.cameraTrack) return;
    participant.cameraTrack.attach(el);
    return () => {
      participant.cameraTrack?.detach(el);
    };
  }, [participant.cameraTrack]);

  useEffect(() => {
    const el = screenRef.current;
    if (!el || !participant.screenShareTrack) return;
    participant.screenShareTrack.attach(el);
    return () => {
      participant.screenShareTrack?.detach(el);
    };
  }, [participant.screenShareTrack]);

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-950 p-2 dark:border-slate-800">
      <div className="relative aspect-video overflow-hidden rounded-md bg-slate-900">
        {participant.cameraTrack && participant.isCameraEnabled ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-slate-400">
            <VideoOff className="h-6 w-6" aria-hidden="true" />
            <span className="text-[11px]">Caméra désactivée</span>
          </div>
        )}
        <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded bg-slate-900/85 px-2 py-0.5 text-[11px] text-white">
          <span className="truncate max-w-[140px]">{participant.name}</span>
          {!participant.isMicEnabled && (
            <MicOff className="h-3 w-3 text-red-400" aria-hidden="true" />
          )}
        </div>
      </div>

      {participant.screenShareTrack && (
        <div className="relative aspect-video overflow-hidden rounded-md border border-blue-800/60 bg-slate-900">
          <video
            ref={screenRef}
            autoPlay
            playsInline
            className="h-full w-full object-contain"
          />
          <div className="absolute bottom-2 left-2 rounded bg-blue-950/90 px-2 py-0.5 text-[11px] text-blue-200">
            Partage d’écran · {participant.name}
          </div>
        </div>
      )}

      {participant.audioTracks.map((audioTrack) => (
        <RemoteAudioTrackPlayer key={audioTrack.sid} track={audioTrack} />
      ))}
    </div>
  );
}

const ROLE_ORDER: UserRole[] = [
  'owner',
  'admin',
  'director',
  'manager',
  'project_lead',
  'employee',
  'external',
];

export function SmartMeetPage() {
  const { t } = useTranslation();
  const { session, isSoloMode, isPreviewMode, scopedData } = useAuth();
  const infra = getMeetInfrastructureStatus();

  const [rooms, setRooms] = useState<SmartMeetRoom[]>([]);
  const [accessRequests, setAccessRequests] = useState<SmartMeetAccessRequest[]>([]);
  const [activeRoom, setActiveRoom] = useState<SmartMeetRoom | null>(null);
  const [backendNotice, setBackendNotice] = useState<string | null>(null);

  // Formulaire de création (SMART MEET Dual : LiveKit intégré vs Google Meet externe)
  const [engineMode, setEngineMode] = useState<SmartMeetEngineMode>('livekit');
  const [externalMeetUrl, setExternalMeetUrl] = useState('');
  const [isGeneratingMeetLink, setIsGeneratingMeetLink] = useState(false);
  const [title, setTitle] = useState('');
  const [roomType, setRoomType] = useState<SmartMeetRoomType>('instant');
  const [scheduledFor, setScheduledFor] = useState('');
  const [securityLevel, setSecurityLevel] =
    useState<SmartMeetSecurityLevel>('private_invite');
  const [selectedMemberIds, setSelectedMemberIds] = useState<string[]>([]);
  const [isCreating, setIsCreating] = useState(false);

  // Studio WebRTC local (caméra, micro, partage d'écran) + Client SFU LiveKit
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const livekitRoomRef = useRef<Room | null>(null);

  const [mediaActive, setMediaActive] = useState(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [availableDevices, setAvailableDevices] = useState<MediaDeviceInfo[]>([]);

  const [livekitConnectionState, setLivekitConnectionState] =
    useState<ConnectionState>(ConnectionState.Disconnected);
  const [livekitConnectedRoomId, setLivekitConnectedRoomId] = useState<string | null>(
    null
  );
  const [isConnectingLivekit, setIsConnectingLivekit] = useState(false);
  const [livekitError, setLivekitError] = useState<string | null>(null);
  const [remoteParticipants, setRemoteParticipants] = useState<
    RemoteParticipantSnapshot[]
  >([]);

  // Chat de session (LiveKit DataChannel si connecté, sinon local)
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState<SmartMeetChatMessage[]>([]);

  const isLivekitConnected =
    livekitConnectionState === ConnectionState.Connected ||
    livekitConnectionState === ConnectionState.Reconnecting;

  const membersByRole = useMemo(() => {
    const groups: Partial<Record<UserRole, WorkspaceMember[]>> = {};
    for (const member of scopedData.members) {
      if (member.id === session.member?.id) continue;
      const list = groups[member.role] ?? [];
      list.push(member);
      groups[member.role] = list;
    }
    return groups;
  }, [scopedData.members, session.member?.id]);

  // Chargement honnête des réunions existantes depuis le backend si connecté
  useEffect(() => {
    if (isPreviewMode || !session.member) return;
    if (!isSoloMode && !session.organizationId) return;

    let cancelled = false;
    meetService
      .listRooms(
        isSoloMode ? 'personal_workspace' : 'organization_workspace',
        session.organizationId
      )
      .then((list) => {
        if (!cancelled) setRooms(list);
      })
      .catch(() => {
        // Endpoints Meet non encore déployés sur FastAPI : état vide honnête
      });

    return () => {
      cancelled = true;
    };
  }, [isPreviewMode, isSoloMode, session.member, session.organizationId]);

  // Chargement des demandes d'accès pour une salle organisationnelle persistée
  useEffect(() => {
    if (
      isPreviewMode ||
      isSoloMode ||
      !session.organizationId ||
      !activeRoom ||
      activeRoom.engineMode === 'google_meet' ||
      activeRoom.id.startsWith('local_room_')
    ) {
      setAccessRequests([]);
      return;
    }

    let cancelled = false;
    meetService
      .listAccessRequests(session.organizationId, activeRoom.id)
      .then((list) => {
        if (!cancelled) setAccessRequests(list);
      })
      .catch(() => {
        if (!cancelled) setAccessRequests([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeRoom, isPreviewMode, isSoloMode, session.organizationId]);

  const syncRemoteParticipants = useCallback((lkRoom: Room) => {
    const snapshots: RemoteParticipantSnapshot[] = Array.from(
      lkRoom.remoteParticipants.values()
    ).map((participant: RemoteParticipant) => {
      let cameraTrack: RemoteTrack | null = null;
      let screenShareTrack: RemoteTrack | null = null;
      const audioTracks: RemoteTrack[] = [];
      let isCameraEnabled = false;
      let isMicEnabled = false;

      for (const pub of participant.trackPublications.values()) {
        if (pub.source === Track.Source.Camera) {
          isCameraEnabled = !pub.isMuted && Boolean(pub.track);
          if (pub.track && !pub.isMuted) {
            cameraTrack = pub.track as RemoteTrack;
          }
        } else if (pub.source === Track.Source.ScreenShare) {
          if (pub.track && !pub.isMuted) {
            screenShareTrack = pub.track as RemoteTrack;
          }
        } else if (pub.kind === Track.Kind.Audio) {
          if (pub.source === Track.Source.Microphone) {
            isMicEnabled = !pub.isMuted;
          }
          if (pub.track && !pub.isMuted) {
            audioTracks.push(pub.track as RemoteTrack);
          }
        }
      }

      return {
        sid: participant.sid,
        identity: participant.identity,
        name: participant.name || participant.identity,
        cameraTrack,
        screenShareTrack,
        audioTracks,
        isCameraEnabled,
        isMicEnabled,
      };
    });
    setRemoteParticipants(snapshots);
  }, []);

  const syncLocalPublishedTracks = useCallback((lkRoom: Room) => {
    const localP = lkRoom.localParticipant;
    const camPub = localP.getTrackPublication(Track.Source.Camera);
    const micPub = localP.getTrackPublication(Track.Source.Microphone);
    const screenPub = localP.getTrackPublication(Track.Source.ScreenShare);

    const hasCam = Boolean(camPub?.track && !camPub.isMuted);
    const hasMic = Boolean(micPub?.track && !micPub.isMuted);
    const hasScreen = Boolean(screenPub?.track && !screenPub.isMuted);

    if (localVideoRef.current) {
      if (camPub?.track) {
        camPub.track.attach(localVideoRef.current);
      } else {
        localVideoRef.current.srcObject = null;
      }
    }

    if (screenVideoRef.current) {
      if (screenPub?.track) {
        screenPub.track.attach(screenVideoRef.current);
      } else {
        screenVideoRef.current.srcObject = null;
      }
    }

    setMediaActive(Boolean(camPub?.track || micPub?.track));
    setCamEnabled(hasCam);
    setMicEnabled(hasMic);
    setIsScreenSharing(hasScreen);
  }, []);

  const stopRawBrowserStreams = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        track.stop();
      }
      screenStreamRef.current = null;
    }
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
  }, []);

  const disconnectLiveKitRoom = useCallback(async () => {
    const current = livekitRoomRef.current;
    livekitRoomRef.current = null;
    if (current) {
      current.removeAllListeners();
      try {
        await current.disconnect();
      } catch {
        // Ignorer les erreurs lors de la fermeture de socket
      }
    }
    setLivekitConnectionState(ConnectionState.Disconnected);
    setLivekitConnectedRoomId(null);
    setRemoteParticipants([]);
    setIsConnectingLivekit(false);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;
    if (screenVideoRef.current) screenVideoRef.current.srcObject = null;
    setMediaActive(false);
    setIsScreenSharing(false);
  }, []);

  const connectToLiveKitRoom = useCallback(
    async (room: SmartMeetRoom) => {
      if (room.engineMode === 'google_meet') return;

      setLivekitError(null);
      if (isPreviewMode || !session.member) {
        setLivekitError(
          'Connectez-vous à un compte SMARTOFFICE authentifié pour obtenir un jeton LiveKit auprès du backend.'
        );
        return;
      }
      if (!infra.dualMode.livekitReady) {
        setLivekitError(infra.dualMode.livekitBlockingReasons.join(' '));
        return;
      }
      if (!isSoloMode && !session.organizationId) {
        setLivekitError(
          'Aucune organisation active pour demander un jeton de salle LiveKit.'
        );
        return;
      }

      if (livekitRoomRef.current) {
        await disconnectLiveKitRoom();
      }

      stopRawBrowserStreams();
      setIsConnectingLivekit(true);
      setLivekitConnectionState(ConnectionState.Connecting);

      try {
        const tokenRes = isSoloMode
          ? await meetService.requestSoloJoinToken(room.id)
          : await meetService.requestJoinToken(session.organizationId!, room.id);

        if (!tokenRes?.participantToken) {
          throw new Error('Jeton participant LiveKit vide retourné par le serveur.');
        }

        const candidateWsUrl = tokenRes.signalingUrl?.trim() || infra.signalingUrl;
        if (
          !candidateWsUrl ||
          (!candidateWsUrl.startsWith('ws://') &&
            !candidateWsUrl.startsWith('wss://'))
        ) {
          throw new Error(
            'URL WebSocket LiveKit invalide (VITE_MEET_WS_URL doit utiliser ws:// ou wss://).'
          );
        }

        const lkRoom = new Room({
          adaptiveStream: true,
          dynacast: true,
        });

        const refreshParticipants = () => syncRemoteParticipants(lkRoom);
        const refreshLocal = () => syncLocalPublishedTracks(lkRoom);

        lkRoom
          .on(RoomEvent.ConnectionStateChanged, (state) => {
            setLivekitConnectionState(state);
          })
          .on(RoomEvent.Disconnected, () => {
            if (livekitRoomRef.current === lkRoom) {
              livekitRoomRef.current = null;
              setLivekitConnectedRoomId(null);
            }
            setLivekitConnectionState(ConnectionState.Disconnected);
            setRemoteParticipants([]);
            setMediaActive(false);
            setIsScreenSharing(false);
          })
          .on(RoomEvent.ParticipantConnected, refreshParticipants)
          .on(RoomEvent.ParticipantDisconnected, refreshParticipants)
          .on(RoomEvent.TrackSubscribed, refreshParticipants)
          .on(RoomEvent.TrackUnsubscribed, refreshParticipants)
          .on(RoomEvent.TrackPublished, refreshParticipants)
          .on(RoomEvent.TrackUnpublished, refreshParticipants)
          .on(RoomEvent.TrackMuted, refreshParticipants)
          .on(RoomEvent.TrackUnmuted, refreshParticipants)
          .on(RoomEvent.LocalTrackPublished, refreshLocal)
          .on(RoomEvent.LocalTrackUnpublished, refreshLocal)
          .on(RoomEvent.DataReceived, (payload, participant, _kind, topic) => {
            if (topic && topic !== LIVEKIT_CHAT_TOPIC) return;
            try {
              const raw = new TextDecoder().decode(payload);
              const parsed = JSON.parse(raw) as Partial<LiveKitChatPacket>;
              if (
                parsed?.type !== 'smartmeet_chat' ||
                typeof parsed.text !== 'string' ||
                !parsed.text.trim()
              ) {
                return;
              }
              const incoming: SmartMeetChatMessage = {
                id: parsed.id || `lk_msg_${Date.now()}_${Math.random()}`,
                senderName:
                  parsed.senderName ||
                  participant?.name ||
                  participant?.identity ||
                  'Participant',
                text: parsed.text.trim(),
                sentAt: parsed.sentAt || new Date().toLocaleTimeString(),
              };
              setChatMessages((prev) =>
                prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]
              );
            } catch {
              // Ignorer les paquets non JSON
            }
          });

        await lkRoom.connect(candidateWsUrl, tokenRes.participantToken);
        livekitRoomRef.current = lkRoom;
        setLivekitConnectedRoomId(room.id);
        setLivekitConnectionState(lkRoom.state);
        syncRemoteParticipants(lkRoom);
        syncLocalPublishedTracks(lkRoom);
      } catch (err) {
        setLivekitConnectionState(ConnectionState.Disconnected);
        setLivekitConnectedRoomId(null);
        const message =
          err instanceof ApiClientError
            ? `Jeton LiveKit indisponible (${err.message}). Vérifiez les routes Meet FastAPI.`
            : err instanceof Error
              ? err.message
              : 'Impossible de connecter la salle au serveur LiveKit.';
        setLivekitError(message);
      } finally {
        setIsConnectingLivekit(false);
      }
    },
    [
      disconnectLiveKitRoom,
      infra.dualMode.livekitBlockingReasons,
      infra.dualMode.livekitReady,
      infra.signalingUrl,
      isPreviewMode,
      isSoloMode,
      session.member,
      session.organizationId,
      stopRawBrowserStreams,
      syncLocalPublishedTracks,
      syncRemoteParticipants,
    ]
  );

  const stopAllMedia = useCallback(() => {
    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      void lkRoom.localParticipant.setCameraEnabled(false);
      void lkRoom.localParticipant.setMicrophoneEnabled(false);
      void lkRoom.localParticipant.setScreenShareEnabled(false);
    }
    stopRawBrowserStreams();
    setMediaActive(false);
    setIsScreenSharing(false);
  }, [stopRawBrowserStreams]);

  useEffect(() => {
    return () => {
      stopRawBrowserStreams();
      const lkRoom = livekitRoomRef.current;
      if (lkRoom) {
        lkRoom.removeAllListeners();
        void lkRoom.disconnect();
        livekitRoomRef.current = null;
      }
    };
  }, [stopRawBrowserStreams]);

  const startLocalMedia = async () => {
    setMediaError(null);
    if (!infra.browserWebRtcSupported) {
      setMediaError(
        'Votre navigateur ou contexte HTTP ne prend pas en charge navigator.mediaDevices.getUserMedia (HTTPS requis en production).'
      );
      return;
    }

    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      try {
        await lkRoom.localParticipant.setCameraEnabled(true);
        await lkRoom.localParticipant.setMicrophoneEnabled(true);
        syncLocalPublishedTracks(lkRoom);
        const devices = await navigator.mediaDevices.enumerateDevices();
        setAvailableDevices(devices);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? `Publication LiveKit caméra/micro impossible (${err.message}).`
            : 'Impossible de publier caméra et microphone dans LiveKit.'
        );
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });
      mediaStreamRef.current = stream;
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
      setMediaActive(true);
      setMicEnabled(true);
      setCamEnabled(true);
      const devices = await navigator.mediaDevices.enumerateDevices();
      setAvailableDevices(devices);
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? `Accès caméra/micro refusé ou périphérique indisponible (${err.message}).`
          : 'Impossible d’accéder à la caméra ou au microphone.'
      );
    }
  };

  const toggleMic = async () => {
    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      const next = !micEnabled;
      try {
        await lkRoom.localParticipant.setMicrophoneEnabled(next);
        setMicEnabled(next);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? `Impossible de modifier le microphone LiveKit (${err.message}).`
            : 'Impossible de modifier le microphone.'
        );
      }
      return;
    }

    const stream = mediaStreamRef.current;
    if (!stream) return;
    const next = !micEnabled;
    for (const track of stream.getAudioTracks()) {
      track.enabled = next;
    }
    setMicEnabled(next);
  };

  const toggleCam = async () => {
    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      const next = !camEnabled;
      try {
        await lkRoom.localParticipant.setCameraEnabled(next);
        syncLocalPublishedTracks(lkRoom);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? `Impossible de modifier la caméra LiveKit (${err.message}).`
            : 'Impossible de modifier la caméra.'
        );
      }
      return;
    }

    const stream = mediaStreamRef.current;
    if (!stream) return;
    const next = !camEnabled;
    for (const track of stream.getVideoTracks()) {
      track.enabled = next;
    }
    setCamEnabled(next);
  };

  const stopScreenShare = useCallback(async () => {
    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      try {
        await lkRoom.localParticipant.setScreenShareEnabled(false);
        syncLocalPublishedTracks(lkRoom);
      } catch {
        // Ignorer si déjà arrêté
      }
    }

    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        track.stop();
      }
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    setIsScreenSharing(false);
  }, [syncLocalPublishedTracks]);

  const startScreenShare = async () => {
    setMediaError(null);
    if (!infra.browserDisplayMediaSupported) {
      setMediaError(
        'Le partage d’écran (getDisplayMedia) n’est pas disponible sur ce navigateur.'
      );
      return;
    }

    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      try {
        await lkRoom.localParticipant.setScreenShareEnabled(true, {
          audio: false,
        });
        syncLocalPublishedTracks(lkRoom);
      } catch (err) {
        setMediaError(
          err instanceof Error
            ? `Partage d’écran LiveKit annulé ou refusé (${err.message}).`
            : 'Impossible de partager l’écran dans LiveKit.'
        );
      }
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = stream;
      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
      }
      setIsScreenSharing(true);

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          void stopScreenShare();
        };
      }
    } catch (err) {
      setMediaError(
        err instanceof Error
          ? `Partage d’écran annulé ou refusé (${err.message}).`
          : 'Impossible de démarrer le partage d’écran.'
      );
    }
  };

  const toggleMemberInvite = (memberId: string) => {
    setSelectedMemberIds((prev) =>
      prev.includes(memberId)
        ? prev.filter((id) => id !== memberId)
        : [...prev, memberId]
    );
  };

  const handleGenerateGoogleMeetLink = async () => {
    setBackendNotice(null);
    if (isPreviewMode || !session.member) {
      setBackendNotice(
        'Connectez-vous à un compte SMARTOFFICE authentifié pour créer un lien Google Meet via OAuth 2.0.'
      );
      return;
    }
    if (!infra.dualMode.googleMeetOAuthReady) {
      setBackendNotice(
        `Création Google Meet impossible : ${infra.dualMode.googleMeetBlockingReasons.join(' ')}`
      );
      return;
    }
    setIsGeneratingMeetLink(true);
    try {
      const res = await meetService.createGoogleMeetExternalLink(
        isSoloMode ? 'personal_workspace' : 'organization_workspace',
        {
          title: title.trim() || 'Réunion SMARTOFFICE',
          scheduledFor: scheduledFor || undefined,
        },
        session.organizationId
      );
      if (res.meetUrl && meetService.isValidGoogleMeetUrl(res.meetUrl)) {
        setExternalMeetUrl(res.meetUrl);
        setBackendNotice('Lien Google Meet externe généré par le serveur.');
      }
    } catch (err) {
      setBackendNotice(
        err instanceof ApiClientError
          ? err.message
          : 'Route backend Google Meet / Calendar non encore active sur FastAPI.'
      );
    } finally {
      setIsGeneratingMeetLink(false);
    }
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setBackendNotice('Veuillez saisir un nom de réunion.');
      return;
    }

    const cleanExternalUrl = externalMeetUrl.trim();
    if (
      engineMode === 'google_meet' &&
      cleanExternalUrl &&
      !meetService.isValidGoogleMeetUrl(cleanExternalUrl)
    ) {
      setBackendNotice(
        'Le lien Google Meet externe doit être une URL valide de type https://meet.google.com/xxx-yyyy-zzz.'
      );
      return;
    }

    setBackendNotice(null);
    setIsCreating(true);

    const payload = {
      title: cleanTitle,
      type: roomType,
      scheduledFor: roomType === 'scheduled' ? scheduledFor || undefined : undefined,
      securityLevel,
      invitedMemberIds: selectedMemberIds,
      engineMode,
      externalMeetUrl:
        engineMode === 'google_meet' && cleanExternalUrl
          ? cleanExternalUrl
          : undefined,
    };

    if (!isPreviewMode && session.member) {
      try {
        const created = await meetService.createRoom(
          isSoloMode ? 'personal_workspace' : 'organization_workspace',
          payload,
          session.organizationId
        );
        setRooms((prev) => [created, ...prev]);
        setActiveRoom(created);
        setTitle('');
        setExternalMeetUrl('');
        setIsCreating(false);
        return;
      } catch (err) {
        const msg =
          err instanceof ApiClientError
            ? err.message
            : 'Endpoint /meet/rooms non encore actif côté backend.';
        setBackendNotice(
          engineMode === 'google_meet'
            ? `Réunion Google Meet préparée localement (${msg})`
            : `Salon préparé localement pour tests WebRTC (serveur distant non connecté : ${msg})`
        );
      }
    } else {
      setBackendNotice(
        'En mode prévisualisation, la salle est ouverte uniquement en test local sans persistance serveur.'
      );
    }

    const localPreviewRoom: SmartMeetRoom = {
      id: `local_room_${Date.now()}`,
      workspaceKey: isSoloMode
        ? `personal:${session.member?.id ?? 'solo'}`
        : `org:${session.organizationId ?? 'preview'}`,
      title: cleanTitle,
      type: roomType,
      scheduledFor: roomType === 'scheduled' ? scheduledFor || undefined : undefined,
      securityLevel,
      hostId: session.member?.id ?? 'local_host',
      hostName: session.member
        ? `${session.member.firstName} ${session.member.lastName}`
        : 'Organisateur local',
      invitedMemberIds: selectedMemberIds,
      status: roomType === 'scheduled' ? 'scheduled' : 'ready',
      createdAt: new Date().toISOString(),
      engineMode,
      externalMeetUrl:
        engineMode === 'google_meet' && cleanExternalUrl
          ? cleanExternalUrl
          : undefined,
      sfuProvider: infra.provider,
    };
    setRooms((prev) => [localPreviewRoom, ...prev]);
    setActiveRoom(localPreviewRoom);
    setTitle('');
    setExternalMeetUrl('');
    setIsCreating(false);
  };

  const handleDecision = async (
    requestId: string,
    decision: 'approved' | 'rejected'
  ) => {
    if (!activeRoom || !session.organizationId) return;
    try {
      const updated = await meetService.decideAccessRequest(
        session.organizationId,
        activeRoom.id,
        requestId,
        decision
      );
      setAccessRequests((prev) =>
        prev.map((r) => (r.id === requestId ? updated : r))
      );
    } catch {
      setBackendNotice(
        'La validation distante des demandes d’accès requiert les endpoints Meet FastAPI.'
      );
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = chatInput.trim();
    if (!clean) return;
    const senderName = session.member
      ? `${session.member.firstName} ${session.member.lastName}`
      : 'Moi';
    const sentAt = new Date().toLocaleTimeString();
    const msgId = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const lkRoom = livekitRoomRef.current;
    if (lkRoom && lkRoom.state === ConnectionState.Connected) {
      const packet: LiveKitChatPacket = {
        type: 'smartmeet_chat',
        id: msgId,
        senderName,
        text: clean,
        sentAt,
      };
      try {
        const bytes = new TextEncoder().encode(JSON.stringify(packet));
        await lkRoom.localParticipant.publishData(bytes, {
          reliable: true,
          topic: LIVEKIT_CHAT_TOPIC,
        });
      } catch (err) {
        setLivekitError(
          err instanceof Error
            ? `Échec d’envoi sur le DataChannel LiveKit (${err.message}).`
            : 'Échec d’envoi du message LiveKit.'
        );
        return;
      }
    }

    const msg: SmartMeetChatMessage = {
      id: msgId,
      senderName,
      text: clean,
      sentAt,
    };
    setChatMessages((prev) => [...prev, msg]);
    setChatInput('');
  };

  const securityLabel = (level: SmartMeetSecurityLevel) => {
    switch (level) {
      case 'private_invite':
        return t('meet.securityPrivate');
      case 'host_approval':
        return t('meet.securityApproval');
      case 'department_only':
        return t('meet.securityDepartment');
      case 'directors_only':
        return t('meet.securityDirectors');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('meet.title')}
        subtitle={t('meet.subtitle')}
        actions={
          <Link to="/tools">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />}
            >
              SMART TOOLS
            </Button>
          </Link>
        }
      />

      {/* Synthèse honnête SMART MEET Dual */}
      {!infra.dualMode.livekitReady && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <AlertTriangle
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              SMART MEET Dual : LiveKit intégré &amp; Google Meet externe en attente de configuration complète
            </p>
            <p className="mt-1">{t('meet.serverNotConfiguredBanner')}</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Colonne gauche : Création de réunion + invitations par rôle */}
        <div className="space-y-6 lg:col-span-5">
          <Card padding="md">
            <CardHeader
              title={t('meet.createRoom')}
              subtitle="Mode Dual : LiveKit intégré (SFU) ou Google Meet externe"
            />
            <form
              onSubmit={(e) => void handleCreateRoom(e)}
              className="mt-4 space-y-4"
            >
              <div>
                <p className="mb-1.5 text-xs font-medium text-slate-600 dark:text-slate-400">
                  Moteur de visioconférence (SMART MEET Dual)
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setEngineMode('livekit')}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                      engineMode === 'livekit'
                        ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                    )}
                  >
                    <Video className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>LiveKit intégré</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEngineMode('google_meet')}
                    className={cn(
                      'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                      engineMode === 'google_meet'
                        ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                        : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                    )}
                  >
                    <Globe className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Google Meet externe</span>
                  </button>
                </div>
              </div>

              {engineMode === 'livekit' ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      État LiveKit SFU
                    </span>
                    <StatusIndicator
                      tone={
                        infra.dualMode.livekitReady && infra.livekitSdkInstalled
                          ? 'success'
                          : 'warning'
                      }
                      label={
                        infra.dualMode.livekitReady && infra.livekitSdkInstalled
                          ? 'Connecté'
                          : 'Studio local uniquement'
                      }
                    />
                  </div>
                  <p className="mt-1 font-mono">
                    WS : {infra.signalingUrl || '(VITE_MEET_WS_URL vide)'}
                  </p>
                  {infra.dualMode.livekitBlockingReasons.length > 0 && (
                    <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                      {infra.dualMode.livekitBlockingReasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  )}
                </div>
              ) : (
                <div className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-[11px] leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      Google Meet externe (OAuth 2.0)
                    </span>
                    <StatusIndicator
                      tone={
                        infra.dualMode.googleMeetOAuthReady
                          ? 'warning'
                          : 'neutral'
                      }
                      label={
                        infra.dualMode.googleMeetOAuthReady
                          ? 'OAuth prêt'
                          : 'OAuth requis'
                      }
                    />
                  </div>
                  {infra.dualMode.googleMeetBlockingReasons.length > 0 && (
                    <ul className="list-disc space-y-0.5 pl-4">
                      {infra.dualMode.googleMeetBlockingReasons.map((r) => (
                        <li key={r}>{r}</li>
                      ))}
                    </ul>
                  )}
                  <Input
                    label="Lien Google Meet existant (optionnel)"
                    placeholder="https://meet.google.com/abc-defg-hij"
                    value={externalMeetUrl}
                    onChange={(e) => setExternalMeetUrl(e.target.value)}
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    isLoading={isGeneratingMeetLink}
                    onClick={() => void handleGenerateGoogleMeetLink()}
                    leftIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
                  >
                    Générer via Google Calendar / Meet API
                  </Button>
                </div>
              )}

              <Input
                label={t('meet.roomTitleLabel')}
                placeholder="Ex. Comité hebdomadaire / Point projet"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setRoomType('instant')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                    roomType === 'instant'
                      ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                  )}
                >
                  <Video className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('meet.roomTypeInstant')}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setRoomType('scheduled')}
                  className={cn(
                    'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors',
                    roomType === 'scheduled'
                      ? 'border-blue-700 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-200'
                      : 'border-slate-200 text-slate-600 dark:border-slate-800 dark:text-slate-300'
                  )}
                >
                  <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t('meet.roomTypeScheduled')}</span>
                </button>
              </div>

              {roomType === 'scheduled' && (
                <Input
                  label="Date et heure prévues"
                  type="datetime-local"
                  value={scheduledFor}
                  onChange={(e) => setScheduledFor(e.target.value)}
                />
              )}

              <div>
                <label
                  htmlFor="meet-security"
                  className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  {t('meet.securityLabel')}
                </label>
                <select
                  id="meet-security"
                  value={securityLevel}
                  onChange={(e) =>
                    setSecurityLevel(e.target.value as SmartMeetSecurityLevel)
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                >
                  <option value="private_invite">{t('meet.securityPrivate')}</option>
                  <option value="host_approval">{t('meet.securityApproval')}</option>
                  <option value="department_only">{t('meet.securityDepartment')}</option>
                  <option value="directors_only">{t('meet.securityDirectors')}</option>
                </select>
              </div>

              {/* Sélection des membres par rôle */}
              <div>
                <p className="mb-2 text-xs font-medium text-slate-600 dark:text-slate-400">
                  {t('meet.inviteMembers')} ({selectedMemberIds.length})
                </p>

                {isSoloMode || scopedData.members.length <= 1 ? (
                  <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
                    {isSoloMode
                      ? 'En Mode Solo, vous créez des salons personnels. L’annuaire d’invitation multi-rôles s’active dès qu’une organisation est connectée.'
                      : 'Aucun autre membre d’organisation chargé depuis le serveur pour le moment.'}
                  </p>
                ) : (
                  <div className="max-h-52 space-y-3 overflow-y-auto rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                    {ROLE_ORDER.map((role) => {
                      const list = membersByRole[role];
                      if (!list || list.length === 0) return null;
                      return (
                        <div key={role}>
                          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                            {ROLE_PERMISSIONS_MAP[role].label}
                          </p>
                          <div className="space-y-1">
                            {list.map((m) => (
                              <label
                                key={m.id}
                                className="flex items-center justify-between rounded px-2 py-1 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/60 cursor-pointer"
                              >
                                <span className="text-slate-700 dark:text-slate-200">
                                  {m.firstName} {m.lastName}
                                </span>
                                <input
                                  type="checkbox"
                                  checked={selectedMemberIds.includes(m.id)}
                                  onChange={() => toggleMemberInvite(m.id)}
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700"
                                />
                              </label>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {backendNotice && (
                <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-300">
                  {backendNotice}
                </p>
              )}

              <Button
                type="submit"
                className="w-full"
                isLoading={isCreating}
                leftIcon={<Plus className="h-4 w-4" aria-hidden="true" />}
              >
                {t('meet.createRoom')}
              </Button>
            </form>
          </Card>

          {/* Salons créés + Demandes d'accès */}
          <Card padding="md">
            <CardHeader
              title="Salons préparés & demandes d’accès"
              subtitle="Contrôle de sécurité en temps réel"
            />
            <div className="mt-4 space-y-4">
              {rooms.length === 0 ? (
                <EmptyState
                  icon={<Lock className="h-5 w-5" />}
                  title="Aucune réunion enregistrée"
                  description="Créez une réunion ci-dessus pour ouvrir le studio de test WebRTC et gérer les accès."
                />
              ) : (
                <ul className="space-y-2">
                  {rooms.map((r) => (
                    <li
                      key={r.id}
                      onClick={() => setActiveRoom(r)}
                      className={cn(
                        'flex items-center justify-between rounded-lg border p-3 text-xs cursor-pointer transition-colors',
                        activeRoom?.id === r.id
                          ? 'border-blue-700 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/30'
                          : 'border-slate-200 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/40'
                      )}
                    >
                      <div>
                        <p className="font-semibold text-slate-900 dark:text-white">
                          {r.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {r.engineMode === 'google_meet'
                            ? 'Google Meet externe'
                            : 'LiveKit intégré'}{' '}
                          · {securityLabel(r.securityLevel)} ·{' '}
                          {r.invitedMemberIds.length} invité(s)
                        </p>
                      </div>
                      <StatusIndicator
                        tone={
                          r.engineMode === 'google_meet'
                            ? r.externalMeetUrl
                              ? 'success'
                              : 'warning'
                            : livekitConnectedRoomId === r.id && isLivekitConnected
                              ? 'success'
                              : infra.dualMode.livekitReady
                                ? 'info'
                                : 'warning'
                        }
                        label={
                          r.engineMode === 'google_meet'
                            ? r.externalMeetUrl
                              ? 'Lien Meet prêt'
                              : 'Lien en attente'
                            : livekitConnectedRoomId === r.id && isLivekitConnected
                              ? 'LiveKit connecté'
                              : infra.dualMode.livekitReady
                                ? 'Prêt SFU'
                                : 'Studio local'
                        }
                      />
                    </li>
                  ))}
                </ul>
              )}

              {activeRoom && (
                <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                  <p className="text-xs font-semibold text-slate-900 dark:text-white">
                    {t('meet.accessRequestsTitle')}
                  </p>
                  {accessRequests.length === 0 ? (
                    <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                      Aucune demande d’accès en attente pour « {activeRoom.title} ».
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-2">
                      {accessRequests.map((req) => (
                        <li
                          key={req.id}
                          className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5 text-xs dark:border-slate-800"
                        >
                          <span>{req.requesterName}</span>
                          {req.status === 'pending' ? (
                            <div className="flex gap-1.5">
                              <Button
                                size="sm"
                                onClick={() => void handleDecision(req.id, 'approved')}
                                leftIcon={<Check className="h-3 w-3" />}
                              >
                                Accepter
                              </Button>
                              <Button
                                size="sm"
                                variant="danger"
                                onClick={() => void handleDecision(req.id, 'rejected')}
                                leftIcon={<X className="h-3 w-3" />}
                              >
                                Refuser
                              </Button>
                            </div>
                          ) : (
                            <span className="font-medium text-slate-500">
                              {req.status}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </Card>
        </div>

        {/* Colonne droite : Google Meet externe (si Dual Google Meet) + Studio WebRTC local + Partage d'écran + Chat */}
        <div className="space-y-6 lg:col-span-7">
          {activeRoom?.engineMode === 'google_meet' && (
            <Card padding="md">
              <CardHeader
                title={`${activeRoom.title} — Session Google Meet externe`}
                subtitle="Ouverture sécurisée vers https://meet.google.com uniquement après validation"
                action={
                  <StatusIndicator
                    tone={
                      activeRoom.externalMeetUrl &&
                      meetService.isValidGoogleMeetUrl(activeRoom.externalMeetUrl)
                        ? 'success'
                        : 'warning'
                    }
                    label={
                      activeRoom.externalMeetUrl &&
                      meetService.isValidGoogleMeetUrl(activeRoom.externalMeetUrl)
                        ? 'Lien validé'
                        : 'Lien non généré'
                    }
                  />
                }
              />
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600 dark:text-slate-300">
                {activeRoom.externalMeetUrl &&
                meetService.isValidGoogleMeetUrl(activeRoom.externalMeetUrl) ? (
                  <>
                    <span className="break-all font-mono text-slate-800 dark:text-slate-200">
                      {activeRoom.externalMeetUrl}
                    </span>
                    <a
                      href={activeRoom.externalMeetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <Button
                        size="sm"
                        leftIcon={<ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Ouvrir Google Meet
                      </Button>
                    </a>
                  </>
                ) : (
                  <p>
                    Aucun lien Google Meet valide n’a encore été généré par le
                    backend ou saisi manuellement. Aucun lien factice n’est créé.
                  </p>
                )}
              </div>
            </Card>
          )}

          <Card padding="md">
            <CardHeader
              title={
                activeRoom
                  ? `${activeRoom.title} — Studio média`
                  : t('meet.localStudioTitle')
              }
              subtitle={
                isLivekitConnected
                  ? 'Session WebRTC LiveKit active (publication SFU + flux distants)'
                  : 'Test réel des flux caméra, microphone et partage d’écran du navigateur'
              }
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <StatusIndicator
                    tone={
                      isLivekitConnected
                        ? 'success'
                        : mediaActive || isScreenSharing
                          ? 'info'
                          : 'neutral'
                    }
                    label={
                      livekitConnectionState === ConnectionState.Connected
                        ? 'LiveKit connecté'
                        : livekitConnectionState === ConnectionState.Reconnecting
                          ? 'Reconnexion LiveKit...'
                          : livekitConnectionState === ConnectionState.Connecting
                            ? 'Connexion...'
                            : mediaActive || isScreenSharing
                              ? 'Flux local actif'
                              : 'Caméra / micro en veille'
                    }
                  />
                  {activeRoom && activeRoom.engineMode !== 'google_meet' && (
                    isLivekitConnected &&
                    livekitConnectedRoomId === activeRoom.id ? (
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => void disconnectLiveKitRoom()}
                        leftIcon={<LogOut className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Quitter LiveKit
                      </Button>
                    ) : (
                      <Button
                        size="sm"
                        isLoading={isConnectingLivekit}
                        onClick={() => void connectToLiveKitRoom(activeRoom)}
                        leftIcon={<Radio className="h-3.5 w-3.5" aria-hidden="true" />}
                      >
                        Rejoindre via LiveKit
                      </Button>
                    )
                  )}
                </div>
              }
            />

            {livekitError && (
              <div
                role="alert"
                className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200"
              >
                {livekitError}
              </div>
            )}

            {isScreenSharing && (
              <div className="mt-4 flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
                <div className="flex items-center gap-2">
                  <MonitorUp className="h-4 w-4" aria-hidden="true" />
                  <span className="font-medium">{t('meet.screenSharingBanner')}</span>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => void stopScreenShare()}
                >
                  {t('meet.stopScreenShare')}
                </Button>
              </div>
            )}

            {mediaError && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                {mediaError}
              </div>
            )}

            {/* Zones vidéo caméra & partage d'écran */}
            <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={cn(
                    'h-full w-full object-cover',
                    (!mediaActive || !camEnabled) && 'hidden'
                  )}
                />
                {(!mediaActive || !camEnabled) && (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                    <VideoOff className="h-7 w-7" aria-hidden="true" />
                    <span className="text-xs">
                      {mediaActive ? 'Caméra désactivée' : 'Aperçu caméra local'}
                    </span>
                  </div>
                )}
                <div className="absolute bottom-2 left-2 rounded bg-slate-900/80 px-2 py-0.5 text-[11px] text-white">
                  {session.member
                    ? `${session.member.firstName} ${session.member.lastName}`
                    : 'Organisateur'}{' '}
                  {mediaActive && !micEnabled ? '· Micro coupé' : ''}
                </div>
              </div>

              <div className="relative aspect-video overflow-hidden rounded-lg border border-slate-200 bg-slate-950 dark:border-slate-800">
                <video
                  ref={screenVideoRef}
                  autoPlay
                  muted
                  playsInline
                  className={cn(
                    'h-full w-full object-contain',
                    !isScreenSharing && 'hidden'
                  )}
                />
                {!isScreenSharing && (
                  <div className="flex h-full flex-col items-center justify-center gap-2 text-slate-400">
                    <MonitorUp className="h-7 w-7" aria-hidden="true" />
                    <span className="text-xs">Zone de partage d’écran</span>
                  </div>
                )}
              </div>
            </div>

            {/* Flux distants LiveKit */}
            {remoteParticipants.length > 0 && (
              <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                <p className="mb-3 text-xs font-semibold text-slate-900 dark:text-white">
                  Participants distants connectés ({remoteParticipants.length})
                </p>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {remoteParticipants.map((participant) => (
                    <RemoteParticipantTile
                      key={participant.sid}
                      participant={participant}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Contrôles média */}
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              {!mediaActive ? (
                <Button
                  size="sm"
                  onClick={() => void startLocalMedia()}
                  leftIcon={<Video className="h-4 w-4" aria-hidden="true" />}
                >
                  {t('meet.startMedia')}
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    variant={micEnabled ? 'secondary' : 'danger'}
                    onClick={() => void toggleMic()}
                    leftIcon={
                      micEnabled ? (
                        <Mic className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <MicOff className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                  >
                    {micEnabled ? t('meet.muteMic') : t('meet.unmuteMic')}
                  </Button>
                  <Button
                    size="sm"
                    variant={camEnabled ? 'secondary' : 'danger'}
                    onClick={() => void toggleCam()}
                    leftIcon={
                      camEnabled ? (
                        <Video className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <VideoOff className="h-4 w-4" aria-hidden="true" />
                      )
                    }
                  >
                    {camEnabled ? t('meet.disableCam') : t('meet.enableCam')}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={stopAllMedia}>
                    {t('meet.stopMedia')}
                  </Button>
                </>
              )}

              <Button
                size="sm"
                variant={isScreenSharing ? 'danger' : 'secondary'}
                onClick={() => {
                  if (isScreenSharing) {
                    void stopScreenShare();
                  } else {
                    void startScreenShare();
                  }
                }}
                leftIcon={<MonitorUp className="h-4 w-4" aria-hidden="true" />}
              >
                {isScreenSharing ? t('meet.stopScreenShare') : t('meet.shareScreen')}
              </Button>

              {availableDevices.length > 0 && (
                <span className="ml-auto text-[11px] text-slate-500 dark:text-slate-400">
                  {availableDevices.filter((d) => d.kind === 'videoinput').length} caméra(s) ·{' '}
                  {availableDevices.filter((d) => d.kind === 'audioinput').length} micro(s) détecté(s)
                </span>
              )}
            </div>
          </Card>

          {/* Participants & Discussion de session */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Card padding="md">
              <CardHeader
                title="Participants de la session"
                subtitle={
                  isLivekitConnected
                    ? `${remoteParticipants.length + 1} participant(s) dans LiveKit`
                    : 'Présence locale vérifiée'
                }
              />
              <ul className="mt-3 space-y-2 text-xs">
                <li className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Users className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                    <span className="font-medium text-slate-900 dark:text-white">
                      {session.member
                        ? `${session.member.firstName} ${session.member.lastName}`
                        : 'Session locale'}
                    </span>
                  </div>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-400">
                    Organisateur
                  </span>
                </li>
                {remoteParticipants.map((p) => (
                  <li
                    key={p.sid}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2 dark:border-slate-800"
                  >
                    <div className="flex items-center gap-2">
                      <Users className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                      <span className="font-medium text-slate-900 dark:text-white">
                        {p.name}
                      </span>
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.isMicEnabled ? 'Micro actif' : 'Micro coupé'} ·{' '}
                      {p.isCameraEnabled ? 'Caméra active' : 'Caméra coupée'}
                    </span>
                  </li>
                ))}
              </ul>
              {!isLivekitConnected && (
                <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
                  Les participants distants apparaissent lorsque la salle est
                  connectée via un jeton FastAPI et le serveur LiveKit SFU.
                </p>
              )}
            </Card>

            <Card padding="md" className="flex flex-col justify-between">
              <div>
                <CardHeader
                  title={t('meet.chatTitle')}
                  subtitle={
                    isLivekitConnected
                      ? 'Canal de données LiveKit actif (temps réel)'
                      : 'Messages de session locale (hors SFU)'
                  }
                />
                <div className="mt-3 max-h-36 space-y-2 overflow-y-auto text-xs">
                  {chatMessages.length === 0 ? (
                    <p className="text-slate-400">
                      Aucun message dans cette session.
                    </p>
                  ) : (
                    chatMessages.map((msg) => (
                      <div
                        key={msg.id}
                        className="rounded-lg bg-slate-50 p-2 dark:bg-slate-950"
                      >
                        <div className="flex items-center justify-between text-[11px] text-slate-400">
                          <span className="font-semibold text-slate-700 dark:text-slate-200">
                            {msg.senderName}
                          </span>
                          <span>{msg.sentAt}</span>
                        </div>
                        <p className="mt-0.5 text-slate-700 dark:text-slate-300">
                          {msg.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <form
                onSubmit={(e) => void handleSendChat(e)}
                className="mt-3 flex gap-2"
              >
                <Input
                  placeholder={t('meet.chatPlaceholder')}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  leftIcon={<MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />}
                />
                <Button type="submit" size="sm" aria-label="Envoyer">
                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </form>
            </Card>
          </div>

          {/* Architecture SFU recommandée */}
          <Card padding="md">
            <CardHeader
              title="Architecture serveur média SFU recommandée"
              subtitle="Comparatif technique pour le déploiement multi-utilisateurs"
              action={<ShieldCheck className="h-4 w-4 text-blue-700 dark:text-blue-400" />}
            />
            <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
              <div className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 dark:border-blue-900/60 dark:bg-blue-950/20">
                <p className="font-semibold text-slate-900 dark:text-white">
                  1. LiveKit (Recommandé)
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-300">
                  SFU WebRTC open-source moderne, SDK TypeScript propre, gestion native
                  des tokens JWT générés par FastAPI, enregistrement et screen share HD.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white">
                  2. mediasoup
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-400">
                  Contrôle bas niveau très performant en C++/Node.js pour architectures
                  sur mesure nécessitant une signalisation personnalisée.
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 p-3 dark:border-slate-800">
                <p className="font-semibold text-slate-900 dark:text-white">
                  3. Jitsi Meet auto-hébergé
                </p>
                <p className="mt-1 text-slate-600 dark:text-slate-400">
                  Solution clé en main embarquable via JWT / IFrame, déploiement Docker
                  rapide pour besoins standards.
                </p>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
