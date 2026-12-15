import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  ChallengeCategory,
  ChallengeItem,
  ChallengeType,
  ClassReminderSettings,
  ReminderCategory,
  ReminderItem,
  RepeatRule,
  TodoItem,
} from '../types';

const VALID_ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_REPEATS: RepeatRule[] = ['none', 'daily', 'weekdays', 'weekly'];
const VALID_CATEGORIES: ReminderCategory[] = ['study', 'class', 'exam', 'personal'];
const VALID_CHALLENGE_TYPES: ChallengeType[] = ['anytime', 'scheduled', 'checklist'];
const VALID_CHALLENGE_CATEGORIES: ChallengeCategory[] = ['study', 'habit', 'fitness', 'personal'];

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (VALID_ID_REGEX.test(cleaned)) return cleaned;
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function clampString(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

function clampOptionalString(val: string | undefined | null, maxLen: number): string | null {
  if (!val) return null;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed.slice(0, maxLen) : null;
}

function clampNumber(val: number | undefined, min: number, max: number, fallback = 0): number {
  if (typeof val !== 'number' || Number.isNaN(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function sanitizeRepeat(val?: RepeatRule): RepeatRule {
  return val && VALID_REPEATS.includes(val) ? val : 'none';
}

function sanitizeCategory(val?: ReminderCategory): ReminderCategory {
  return val && VALID_CATEGORIES.includes(val) ? val : 'study';
}

function sanitizeChallengeType(val?: ChallengeType): ChallengeType {
  return val && VALID_CHALLENGE_TYPES.includes(val) ? val : 'anytime';
}

function sanitizeChallengeCategory(val?: ChallengeCategory): ChallengeCategory {
  return val && VALID_CHALLENGE_CATEGORIES.includes(val) ? val : 'study';
}

function sanitizeDailyTasks(tasks?: string[]): string[] {
  if (!Array.isArray(tasks)) return [];
  return tasks
    .filter((t): t is string => typeof t === 'string')
    .map((t) => t.trim().slice(0, 120))
    .filter((t) => t.length > 0)
    .slice(0, 8);
}

function sanitizeDoneIndices(indices?: number[]): number[] {
  if (!Array.isArray(indices)) return [];
  return Array.from(
    new Set(
      indices
        .filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n < 8)
    )
  ).sort((a, b) => a - b);
}

function sanitizeClassSettings(cs: ClassReminderSettings): ClassReminderSettings {
  const validLead = ([5, 10, 15, 30] as const).includes(cs.leadMinutes) ? cs.leadMinutes : 10;
  return {
    enabled: Boolean(cs.enabled),
    leadMinutes: validLead,
    mutedKeys: Array.isArray(cs.mutedKeys)
      ? cs.mutedKeys
          .filter((k): k is string => typeof k === 'string' && k.length > 0)
          .map((k) => k.slice(0, 100))
          .slice(0, 50)
      : [],
    soundEnabled: Boolean(cs.soundEnabled),
    vibrationEnabled: Boolean(cs.vibrationEnabled),
  };
}

function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

export async function ensureUserProfile(
  user: User,
  fallbackSettings: ClassReminderSettings
): Promise<ClassReminderSettings> {
  const uid = user.uid;
  const profilePath = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  const displayName = clampString(
    user.displayName || user.email?.split('@')[0] || 'My Day User',
    120
  );
  const email = clampString(user.email || `${uid}@users.local`, 254);
  const photoURL = clampOptionalString(user.photoURL, 500);
  const safeSettings = sanitizeClassSettings(fallbackSettings);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        displayName,
        email,
        photoURL,
        classSettings: safeSettings,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return safeSettings;
    }

    const data = snap.data();
    const needsIdentitySync =
      data.displayName !== displayName ||
      data.email !== email ||
      (data.photoURL ?? null) !== photoURL;

    if (needsIdentitySync) {
      await updateDoc(ref, {
        displayName,
        email,
        photoURL,
        updatedAt: serverTimestamp(),
      });
    }

    if (data.classSettings && typeof data.classSettings === 'object') {
      return sanitizeClassSettings(data.classSettings as ClassReminderSettings);
    }
    return safeSettings;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, profilePath);
  }
}

export async function saveUserClassSettings(
  uid: string,
  classSettings: ClassReminderSettings
): Promise<void> {
  const profilePath = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      classSettings: sanitizeClassSettings(classSettings),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, profilePath);
  }
}

// --- Todos ---
export function subscribeTodos(
  uid: string,
  onData: (todos: TodoItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/todos`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TodoItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          text: String(data.text || ''),
          done: Boolean(data.done),
          createdAt: timestampToIso(data.createdAt),
          reminderAt: typeof data.reminderAt === 'string' ? data.reminderAt : undefined,
          repeat: sanitizeRepeat(data.repeat),
          nagIntervalMinutes: typeof data.nagIntervalMinutes === 'number' ? data.nagIntervalMinutes : 0,
          nagCount: typeof data.nagCount === 'number' ? data.nagCount : 0,
          notifiedAt: typeof data.notifiedAt === 'string' ? data.notifiedAt : undefined,
        };
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createTodoDoc(uid: string, item: TodoItem): Promise<void> {
  const id = sanitizeId(item.id);
  const path = `users/${uid}/todos/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'todos', id), {
      ownerId: uid,
      text: clampString(item.text, 300) || 'Untitled task',
      done: Boolean(item.done),
      reminderAt: clampOptionalString(item.reminderAt, 40),
      repeat: sanitizeRepeat(item.repeat),
      nagIntervalMinutes: clampNumber(item.nagIntervalMinutes, 0, 720, 0),
      nagCount: clampNumber(item.nagCount, 0, 1000, 0),
      notifiedAt: clampOptionalString(item.notifiedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateTodoDoc(
  uid: string,
  id: string,
  patch: Partial<{
    text: string;
    done: boolean;
    reminderAt: string | null;
    repeat: RepeatRule;
    nagIntervalMinutes: number;
    nagCount: number;
    notifiedAt: string | null;
  }>
): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `users/${uid}/todos/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.text !== undefined) payload.text = clampString(patch.text, 300) || 'Untitled task';
  if (patch.done !== undefined) payload.done = Boolean(patch.done);
  if (patch.reminderAt !== undefined) payload.reminderAt = clampOptionalString(patch.reminderAt, 40);
  if (patch.repeat !== undefined) payload.repeat = sanitizeRepeat(patch.repeat);
  if (patch.nagIntervalMinutes !== undefined) {
    payload.nagIntervalMinutes = clampNumber(patch.nagIntervalMinutes, 0, 720, 0);
  }
  if (patch.nagCount !== undefined) {
    payload.nagCount = clampNumber(patch.nagCount, 0, 1000, 0);
  }
  if (patch.notifiedAt !== undefined) payload.notifiedAt = clampOptionalString(patch.notifiedAt, 40);

  try {
    await updateDoc(doc(db, 'users', uid, 'todos', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteTodoDoc(uid: string, id: string): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `users/${uid}/todos/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'todos', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Reminders ---
export function subscribeReminders(
  uid: string,
  onData: (reminders: ReminderItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/reminders`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(150));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ReminderItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          title: String(data.title || ''),
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          scheduledAt: String(data.scheduledAt || new Date().toISOString()),
          repeat: sanitizeRepeat(data.repeat),
          category: sanitizeCategory(data.category),
          completed: Boolean(data.completed),
          nagIntervalMinutes: typeof data.nagIntervalMinutes === 'number' ? data.nagIntervalMinutes : 0,
          nagCount: typeof data.nagCount === 'number' ? data.nagCount : 0,
          notifiedAt: typeof data.notifiedAt === 'string' ? data.notifiedAt : undefined,
          createdAt: timestampToIso(data.createdAt),
        };
      });
      items.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createReminderDoc(uid: string, item: ReminderItem): Promise<void> {
  const id = sanitizeId(item.id);
  const path = `users/${uid}/reminders/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'reminders', id), {
      ownerId: uid,
      title: clampString(item.title, 200) || 'Untitled reminder',
      notes: clampOptionalString(item.notes, 500),
      scheduledAt: clampString(item.scheduledAt, 40) || new Date().toISOString(),
      repeat: sanitizeRepeat(item.repeat),
      category: sanitizeCategory(item.category),
      completed: Boolean(item.completed),
      nagIntervalMinutes: clampNumber(item.nagIntervalMinutes, 0, 720, 0),
      nagCount: clampNumber(item.nagCount, 0, 1000, 0),
      notifiedAt: clampOptionalString(item.notifiedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateReminderDoc(
  uid: string,
  id: string,
  patch: Partial<{
    title: string;
    notes: string | null;
    category: ReminderCategory;
    scheduledAt: string;
    repeat: RepeatRule;
    completed: boolean;
    nagIntervalMinutes: number;
    nagCount: number;
    notifiedAt: string | null;
  }>
): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `users/${uid}/reminders/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.title !== undefined) payload.title = clampString(patch.title, 200) || 'Untitled reminder';
  if (patch.notes !== undefined) payload.notes = clampOptionalString(patch.notes, 500);
  if (patch.category !== undefined) payload.category = sanitizeCategory(patch.category);
  if (patch.scheduledAt !== undefined) payload.scheduledAt = clampString(patch.scheduledAt, 40);
  if (patch.repeat !== undefined) payload.repeat = sanitizeRepeat(patch.repeat);
  if (patch.completed !== undefined) payload.completed = Boolean(patch.completed);
  if (patch.nagIntervalMinutes !== undefined) {
    payload.nagIntervalMinutes = clampNumber(patch.nagIntervalMinutes, 0, 720, 0);
  }
  if (patch.nagCount !== undefined) {
    payload.nagCount = clampNumber(patch.nagCount, 0, 1000, 0);
  }
  if (patch.notifiedAt !== undefined) payload.notifiedAt = clampOptionalString(patch.notifiedAt, 40);

  try {
    await updateDoc(doc(db, 'users', uid, 'reminders', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteReminderDoc(uid: string, id: string): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `users/${uid}/reminders/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'reminders', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Challenges ---
export function subscribeChallenges(
  uid: string,
  onData: (challenges: ChallengeItem[]) => void,
  onError: (err: Error) => void
): Unsubscribe {
  const path = `users/${uid}/challenges`;
  const q = query(collection(db, path), where('ownerId', '==', uid), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: ChallengeItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        const dailyTasks = sanitizeDailyTasks(data.dailyTasks);
        return {
          id: d.id,
          title: String(data.title || ''),
          notes: typeof data.notes === 'string' ? data.notes : undefined,
          challengeType: VALID_CHALLENGE_TYPES.includes(data.challengeType)
            ? data.challengeType
            : undefined,
          category: VALID_CHALLENGE_CATEGORIES.includes(data.category)
            ? data.category
            : undefined,
          startedDate: typeof data.startedDate === 'string' ? data.startedDate : undefined,
          targetDays: clampNumber(data.targetDays, 0, 365, 0),
          completedDates: Array.isArray(data.completedDates)
            ? data.completedDates.filter((x): x is string => typeof x === 'string' && x.length === 10)
            : [],
          bestStreak: typeof data.bestStreak === 'number' ? data.bestStreak : undefined,
          reminderTime: typeof data.reminderTime === 'string' ? data.reminderTime : undefined,
          notificationsEnabled:
            typeof data.notificationsEnabled === 'boolean' ? data.notificationsEnabled : undefined,
          durationMinutes: typeof data.durationMinutes === 'number' ? data.durationMinutes : undefined,
          dailyTasks: dailyTasks.length > 0 ? dailyTasks : undefined,
          dailyTaskProgressDate:
            typeof data.dailyTaskProgressDate === 'string' ? data.dailyTaskProgressDate : undefined,
          dailyTaskDoneIndices: Array.isArray(data.dailyTaskDoneIndices)
            ? sanitizeDoneIndices(data.dailyTaskDoneIndices)
            : undefined,
          postponedUntil: typeof data.postponedUntil === 'string' ? data.postponedUntil : undefined,
          nagIntervalMinutes: typeof data.nagIntervalMinutes === 'number' ? data.nagIntervalMinutes : 0,
          nagCount: typeof data.nagCount === 'number' ? data.nagCount : 0,
          notifiedDate: typeof data.notifiedDate === 'string' ? data.notifiedDate : undefined,
          notifiedAt: typeof data.notifiedAt === 'string' ? data.notifiedAt : undefined,
          createdAt: timestampToIso(data.createdAt),
        };
      });
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export async function createChallengeDoc(uid: string, item: ChallengeItem): Promise<void> {
  const id = sanitizeId(item.id);
  const path = `users/${uid}/challenges/${id}`;
  const safeDates = item.completedDates
    .filter((d) => typeof d === 'string' && d.length === 10)
    .slice(-400);

  try {
    await setDoc(doc(db, 'users', uid, 'challenges', id), {
      ownerId: uid,
      title: clampString(item.title, 160) || 'Daily challenge',
      notes: clampOptionalString(item.notes, 400),
      challengeType: sanitizeChallengeType(item.challengeType),
      category: sanitizeChallengeCategory(item.category),
      startedDate: clampOptionalString(item.startedDate, 16),
      targetDays: clampNumber(item.targetDays, 0, 365, 0),
      completedDates: safeDates,
      bestStreak: clampNumber(item.bestStreak, 0, 3650, 0),
      reminderTime: clampOptionalString(item.reminderTime, 10),
      notificationsEnabled: Boolean(item.notificationsEnabled),
      durationMinutes:
        item.durationMinutes && item.durationMinutes > 0
          ? clampNumber(item.durationMinutes, 1, 480, 30)
          : null,
      dailyTasks: sanitizeDailyTasks(item.dailyTasks),
      dailyTaskProgressDate: clampOptionalString(item.dailyTaskProgressDate, 16),
      dailyTaskDoneIndices: sanitizeDoneIndices(item.dailyTaskDoneIndices),
      postponedUntil: clampOptionalString(item.postponedUntil, 40),
      nagIntervalMinutes: clampNumber(item.nagIntervalMinutes, 0, 720, 0),
      nagCount: clampNumber(item.nagCount, 0, 1000, 0),
      notifiedDate: clampOptionalString(item.notifiedDate, 16),
      notifiedAt: clampOptionalString(item.notifiedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateChallengeDoc(
  uid: string,
  id: string,
  patch: Partial<{
    completedDates: string[];
    startedDate: string | null;
    bestStreak: number;
    postponedUntil: string | null;
    notifiedDate: string | null;
    notifiedAt: string | null;
    nagCount: number;
    dailyTaskProgressDate: string | null;
    dailyTaskDoneIndices: number[];
  }>
): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `users/${uid}/challenges/${safeId}`;
  const payload: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };

  if (patch.completedDates !== undefined) {
    payload.completedDates = patch.completedDates
      .filter((d) => typeof d === 'string' && d.length === 10)
      .slice(-400);
  }
  if (patch.startedDate !== undefined) {
    payload.startedDate = clampOptionalString(patch.startedDate, 16);
  }
  if (patch.bestStreak !== undefined) {
    payload.bestStreak = clampNumber(patch.bestStreak, 0, 3650, 0);
  }
  if (patch.postponedUntil !== undefined) {
    payload.postponedUntil = clampOptionalString(patch.postponedUntil, 40);
  }
  if (patch.notifiedDate !== undefined) {
    payload.notifiedDate = clampOptionalString(patch.notifiedDate, 16);
  }
  if (patch.notifiedAt !== undefined) {
    payload.notifiedAt = clampOptionalString(patch.notifiedAt, 40);
  }
  if (patch.nagCount !== undefined) {
    payload.nagCount = clampNumber(patch.nagCount, 0, 1000, 0);
  }
  if (patch.dailyTaskProgressDate !== undefined) {
    payload.dailyTaskProgressDate = clampOptionalString(patch.dailyTaskProgressDate, 16);
  }
  if (patch.dailyTaskDoneIndices !== undefined) {
    payload.dailyTaskDoneIndices = sanitizeDoneIndices(patch.dailyTaskDoneIndices);
  }

  try {
    await updateDoc(doc(db, 'users', uid, 'challenges', safeId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteChallengeDoc(uid: string, id: string): Promise<void> {
  const safeId = sanitizeId(id);
  const path = `users/${uid}/challenges/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'challenges', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- One-time explicit user-triggered import from local guest data ---
export async function importLocalDataToCloud(
  uid: string,
  localTodos: TodoItem[],
  localReminders: ReminderItem[],
  localChallenges: ChallengeItem[]
): Promise<number> {
  const path = `users/${uid}`;
  const batch = writeBatch(db);
  let count = 0;

  for (const item of localTodos.slice(0, 50)) {
    const id = sanitizeId(item.id);
    batch.set(doc(db, 'users', uid, 'todos', id), {
      ownerId: uid,
      text: clampString(item.text, 300) || 'Untitled task',
      done: Boolean(item.done),
      reminderAt: clampOptionalString(item.reminderAt, 40),
      repeat: sanitizeRepeat(item.repeat),
      nagIntervalMinutes: clampNumber(item.nagIntervalMinutes, 0, 720, 0),
      nagCount: clampNumber(item.nagCount, 0, 1000, 0),
      notifiedAt: clampOptionalString(item.notifiedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count++;
  }

  for (const item of localReminders.slice(0, 50)) {
    const id = sanitizeId(item.id);
    batch.set(doc(db, 'users', uid, 'reminders', id), {
      ownerId: uid,
      title: clampString(item.title, 200) || 'Untitled reminder',
      notes: clampOptionalString(item.notes, 500),
      scheduledAt: clampString(item.scheduledAt, 40) || new Date().toISOString(),
      repeat: sanitizeRepeat(item.repeat),
      category: sanitizeCategory(item.category),
      completed: Boolean(item.completed),
      nagIntervalMinutes: clampNumber(item.nagIntervalMinutes, 0, 720, 0),
      nagCount: clampNumber(item.nagCount, 0, 1000, 0),
      notifiedAt: clampOptionalString(item.notifiedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count++;
  }

  for (const item of localChallenges.slice(0, 50)) {
    const id = sanitizeId(item.id);
    batch.set(doc(db, 'users', uid, 'challenges', id), {
      ownerId: uid,
      title: clampString(item.title, 160) || 'Daily challenge',
      notes: clampOptionalString(item.notes, 400),
      challengeType: sanitizeChallengeType(item.challengeType),
      category: sanitizeChallengeCategory(item.category),
      startedDate: clampOptionalString(item.startedDate, 16),
      targetDays: clampNumber(item.targetDays, 0, 365, 0),
      completedDates: item.completedDates
        .filter((d) => typeof d === 'string' && d.length === 10)
        .slice(-400),
      bestStreak: clampNumber(item.bestStreak, 0, 3650, 0),
      reminderTime: clampOptionalString(item.reminderTime, 10),
      notificationsEnabled: Boolean(item.notificationsEnabled),
      durationMinutes:
        item.durationMinutes && item.durationMinutes > 0
          ? clampNumber(item.durationMinutes, 1, 480, 30)
          : null,
      dailyTasks: sanitizeDailyTasks(item.dailyTasks),
      dailyTaskProgressDate: clampOptionalString(item.dailyTaskProgressDate, 16),
      dailyTaskDoneIndices: sanitizeDoneIndices(item.dailyTaskDoneIndices),
      postponedUntil: clampOptionalString(item.postponedUntil, 40),
      nagIntervalMinutes: clampNumber(item.nagIntervalMinutes, 0, 720, 0),
      nagCount: clampNumber(item.nagCount, 0, 1000, 0),
      notifiedDate: clampOptionalString(item.notifiedDate, 16),
      notifiedAt: clampOptionalString(item.notifiedAt, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    count++;
  }

  if (count === 0) return 0;

  try {
    await batch.commit();
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
