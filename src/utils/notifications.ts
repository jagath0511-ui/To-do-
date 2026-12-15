import type { RepeatRule } from '../types';

export type NotificationSupportStatus = 'granted' | 'default' | 'denied' | 'unsupported';

export function getNotificationStatus(): NotificationSupportStatus {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export async function requestNotificationAccess(): Promise<NotificationSupportStatus> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function playReminderChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const playTone = (freq: number, start: number, duration: number, peakGain: number) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peakGain, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    playTone(587.33, now, 0.24, 0.14); // D5
    playTone(880.0, now + 0.16, 0.36, 0.14); // A5

    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

export function triggerHapticVibration(): void {
  try {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      navigator.vibrate([180, 90, 180]);
    }
  } catch {
    // Ignore unsupported vibration API
  }
}

export interface DispatchNotificationOptions {
  tag?: string;
  reminderId?: string;
  source?: 'reminder' | 'todo' | 'class' | 'challenge';
  soundEnabled?: boolean;
  vibrationEnabled?: boolean;
}

export async function dispatchPushNotification(
  title: string,
  body: string,
  options: DispatchNotificationOptions = {}
): Promise<boolean> {
  if (options.soundEnabled !== false) {
    playReminderChime();
  }
  if (options.vibrationEnabled !== false) {
    triggerHapticVibration();
  }

  if (getNotificationStatus() !== 'granted') {
    return false;
  }

  const notifOptions: NotificationOptions & {
    vibrate?: number[];
    actions?: Array<{ action: string; title: string }>;
  } = {
    body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: options.tag || `myday-${Date.now()}`,
    requireInteraction: true,
    vibrate: options.vibrationEnabled === false ? undefined : [200, 100, 200],
    data: {
      url: '/',
      reminderId: options.reminderId,
      source: options.source,
    },
    actions: options.reminderId
      ? [
          { action: 'snooze', title: 'Postpone 5m' },
          { action: 'done', title: 'Mark Done' },
        ]
      : undefined,
  };

  // Prefer Service Worker registration (required for iOS Home Screen & Android PWA notifications)
  if ('serviceWorker' in navigator) {
    try {
      const reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(title, notifOptions);
        return true;
      }
    } catch {
      // Fall through to Window Notification API
    }
  }

  try {
    new Notification(title, {
      body,
      icon: '/pwa-192x192.png',
      tag: notifOptions.tag,
    });
    return true;
  } catch {
    return false;
  }
}

export function getNextRepeatIso(isoDate: string, repeat: RepeatRule): string | null {
  if (repeat === 'none') return null;
  const next = new Date(isoDate);
  const now = new Date();

  const step = () => {
    if (repeat === 'daily') {
      next.setDate(next.getDate() + 1);
    } else if (repeat === 'weekly') {
      next.setDate(next.getDate() + 7);
    } else if (repeat === 'weekdays') {
      do {
        next.setDate(next.getDate() + 1);
      } while (next.getDay() === 0 || next.getDay() === 6);
    }
  };

  step();
  // Fast-forward if the device was offline for multiple days
  let guard = 0;
  while (next.getTime() <= now.getTime() && guard < 400) {
    step();
    guard++;
  }
  return next.toISOString();
}

export function formatReminderDateTime(iso: string, now: Date = new Date()): string {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return '';

  const sameDay = (a: Date, b: Date) =>
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate();

  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);

  const timeStr = target.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (sameDay(target, now)) return `Today · ${timeStr}`;
  if (sameDay(target, tomorrow)) return `Tomorrow · ${timeStr}`;
  if (sameDay(target, yesterday)) return `Yesterday · ${timeStr}`;

  const dateStr = target.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  return `${dateStr} · ${timeStr}`;
}

export function toLocalDateTimeInputValues(date: Date): { date: string; time: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`,
    time: `${pad(date.getHours())}:${pad(date.getMinutes())}`,
  };
}

export function combineDateAndTimeToIso(dateStr: string, timeStr: string): string | null {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if ([y, m, d, hh, mm].some((n) => Number.isNaN(n))) return null;
  const dt = new Date(y, m - 1, d, hh, mm, 0, 0);
  return dt.toISOString();
}
