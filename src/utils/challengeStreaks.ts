import type { ChallengeCategory, ChallengeItem, ChallengeType } from '../types';

export function getLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate()
  ).padStart(2, '0')}`;
}

export function parseLocalDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map((n) => parseInt(n, 10));
  return new Date(y, (m || 1) - 1, d || 1);
}

export function addDaysToKey(key: string, delta: number): string {
  const d = parseLocalDateKey(key);
  d.setDate(d.getDate() + delta);
  return getLocalDateKey(d);
}

export function getChallengeStartDateKey(ch: ChallengeItem): string {
  if (ch.startedDate && /^\d{4}-\d{2}-\d{2}$/.test(ch.startedDate)) {
    return ch.startedDate;
  }
  const createdDate = new Date(ch.createdAt);
  const createdKey = Number.isNaN(createdDate.getTime())
    ? getLocalDateKey(new Date())
    : getLocalDateKey(createdDate);

  if (ch.completedDates.length > 0) {
    const earliest = [...ch.completedDates].sort()[0];
    return earliest < createdKey ? earliest : createdKey;
  }
  return createdKey;
}

export function getEffectiveChallengeType(ch: ChallengeItem): ChallengeType {
  if (ch.challengeType === 'anytime' || ch.challengeType === 'scheduled' || ch.challengeType === 'checklist') {
    return ch.challengeType;
  }
  if (ch.dailyTasks && ch.dailyTasks.length > 0) return 'checklist';
  if (ch.reminderTime) return 'scheduled';
  return 'anytime';
}

export function getEffectiveChallengeCategory(ch: ChallengeItem): ChallengeCategory {
  if (
    ch.category === 'study' ||
    ch.category === 'habit' ||
    ch.category === 'fitness' ||
    ch.category === 'personal'
  ) {
    return ch.category;
  }
  return 'study';
}

/**
 * Returns true ONLY when the user explicitly opted into notifications for this challenge.
 * Newly created challenges default to notificationsEnabled: false (silent personal mode).
 */
export function isChallengeNotificationEnabled(ch: ChallengeItem): boolean {
  if (typeof ch.notificationsEnabled === 'boolean') {
    return ch.notificationsEnabled && Boolean(ch.reminderTime);
  }
  // Backward compatibility for older challenges created before notificationsEnabled existed
  return Boolean(ch.reminderTime);
}

/**
 * Computes active consecutive streak as of `today`.
 * Strict reset rule: if neither today nor yesterday is completed, active streak is 0.
 */
export function computeCurrentStreak(completedDates: string[], today: Date): number {
  const set = new Set(completedDates);
  const todayKey = getLocalDateKey(today);
  const yesterdayKey = addDaysToKey(todayKey, -1);

  let cursorKey: string;
  if (set.has(todayKey)) {
    cursorKey = todayKey;
  } else if (set.has(yesterdayKey)) {
    cursorKey = yesterdayKey;
  } else {
    return 0;
  }

  let streak = 0;
  while (set.has(cursorKey)) {
    streak++;
    cursorKey = addDaysToKey(cursorKey, -1);
  }
  return streak;
}

/**
 * Computes the longest unbroken consecutive-day streak across all completedDates.
 */
export function computeLongestStreak(completedDates: string[]): number {
  const unique = Array.from(new Set(completedDates)).sort();
  if (unique.length === 0) return 0;

  let best = 1;
  let run = 1;
  for (let i = 1; i < unique.length; i++) {
    if (addDaysToKey(unique[i - 1], 1) === unique[i]) {
      run++;
      if (run > best) best = run;
    } else {
      run = 1;
    }
  }
  return best;
}

export interface ChallengeStreakStats {
  doneToday: boolean;
  currentStreak: number;
  /** The day number the user earns by checking in today (e.g., 1 if starting fresh, or streak + 1) */
  nextDayNumber: number;
  bestStreak: number;
  totalCompleted: number;
  missedDaysCount: number;
  /** True when user had completed days previously, missed yesterday, and hasn't checked in today yet */
  wasResetByMiss: boolean;
  /** Most recent completed YYYY-MM-DD date, if any */
  lastCompletedDate?: string;
  startDateKey: string;
}

export function getChallengeStats(ch: ChallengeItem, now: Date): ChallengeStreakStats {
  const todayKey = getLocalDateKey(now);
  const startDateKey = getChallengeStartDateKey(ch);
  const uniqueSorted = Array.from(new Set(ch.completedDates)).sort();
  const uniqueSet = new Set(uniqueSorted);
  const doneToday = uniqueSet.has(todayKey);
  const currentStreak = computeCurrentStreak(ch.completedDates, now);
  const computedBest = computeLongestStreak(ch.completedDates);
  const bestStreak = Math.max(ch.bestStreak ?? 0, computedBest, currentStreak);
  const nextDayNumber = doneToday ? currentStreak : currentStreak + 1;
  const lastCompletedDate =
    uniqueSorted.length > 0 ? uniqueSorted[uniqueSorted.length - 1] : undefined;

  // Count missed calendar days strictly between startDateKey and yesterday (inclusive)
  let missedDaysCount = 0;
  const yesterdayKey = addDaysToKey(todayKey, -1);
  if (startDateKey <= yesterdayKey) {
    let cursor = startDateKey;
    let guard = 0;
    while (cursor <= yesterdayKey && guard < 400) {
      if (!uniqueSet.has(cursor)) {
        missedDaysCount++;
      }
      cursor = addDaysToKey(cursor, 1);
      guard++;
    }
  }

  const wasResetByMiss = !doneToday && currentStreak === 0 && uniqueSet.size > 0;

  return {
    doneToday,
    currentStreak,
    nextDayNumber,
    bestStreak,
    totalCompleted: uniqueSet.size,
    missedDaysCount,
    wasResetByMiss,
    lastCompletedDate,
    startDateKey,
  };
}

export function getTodayDoneTaskIndices(ch: ChallengeItem, todayKey: string): number[] {
  if (!ch.dailyTasks || ch.dailyTasks.length === 0) return [];
  if (ch.dailyTaskProgressDate !== todayKey) {
    // If today is already marked completed, treat all sub-tasks as checked
    if (ch.completedDates.includes(todayKey)) {
      return ch.dailyTasks.map((_, idx) => idx);
    }
    return [];
  }
  return Array.isArray(ch.dailyTaskDoneIndices)
    ? ch.dailyTaskDoneIndices.filter((i) => i >= 0 && i < ch.dailyTasks!.length)
    : [];
}
