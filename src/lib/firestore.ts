
import {
  addDoc,
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  doc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';

import { db } from './firebase';

// --------------------------------------------------
// COLLECTIONS
// --------------------------------------------------

export const COLLECTIONS = {
  notifications: 'notifications',
  activityLogs: 'activity_logs',
  systemLogs: 'system_logs',
} as const;

// --------------------------------------------------
// TYPES
// --------------------------------------------------

export type NotificationType =
  | 'info'
  | 'success'
  | 'warning'
  | 'error'
  | 'task'
  | 'document'
  | 'system';

export interface NotificationRecord {
  id: string;
  recipientUid: string;
  workspaceId: string;
  title: string;
  message: string;
  type: NotificationType;
  read: boolean;
  createdAt: unknown;
  readAt?: unknown;
  actionUrl?: string;
}

export interface ActivityRecord {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId?: string;
  description: string;
  metadata?: Record<string, unknown>;
  createdAt: unknown;
}

export interface SystemLogRecord {
  id: string;
  workspaceId?: string;
  level: 'info' | 'warning' | 'error';
  source: string;
  message: string;
  userUid?: string;
  metadata?: Record<string, unknown>;
  createdAt: unknown;
}

// --------------------------------------------------
// NOTIFICATIONS
// --------------------------------------------------

export async function createNotification(
  notification: Omit<
    NotificationRecord,
    'id' | 'createdAt' | 'read' | 'readAt'
  >
) {
  return addDoc(collection(db, COLLECTIONS.notifications), {
    ...notification,
    read: false,
    createdAt: serverTimestamp(),
  });
}

export function listenToNotifications(
  workspaceId: string,
  recipientUid: string,
  callback: (records: NotificationRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.notifications),
    where('workspaceId', '==', workspaceId),
    where('recipientUid', '==', recipientUid),
    orderBy('createdAt', 'desc'),
    limit(30)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      callback(
        snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as NotificationRecord[]
      );
    },
    onError
  );
}

export async function markNotificationAsRead(
  notificationId: string
) {
  return updateDoc(
    doc(db, COLLECTIONS.notifications, notificationId),
    {
      read: true,
      readAt: serverTimestamp(),
    }
  );
}

// --------------------------------------------------
// ACTIVITY LOGS
// --------------------------------------------------

export async function createActivityLog(
  activity: Omit<ActivityRecord, 'id' | 'createdAt'>
) {
  return addDoc(collection(db, COLLECTIONS.activityLogs), {
    ...activity,
    createdAt: serverTimestamp(),
  });
}

export function listenToActivityLogs(
  workspaceId: string,
  callback: (records: ActivityRecord[]) => void,
  onError?: (error: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, COLLECTIONS.activityLogs),
    where('workspaceId', '==', workspaceId),
    orderBy('createdAt', 'desc'),
    limit(20)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      callback(
        snapshot.docs.map((item) => ({
          id: item.id,
          ...item.data(),
        })) as ActivityRecord[]
      );
    },
    onError
  );
}

// --------------------------------------------------
// SYSTEM LOGS
// --------------------------------------------------

export async function createSystemLog(
  log: Omit<SystemLogRecord, 'id' | 'createdAt'>
) {
  return addDoc(collection(db, COLLECTIONS.systemLogs), {
    ...log,
    createdAt: serverTimestamp(),
  });
}
