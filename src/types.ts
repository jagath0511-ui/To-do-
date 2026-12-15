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

export type ChallengeType = 'anytime' | 'scheduled' | 'checklist';

export type ChallengeCategory = 'study' | 'habit' | 'fitness' | 'personal';

export interface ChallengeItem {
  id: string;
  title: string;
  notes?: string;
  /** 'anytime' (not time-bound), 'scheduled' (specific daily time), or 'checklist' (daily sub-tasks) */
  challengeType?: ChallengeType;
  category?: ChallengeCategory;
  /** Local start date YYYY-MM-DD used to compute missed days on calendar */
  startedDate?: string;
  /** 0 = Ongoing (no fixed day limit); 1-365 = optional fixed day target */
  targetDays: number;
  /** Local dates completed in YYYY-MM-DD format */
  completedDates: string[];
  /** All-time longest consecutive day streak achieved */
  bestStreak?: number;
  /** Daily time in HH:MM (24h), optional (can be silent or paired with notificationsEnabled) */
  reminderTime?: string;
  /** Explicit opt-in for challenge notifications/alerts (false = silent personal streak) */
  notificationsEnabled?: boolean;
  /** Optional target duration in minutes for scheduled study/habit sessions */
  durationMinutes?: number;
  /** Daily recurring checklist items for 'checklist' challenges (up to 8) */
  dailyTasks?: string[];
  /** Local date YYYY-MM-DD that dailyTaskDoneIndices applies to */
  dailyTaskProgressDate?: string;
  /** Indices of dailyTasks checked off on dailyTaskProgressDate */
  dailyTaskDoneIndices?: number[];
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
