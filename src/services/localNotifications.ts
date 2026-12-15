import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import { format12h, getDayBlocks } from '../data/timetable';
import type {
  ChallengeItem,
  ClassReminderSettings,
  ReminderItem,
  RepeatRule,
  TodoItem,
} from '../types';
import { isChallengeNotificationEnabled } from '../utils/challengeStreaks';
import {
  dispatchPushNotification,
  getNotificationStatus,
  requestNotificationAccess,
  type NotificationSupportStatus,
} from '../utils/notifications';

const ANDROID_CHANNEL_ID = 'myday-reminders';
const ACTION_TYPE_ID = 'MYDAY_REMINDER_ACTIONS';

export interface ScheduledAlertItem {
  notificationId: number;
  source: 'reminder' | 'todo' | 'class' | 'challenge';
  sourceId: string;
  title: string;
  body: string;
  fireAt: string;
  repeatRule: RepeatRule;
  fired: boolean;
}

export interface NotificationActionCallback {
  onAction: (
    action: 'snooze' | 'done',
    source: 'reminder' | 'todo' | 'class' | 'challenge',
    sourceId: string
  ) => void;
}

const activeWebTimers = new Map<number, number>();
let nativeInitialized = false;

export function isNativeMobilePlatform(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

export function stableNotificationId(key: string): number {
  let hash = 5381;
  for (let i = 0; i < key.length; i++) {
    hash = ((hash << 5) + hash + key.charCodeAt(i)) | 0;
  }
  return (Math.abs(hash) % 2147483000) + 100;
}

export async function checkLocalNotificationPermission(): Promise<NotificationSupportStatus> {
  if (isNativeMobilePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') return 'granted';
      if (perm.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return getNotificationStatus();
}

export async function requestLocalNotificationPermission(): Promise<NotificationSupportStatus> {
  if (isNativeMobilePlatform()) {
    try {
      const perm = await LocalNotifications.requestPermissions();
      if (perm.display === 'granted') return 'granted';
      if (perm.display === 'denied') return 'denied';
      return 'default';
    } catch {
      return 'unsupported';
    }
  }
  return requestNotificationAccess();
}

export async function initLocalNotificationEngine(
  callbacks: NotificationActionCallback
): Promise<() => void> {
  const cleanups: Array<() => void> = [];

  if (isNativeMobilePlatform() && !nativeInitialized) {
    nativeInitialized = true;
    try {
      if (Capacitor.getPlatform() === 'android') {
        await LocalNotifications.createChannel({
          id: ANDROID_CHANNEL_ID,
          name: 'Reminders & Challenges',
          description: 'Scheduled task reminders, challenge alerts, follow-ups, and classes',
          importance: 5,
          visibility: 1,
          vibration: true,
          lights: true,
        });
      }

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: ACTION_TYPE_ID,
            actions: [
              { id: 'snooze', title: 'Postpone 5m' },
              { id: 'done', title: 'Mark Done', destructive: false },
            ],
          },
        ],
      });

      const handle = await LocalNotifications.addListener(
        'localNotificationActionPerformed',
        (event) => {
          const extra = (event.notification.extra || {}) as {
            source?: 'reminder' | 'todo' | 'class' | 'challenge';
            sourceId?: string;
          };
          if (
            (event.actionId === 'snooze' || event.actionId === 'done') &&
            extra.source &&
            extra.sourceId
          ) {
            callbacks.onAction(event.actionId, extra.source, extra.sourceId);
          }
        }
      );
      cleanups.push(() => {
        void handle.remove();
      });
    } catch {
      // Fallback gracefully
    }
  }

  return () => {
    for (const fn of cleanups) fn();
    for (const timer of activeWebTimers.values()) {
      window.clearTimeout(timer);
    }
    activeWebTimers.clear();
  };
}

function getLocalDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function getChallengeDueTimeForDate(
  challenge: ChallengeItem,
  now: Date
): number | null {
  const todayKey = getLocalDateKey(now);
  if (challenge.completedDates.includes(todayKey)) return null;
  if (!isChallengeNotificationEnabled(challenge)) return null;

  if (challenge.postponedUntil) {
    const pMs = new Date(challenge.postponedUntil).getTime();
    if (!Number.isNaN(pMs)) {
      const pKey = getLocalDateKey(new Date(pMs));
      if (pKey === todayKey) return pMs;
    }
  }

  if (!challenge.reminderTime) return null;
  const [hh, mm] = challenge.reminderTime.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mm, 0, 0).getTime();
}

export function buildUpcomingAlertSchedule(
  todos: TodoItem[],
  reminders: ReminderItem[],
  challenges: ChallengeItem[],
  classSettings: ClassReminderSettings,
  now: Date = new Date()
): ScheduledAlertItem[] {
  const nowMs = now.getTime();
  const alerts: ScheduledAlertItem[] = [];
  const MAX_FOLLOWUPS = 6;

  // 1. Standalone reminders (+ follow-ups)
  for (const rem of reminders) {
    if (rem.completed) continue;
    const dueMs = new Date(rem.scheduledAt).getTime();
    if (Number.isNaN(dueMs)) continue;

    const notifiedMs = rem.notifiedAt ? new Date(rem.notifiedAt).getTime() : 0;
    const initialAlreadyFired = notifiedMs >= dueMs;

    if (!initialAlreadyFired && dueMs > nowMs - 60_000) {
      alerts.push({
        notificationId: stableNotificationId(`reminder:${rem.id}:0`),
        source: 'reminder',
        sourceId: rem.id,
        title: rem.title,
        body:
          rem.notes ||
          `Scheduled for ${new Date(rem.scheduledAt).toLocaleTimeString([], {
            hour: 'numeric',
            minute: '2-digit',
          })}`,
        fireAt: rem.scheduledAt,
        repeatRule: rem.repeat,
        fired: false,
      });
    }

    if (rem.nagIntervalMinutes && rem.nagIntervalMinutes > 0) {
      const intervalMs = rem.nagIntervalMinutes * 60_000;
      const baseMs = initialAlreadyFired ? notifiedMs : dueMs;
      const baseCount = rem.nagCount || (initialAlreadyFired ? 1 : 0);

      for (let step = 1; step <= MAX_FOLLOWUPS; step++) {
        const nextMs = baseMs + step * intervalMs;
        if (nextMs <= nowMs - 15_000) continue;
        alerts.push({
          notificationId: stableNotificationId(`reminder:${rem.id}:nag:${step}`),
          source: 'reminder',
          sourceId: rem.id,
          title: `Still pending: ${rem.title}`,
          body: `Not marked done yet (reminder #${baseCount + step}). Repeats every ${rem.nagIntervalMinutes}m until done.`,
          fireAt: new Date(nextMs).toISOString(),
          repeatRule: rem.repeat,
          fired: false,
        });
      }
    }
  }

  // 2. To-Do task reminders (+ follow-ups)
  for (const todo of todos) {
    if (todo.done || !todo.reminderAt) continue;
    const dueMs = new Date(todo.reminderAt).getTime();
    if (Number.isNaN(dueMs)) continue;

    const notifiedMs = todo.notifiedAt ? new Date(todo.notifiedAt).getTime() : 0;
    const initialAlreadyFired = notifiedMs >= dueMs;

    if (!initialAlreadyFired && dueMs > nowMs - 60_000) {
      alerts.push({
        notificationId: stableNotificationId(`todo:${todo.id}:0`),
        source: 'todo',
        sourceId: todo.id,
        title: todo.text,
        body: `To-Do due at ${new Date(todo.reminderAt).toLocaleTimeString([], {
          hour: 'numeric',
          minute: '2-digit',
        })}`,
        fireAt: todo.reminderAt,
        repeatRule: todo.repeat || 'none',
        fired: false,
      });
    }

    if (todo.nagIntervalMinutes && todo.nagIntervalMinutes > 0) {
      const intervalMs = todo.nagIntervalMinutes * 60_000;
      const baseMs = initialAlreadyFired ? notifiedMs : dueMs;
      const baseCount = todo.nagCount || (initialAlreadyFired ? 1 : 0);

      for (let step = 1; step <= MAX_FOLLOWUPS; step++) {
        const nextMs = baseMs + step * intervalMs;
        if (nextMs <= nowMs - 15_000) continue;
        alerts.push({
          notificationId: stableNotificationId(`todo:${todo.id}:nag:${step}`),
          source: 'todo',
          sourceId: todo.id,
          title: `Still not done: ${todo.text}`,
          body: `Follow-up #${baseCount + step} · Reminding every ${todo.nagIntervalMinutes}m until marked done.`,
          fireAt: new Date(nextMs).toISOString(),
          repeatRule: todo.repeat || 'none',
          fired: false,
        });
      }
    }
  }

  // 3. Daily Challenge alerts (+ follow-ups if not checked in today)
  const todayKey = getLocalDateKey(now);
  for (const ch of challenges) {
    const dueMs = getChallengeDueTimeForDate(ch, now);
    if (dueMs === null) continue;

    const notifiedToday = ch.notifiedDate === todayKey && ch.notifiedAt;
    const notifiedMs = notifiedToday ? new Date(ch.notifiedAt!).getTime() : 0;
    const initialAlreadyFired = notifiedMs >= dueMs;

    if (!initialAlreadyFired && dueMs > nowMs - 60_000) {
      alerts.push({
        notificationId: stableNotificationId(`challenge:${ch.id}:${todayKey}:0`),
        source: 'challenge',
        sourceId: ch.id,
        title: `Challenge: ${ch.title}`,
        body: ch.notes || 'Time for today’s check-in!',
        fireAt: new Date(dueMs).toISOString(),
        repeatRule: 'daily',
        fired: false,
      });
    }

    if (ch.nagIntervalMinutes && ch.nagIntervalMinutes > 0) {
      const intervalMs = ch.nagIntervalMinutes * 60_000;
      const baseMs = initialAlreadyFired ? notifiedMs : dueMs;
      const baseCount = notifiedToday ? ch.nagCount || 1 : 0;

      for (let step = 1; step <= MAX_FOLLOWUPS; step++) {
        const nextMs = baseMs + step * intervalMs;
        if (nextMs <= nowMs - 15_000) continue;
        alerts.push({
          notificationId: stableNotificationId(`challenge:${ch.id}:${todayKey}:nag:${step}`),
          source: 'challenge',
          sourceId: ch.id,
          title: `Challenge pending: ${ch.title}`,
          body: `Check-in follow-up #${baseCount + step} · Repeats every ${ch.nagIntervalMinutes}m until done.`,
          fireAt: new Date(nextMs).toISOString(),
          repeatRule: 'daily',
          fired: false,
        });
      }
    }
  }

  // 4. Today's & Tomorrow's unmuted college classes
  if (classSettings.enabled) {
    for (let dayOffset = 0; dayOffset <= 1; dayOffset++) {
      const targetDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + dayOffset,
        0,
        0,
        0,
        0
      );
      const weekday = targetDate.getDay();
      const blocks = getDayBlocks(weekday);

      for (const block of blocks) {
        if (classSettings.mutedKeys.includes(block.key)) continue;
        const [sh, sm] = block.start.split(':').map(Number);
        const fireDate = new Date(
          targetDate.getFullYear(),
          targetDate.getMonth(),
          targetDate.getDate(),
          sh,
          sm - classSettings.leadMinutes,
          0,
          0
        );
        if (fireDate.getTime() <= nowMs) continue;

        alerts.push({
          notificationId: stableNotificationId(
            `class:${targetDate.toDateString()}:${block.key}`
          ),
          source: 'class',
          sourceId: block.key,
          title: `${block.subject.name} starts in ${classSettings.leadMinutes}m`,
          body: `${format12h(block.start)} – ${format12h(block.end)} · ${block.subject.room}`,
          fireAt: fireDate.toISOString(),
          repeatRule: 'none',
          fired: false,
        });
      }
    }
  }

  return alerts.sort((a, b) => new Date(a.fireAt).getTime() - new Date(b.fireAt).getTime());
}

export async function syncLocalNotificationsSchedule(
  todos: TodoItem[],
  reminders: ReminderItem[],
  challenges: ChallengeItem[],
  classSettings: ClassReminderSettings,
  onWebTimerFire?: (alert: ScheduledAlertItem) => void
): Promise<ScheduledAlertItem[]> {
  const alerts = buildUpcomingAlertSchedule(todos, reminders, challenges, classSettings);

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1200)),
      ]);
      reg?.active?.postMessage({
        type: 'SYNC_SCHEDULED_ALERTS',
        alerts,
      });
    } catch {
      // ignore SW message errors
    }
  }

  if (isNativeMobilePlatform()) {
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({ notifications: pending.notifications });
      }

      const futureAlerts = alerts.filter((a) => new Date(a.fireAt).getTime() > Date.now());
      if (futureAlerts.length > 0) {
        const schemas: LocalNotificationSchema[] = futureAlerts.slice(0, 60).map((a) => ({
          id: a.notificationId,
          title: a.title,
          body: a.body,
          channelId: ANDROID_CHANNEL_ID,
          actionTypeId: a.source === 'class' ? undefined : ACTION_TYPE_ID,
          schedule: {
            at: new Date(a.fireAt),
            allowWhileIdle: true,
          },
          extra: {
            source: a.source,
            sourceId: a.sourceId,
          },
        }));
        await LocalNotifications.schedule({ notifications: schemas });
      }
    } catch {
      // Ignore native scheduling failures
    }
    return alerts;
  }

  for (const timer of activeWebTimers.values()) {
    window.clearTimeout(timer);
  }
  activeWebTimers.clear();

  const nowMs = Date.now();
  const maxDelay = 24 * 60 * 60 * 1000;

  for (const alert of alerts) {
    const delay = new Date(alert.fireAt).getTime() - nowMs;
    if (delay > 0 && delay <= maxDelay) {
      const timerId = window.setTimeout(() => {
        activeWebTimers.delete(alert.notificationId);
        onWebTimerFire?.(alert);
      }, delay);
      activeWebTimers.set(alert.notificationId, timerId);
    }
  }

  return alerts;
}

export async function scheduleBackgroundTestAlert(
  delaySeconds: number,
  soundEnabled: boolean,
  vibrationEnabled: boolean
): Promise<'native' | 'service-worker' | 'timer'> {
  const title = 'My Day scheduled alert';
  const body = `Your ${delaySeconds}-second background notification test worked.`;

  if (isNativeMobilePlatform()) {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: stableNotificationId(`test-${Date.now()}`),
          title,
          body,
          channelId: ANDROID_CHANNEL_ID,
          schedule: {
            at: new Date(Date.now() + delaySeconds * 1000),
            allowWhileIdle: true,
          },
        },
      ],
    });
    return 'native';
  }

  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1000)),
      ]);
      if (reg?.active && getNotificationStatus() === 'granted') {
        reg.active.postMessage({
          type: 'SCHEDULE_DELAYED_TEST',
          delayMs: delaySeconds * 1000,
          title,
          body,
        });
        return 'service-worker';
      }
    } catch {
      // fall through
    }
  }

  window.setTimeout(() => {
    void dispatchPushNotification(title, body, {
      tag: 'myday-delayed-test',
      soundEnabled,
      vibrationEnabled,
    });
  }, delaySeconds * 1000);
  return 'timer';
}
