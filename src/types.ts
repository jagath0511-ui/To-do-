export type AppTab = 'today' | 'todo' | 'reminders' | 'challenges';

export type ThemeMode = 'system' | 'light' | 'dark';

export type RepeatRule = 'none' | 'daily' | 'weekdays' | 'weekly';

export type ReminderCategory = 'study' | 'class' | 'exam' | 'personal';

export interface TodoItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
  reminderAt?: string; // ISO datetime string
  repeat?: RepeatRule;
  /** Repeat notification every N minutes if still not marked done (0 or undefined = off) */
  nagIntervalMinutes?: number;
  nagCount?: number;
  notifiedAt?: string;
}

export interface ReminderItem {
  id: string;
  title: string;
  notes?: string;
  scheduledAt: string; // ISO datetime string
  repeat: RepeatRule;
  category: ReminderCategory;
  completed: boolean;
  /** Repeat notification every N minutes if still not marked done (0 or undefined = off) */
  nagIntervalMinutes?: number;
  nagCount?: number;
  notifiedAt?: string;
  createdAt: string;
}

export interface ChallengeItem {
  id: string;
  title: string;
  notes?: string;
  targetDays: number;
  /** Local dates completed in YYYY-MM-DD format */
  completedDates: string[];
  /** Daily reminder time in HH:MM (24h), optional */
  reminderTime?: string;
  /** Optional one-off postponed ISO timestamp for today's reminder */
  postponedUntil?: string;
  /** Repeat alert every N minutes if today is still not marked done */
  nagIntervalMinutes?: number;
  nagCount?: number;
  notifiedDate?: string; // YYYY-MM-DD
  notifiedAt?: string;
  createdAt: string;
}

export interface ClassReminderSettings {
  enabled: boolean;
  leadMinutes: 5 | 10 | 15 | 30;
  mutedKeys: string[]; // `${day}-${subjectCode}-${start}`
  soundEnabled: boolean;
  vibrationEnabled: boolean;
}

export interface ActiveAlert {
  id: string;
  source: 'reminder' | 'todo' | 'class' | 'challenge';
  sourceId: string;
  title: string;
  body: string;
  firedAt: string;
}
