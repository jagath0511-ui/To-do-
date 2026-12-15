import type {
  ChallengeItem,
  ClassReminderSettings,
  ReminderItem,
  ThemeMode,
  TodoItem,
} from '../types';

const KEYS = {
  TODOS: 'todos',
  REMINDERS: 'myday_reminders_v1',
  CHALLENGES: 'myday_challenges_v1',
  CLASS_SETTINGS: 'myday_class_settings_v1',
  THEME: 'myday_theme',
  FIRED_CLASS_ALERTS: 'myday_fired_class_alerts_v1',
  DISMISSED_CHALLENGE_RESETS: 'myday_dismissed_challenge_resets_v1',
} as const;

export const DEFAULT_CLASS_SETTINGS: ClassReminderSettings = {
  enabled: true,
  leadMinutes: 10,
  mutedKeys: [],
  soundEnabled: true,
  vibrationEnabled: true,
};

export function loadTodos(): TodoItem[] {
  try {
    const raw = localStorage.getItem(KEYS.TODOS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: String(item.id ?? `${Date.now()}-${Math.random()}`),
      text: String(item.text ?? ''),
      done: Boolean(item.done),
      createdAt: item.createdAt || new Date().toISOString(),
      reminderAt: item.reminderAt || undefined,
      repeat: item.repeat || 'none',
      nagIntervalMinutes:
        typeof item.nagIntervalMinutes === 'number' ? item.nagIntervalMinutes : undefined,
      nagCount: typeof item.nagCount === 'number' ? item.nagCount : undefined,
      notifiedAt: item.notifiedAt || undefined,
    }));
  } catch {
    return [];
  }
}

export function saveTodos(todos: TodoItem[]): void {
  try {
    localStorage.setItem(KEYS.TODOS, JSON.stringify(todos));
  } catch {
    // ignore storage errors
  }
}

export function loadReminders(): ReminderItem[] {
  try {
    const raw = localStorage.getItem(KEYS.REMINDERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => ({
      id: String(item.id ?? `${Date.now()}-${Math.random()}`),
      title: String(item.title ?? ''),
      notes: item.notes || undefined,
      scheduledAt: String(item.scheduledAt ?? new Date().toISOString()),
      repeat: item.repeat || 'none',
      category: item.category || 'study',
      completed: Boolean(item.completed),
      nagIntervalMinutes:
        typeof item.nagIntervalMinutes === 'number' ? item.nagIntervalMinutes : undefined,
      nagCount: typeof item.nagCount === 'number' ? item.nagCount : undefined,
      notifiedAt: item.notifiedAt || undefined,
      createdAt: item.createdAt || new Date().toISOString(),
    }));
  } catch {
    return [];
  }
}

export function saveReminders(reminders: ReminderItem[]): void {
  try {
    localStorage.setItem(KEYS.REMINDERS, JSON.stringify(reminders));
  } catch {
    // ignore storage errors
  }
}

export function loadChallenges(): ChallengeItem[] {
  try {
    const raw = localStorage.getItem(KEYS.CHALLENGES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((item) => {
      const parsedTarget =
        typeof item.targetDays === 'number' && !Number.isNaN(item.targetDays)
          ? Math.max(0, Math.min(365, Math.round(item.targetDays)))
          : 0;
      return {
        id: String(item.id ?? `${Date.now()}-${Math.random()}`),
        title: String(item.title ?? ''),
        notes: item.notes || undefined,
        challengeType:
          item.challengeType === 'anytime' ||
          item.challengeType === 'scheduled' ||
          item.challengeType === 'checklist'
            ? item.challengeType
            : undefined,
        category:
          item.category === 'study' ||
          item.category === 'habit' ||
          item.category === 'fitness' ||
          item.category === 'personal'
            ? item.category
            : undefined,
        startedDate: typeof item.startedDate === 'string' ? item.startedDate : undefined,
        targetDays: parsedTarget,
        completedDates: Array.isArray(item.completedDates) ? item.completedDates.map(String) : [],
        bestStreak: typeof item.bestStreak === 'number' ? item.bestStreak : undefined,
        reminderTime: item.reminderTime || undefined,
        notificationsEnabled:
          typeof item.notificationsEnabled === 'boolean' ? item.notificationsEnabled : undefined,
        durationMinutes:
          typeof item.durationMinutes === 'number' && item.durationMinutes > 0
            ? item.durationMinutes
            : undefined,
        dailyTasks: Array.isArray(item.dailyTasks)
          ? item.dailyTasks.map(String).filter(Boolean).slice(0, 8)
          : undefined,
        dailyTaskProgressDate:
          typeof item.dailyTaskProgressDate === 'string' ? item.dailyTaskProgressDate : undefined,
        dailyTaskDoneIndices: Array.isArray(item.dailyTaskDoneIndices)
          ? item.dailyTaskDoneIndices
              .map(Number)
              .filter((n: number) => Number.isInteger(n) && n >= 0 && n < 8)
          : undefined,
        postponedUntil: item.postponedUntil || undefined,
        nagIntervalMinutes:
          typeof item.nagIntervalMinutes === 'number' ? item.nagIntervalMinutes : undefined,
        nagCount: typeof item.nagCount === 'number' ? item.nagCount : undefined,
        notifiedDate: item.notifiedDate || undefined,
        notifiedAt: item.notifiedAt || undefined,
        createdAt: item.createdAt || new Date().toISOString(),
      };
    });
  } catch {
    return [];
  }
}

export function saveChallenges(challenges: ChallengeItem[]): void {
  try {
    localStorage.setItem(KEYS.CHALLENGES, JSON.stringify(challenges));
  } catch {
    // ignore storage errors
  }
}

export function loadClassSettings(): ClassReminderSettings {
  try {
    const raw = localStorage.getItem(KEYS.CLASS_SETTINGS);
    if (!raw) return DEFAULT_CLASS_SETTINGS;
    return { ...DEFAULT_CLASS_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CLASS_SETTINGS;
  }
}

export function saveClassSettings(settings: ClassReminderSettings): void {
  try {
    localStorage.setItem(KEYS.CLASS_SETTINGS, JSON.stringify(settings));
  } catch {
    // ignore storage errors
  }
}

export function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(KEYS.THEME);
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw;
    return 'system';
  } catch {
    return 'system';
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(KEYS.THEME, theme);
  } catch {
    // ignore
  }
}

export function loadFiredClassAlerts(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEYS.FIRED_CLASS_ALERTS);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export function saveFiredClassAlerts(map: Record<string, string>): void {
  try {
    localStorage.setItem(KEYS.FIRED_CLASS_ALERTS, JSON.stringify(map));
  } catch {
    // ignore
  }
}

export function loadDismissedChallengeResets(): Record<string, string> {
  try {
    const raw = localStorage.getItem(KEYS.DISMISSED_CHALLENGE_RESETS);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveDismissedChallengeResets(map: Record<string, string>): void {
  try {
    localStorage.setItem(KEYS.DISMISSED_CHALLENGE_RESETS, JSON.stringify(map));
  } catch {
    // ignore
  }
}
