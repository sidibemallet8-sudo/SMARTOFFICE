import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  createNotificationWebSocket,
  getNotificationConnectorStatus,
  notificationService,
  type NotificationConnectorStatus,
  type NotificationWsState,
} from '../services/api/notificationService';
import { getStoredAccessToken } from '../services/api/tokenStorage';
import type { WorkspaceNotification } from '../types/workspace';
import { useAuth } from './AuthContext';

interface NotificationContextValue {
  notifications: WorkspaceNotification[];
  unreadCount: number;
  connectorStatus: NotificationConnectorStatus;
  wsState: NotificationWsState;
  markAsRead: (id: string) => void;
  markAllAsRead: () => void;
}

const NotificationContext = createContext<NotificationContextValue | undefined>(
  undefined
);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { scopedData, session, isPreviewMode, isSoloMode } = useAuth();
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>(
    scopedData.notifications
  );
  const connectorStatus = useMemo(() => getNotificationConnectorStatus(), []);
  const [wsState, setWsState] = useState<NotificationWsState>(() =>
    connectorStatus.wsConfigured ? 'disconnected' : 'unconfigured'
  );

  useEffect(() => {
    setNotifications(scopedData.notifications);
  }, [scopedData.notifications]);

  useEffect(() => {
    if (!connectorStatus.wsConfigured) {
      setWsState('unconfigured');
      return;
    }
    if (isPreviewMode || isSoloMode || !session.organizationId || !session.member) {
      setWsState('disconnected');
      return;
    }

    const token = getStoredAccessToken();
    if (!token) {
      setWsState('disconnected');
      return;
    }

    setWsState('connecting');
    const ws = createNotificationWebSocket(token, {
      onOpen: () => setWsState('connected'),
      onNotification: (incoming) => {
        setNotifications((prev) => {
          if (prev.some((item) => item.id === incoming.id)) return prev;
          return [incoming, ...prev];
        });
      },
      onError: () => setWsState('error'),
      onClose: () => setWsState('disconnected'),
    });

    if (!ws) {
      setWsState('unconfigured');
      return;
    }

    return () => {
      ws.close();
    };
  }, [
    connectorStatus.wsConfigured,
    isPreviewMode,
    isSoloMode,
    session.member,
    session.organizationId,
  ]);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications]
  );

  const markAsRead = useCallback(
    (id: string) => {
      setNotifications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, read: true } : item))
      );
      if (
        !isPreviewMode &&
        !isSoloMode &&
        session.organizationId &&
        connectorStatus.apiConfigured
      ) {
        void notificationService
          .markAsRead(session.organizationId, id)
          .catch(() => {
            // Route notifications FastAPI non encore active
          });
      }
    },
    [
      connectorStatus.apiConfigured,
      isPreviewMode,
      isSoloMode,
      session.organizationId,
    ]
  );

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((item) => ({ ...item, read: true })));
    if (
      !isPreviewMode &&
      !isSoloMode &&
      session.organizationId &&
      connectorStatus.apiConfigured
    ) {
      void notificationService
        .markAllAsRead(session.organizationId)
        .catch(() => {
          // Route notifications FastAPI non encore active
        });
    }
  }, [
    connectorStatus.apiConfigured,
    isPreviewMode,
    isSoloMode,
    session.organizationId,
  ]);

  const value = useMemo(
    () => ({
      notifications,
      unreadCount,
      connectorStatus,
      wsState,
      markAsRead,
      markAllAsRead,
    }),
    [
      notifications,
      unreadCount,
      connectorStatus,
      wsState,
      markAsRead,
      markAllAsRead,
    ]
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error(
      'useNotifications doit être utilisé à l’intérieur de NotificationProvider.'
    );
  }
  return ctx;
}
