import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { Bell, CalendarDays, CheckSquare, Moon, Sun, Trophy, Users } from 'lucide-react';
import { AlertBanner } from './components/AlertBanner';
import { AuthMenu } from './components/AuthMenu';
import {
  ChallengeResetBanner,
  type MissedChallengeNotice,
} from './components/ChallengeResetBanner';
import { ChallengesView } from './components/ChallengesView';
import { ContactsDrawer } from './components/ContactsDrawer';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RemindersView } from './components/RemindersView';
import { TodayView } from './components/TodayView';
import { TodoView } from './components/TodoView';
import { format12h, getDayBlocks, toMinutes } from './data/timetable';
import {
  auth,
  clearGoogleAccessToken,
  getGoogleAccessToken,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { useOnlineStatus, usePWAInstall } from './hooks/usePWAInstall';
import {
  createChallengeDoc,
  createReminderDoc,
  createTodoDoc,
  deleteChallengeDoc,
  deleteReminderDoc,
  deleteTodoDoc,
  ensureUserProfile,
  importLocalDataToCloud,
  saveUserClassSettings,
  subscribeChallenges,
  subscribeReminders,
  subscribeTodos,
  updateChallengeDoc,
  updateReminderDoc,
  updateTodoDoc,
} from './services/cloudSync';
import {
  checkLocalNotificationPermission,
  getChallengeDueTimeForDate,
  initLocalNotificationEngine,
  requestLocalNotificationPermission,
  scheduleBackgroundTestAlert,
  syncLocalNotificationsSchedule,
} from './services/localNotifications';
import type {
  ActiveAlert,
  AppTab,
  ChallengeItem,
  ClassReminderSettings,
  ReminderItem,
  RepeatRule,
  ThemeMode,
  TodoItem,
} from './types';
import {
  computeLongestStreak,
  getChallengeStats,
  getLocalDateKey,
  getTodayDoneTaskIndices,
} from './utils/challengeStreaks';
import {
  dispatchPushNotification,
  getNextRepeatIso,
  getNotificationStatus,
  type NotificationSupportStatus,
} from './utils/notifications';
import {
  loadChallenges,
  loadClassSettings,
  loadDismissedChallengeResets,
  loadFiredClassAlerts,
  loadReminders,
  loadTheme,
  loadTodos,
  saveChallenges,
  saveClassSettings,
  saveDismissedChallengeResets,
  saveFiredClassAlerts,
  saveReminders,
  saveTheme,
  saveTodos,
} from './utils/storage';

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export default function App() {
  const [tab, setTab] = useState<AppTab>('today');
  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedDay, setSelectedDay] = useState<number>(() => new Date().getDay() || 1);

  // Auth, Google Contacts in-memory token, & cloud sync state
  const [user, setUser] = useState<User | null>(null);
  const [googleAccessToken, setGoogleAccessToken] = useState<string | null>(() =>
    getGoogleAccessToken()
  );
  const [contactsOpen, setContactsOpen] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [profileReady, setProfileReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [fatalSyncError, setFatalSyncError] = useState<Error | null>(null);

  const [todos, setTodos] = useState<TodoItem[]>(() => loadTodos());
  const [reminders, setReminders] = useState<ReminderItem[]>(() => loadReminders());
  const [challenges, setChallenges] = useState<ChallengeItem[]>(() => loadChallenges());
  const [classSettings, setClassSettings] = useState<ClassReminderSettings>(() =>
    loadClassSettings()
  );
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [isDarkRendered, setIsDarkRendered] = useState(false);
  const [notificationStatus, setNotificationStatus] = useState<NotificationSupportStatus>(() =>
    getNotificationStatus()
  );
  const [activeAlerts, setActiveAlerts] = useState<ActiveAlert[]>([]);
  const [scheduledAlertsCount, setScheduledAlertsCount] = useState(0);
  const [dismissedResetMap, setDismissedResetMap] = useState<Record<string, string>>(() =>
    loadDismissedChallengeResets()
  );

  const firedClassAlertsRef = useRef<Record<string, string>>(loadFiredClassAlerts());
  const todosRef = useRef<TodoItem[]>(todos);
  const remindersRef = useRef<ReminderItem[]>(reminders);
  const challengesRef = useRef<ChallengeItem[]>(challenges);

  useEffect(() => {
    todosRef.current = todos;
  }, [todos]);

  useEffect(() => {
    remindersRef.current = reminders;
  }, [reminders]);

  useEffect(() => {
    challengesRef.current = challenges;
  }, [challenges]);

  const pwa = usePWAInstall();
  const isOnline = useOnlineStatus();

  const uid = user?.uid ?? null;
  const isCloudActive = Boolean(uid && profileReady);

  const handleSyncFailure = useCallback((err: unknown) => {
    const errorObj = err instanceof Error ? err : new Error(String(err));
    setFatalSyncError(errorObj);
  }, []);

  if (fatalSyncError) {
    throw fatalSyncError;
  }

  // Subscribe to Firebase Auth state
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      setAuthError(null);
      if (!nextUser) {
        setProfileReady(false);
        setGoogleAccessToken(null);
        setTodos(loadTodos());
        setReminders(loadReminders());
        setChallenges(loadChallenges());
        setClassSettings(loadClassSettings());
      }
    });
    return unsubscribe;
  }, []);

  // Ensure /users/{uid} profile exists before attaching subcollection listeners
  useEffect(() => {
    if (!authReady || !user) {
      setProfileReady(false);
      return;
    }

    let cancelled = false;
    setProfileReady(false);

    void ensureUserProfile(user, loadClassSettings())
      .then((syncedSettings) => {
        if (cancelled) return;
        setClassSettings(syncedSettings);
        setProfileReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        handleSyncFailure(err);
      });

    return () => {
      cancelled = true;
    };
  }, [authReady, user, handleSyncFailure]);

  // Attach live Firestore subscriptions when signed in and profile is ready
  useEffect(() => {
    if (!authReady || !uid || !profileReady) return;

    const unsubTodos = subscribeTodos(uid, setTodos, handleSyncFailure);
    const unsubReminders = subscribeReminders(uid, setReminders, handleSyncFailure);
    const unsubChallenges = subscribeChallenges(uid, setChallenges, handleSyncFailure);

    return () => {
      unsubTodos();
      unsubReminders();
      unsubChallenges();
    };
  }, [authReady, uid, profileReady, handleSyncFailure]);

  // Persist locally in localStorage ONLY in guest (signed-out) mode
  useEffect(() => {
    if (!authReady || uid) return;
    saveTodos(todos);
  }, [todos, authReady, uid]);

  useEffect(() => {
    if (!authReady || uid) return;
    saveReminders(reminders);
  }, [reminders, authReady, uid]);

  useEffect(() => {
    if (!authReady || uid) return;
    saveChallenges(challenges);
  }, [challenges, authReady, uid]);

  useEffect(() => {
    if (!authReady || uid) return;
    saveClassSettings(classSettings);
  }, [classSettings, authReady, uid]);

  // Apply light / dark / system theme cleanly with Tailwind v4 @custom-variant dark
  useEffect(() => {
    saveTheme(theme);
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.classList.toggle('dark', dark);
      setIsDarkRendered(dark);
    };

    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme(isDarkRendered ? 'light' : 'dark');
  };

  const handleSignIn = async (): Promise<boolean> => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      const { accessToken } = await signInWithGoogle();
      setGoogleAccessToken(accessToken);
      return true;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('Sign-in popup was blocked by your browser. Please allow popups and try again.');
      } else {
        setAuthError('Could not complete Google Sign-In. Please check your connection and try again.');
      }
      return false;
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthBusy(true);
    setAuthError(null);
    try {
      await signOutUser();
      setGoogleAccessToken(null);
    } catch {
      setAuthError('Could not sign out right now. Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleContactsTokenExpired = useCallback(() => {
    clearGoogleAccessToken();
    setGoogleAccessToken(null);
  }, []);

  const handleImportLocalToCloud = async () => {
    if (!uid || !profileReady) return;
    const localTodos = loadTodos();
    const localReminders = loadReminders();
    const localChallenges = loadChallenges();
    try {
      await importLocalDataToCloud(uid, localTodos, localReminders, localChallenges);
    } catch (err) {
      handleSyncFailure(err);
    }
  };

  const localGuestCount = useMemo(() => {
    if (!uid) return 0;
    return loadTodos().length + loadReminders().length + loadChallenges().length;
  }, [uid]);

  const cloudItemCount = todos.length + reminders.length + challenges.length;

  // Live clock tick every 10s + immediate refresh on resume
  useEffect(() => {
    const refreshClock = () => {
      setNow(new Date());
      void checkLocalNotificationPermission().then(setNotificationStatus);
    };

    refreshClock();
    const interval = window.setInterval(refreshClock, 10000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        refreshClock();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('focus', refreshClock);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('focus', refreshClock);
    };
  }, []);

  // Sync scheduled local notifications (tasks, reminders, challenges, classes + follow-ups)
  useEffect(() => {
    void syncLocalNotificationsSchedule(todos, reminders, challenges, classSettings, () => {
      setNow(new Date());
    }).then((scheduled) => {
      setScheduledAlertsCount(scheduled.length);
    });
  }, [todos, reminders, challenges, classSettings]);

  const pushInAppAlert = useCallback((alert: ActiveAlert) => {
    setActiveAlerts((prev) => {
      const withoutSame = prev.filter(
        (a) => !(a.source === alert.source && a.sourceId === alert.sourceId)
      );
      return [alert, ...withoutSame].slice(0, 4);
    });
  }, []);

  // Live offline reminder, task, challenge, and class notification loop
  useEffect(() => {
    const nowMs = now.getTime();
    const todayKey = getLocalDateKey(now);

    // 1. Standalone reminders (initial + repeat-until-done follow-ups)
    const dueReminders: Array<{ rem: ReminderItem; isFollowUp: boolean; nextCount: number }> = [];
    for (const r of reminders) {
      if (r.completed) continue;
      const dueMs = new Date(r.scheduledAt).getTime();
      if (Number.isNaN(dueMs) || dueMs > nowMs) continue;

      const notifiedMs = r.notifiedAt ? new Date(r.notifiedAt).getTime() : 0;
      if (notifiedMs < dueMs) {
        dueReminders.push({ rem: r, isFollowUp: false, nextCount: 1 });
      } else if (r.nagIntervalMinutes && r.nagIntervalMinutes > 0) {
        const intervalMs = r.nagIntervalMinutes * 60_000;
        if (nowMs - notifiedMs >= intervalMs) {
          dueReminders.push({
            rem: r,
            isFollowUp: true,
            nextCount: (r.nagCount || 1) + 1,
          });
        }
      }
    }

    if (dueReminders.length > 0) {
      const notifiedIso = new Date().toISOString();
      const updateMap = new Map(dueReminders.map((d) => [d.rem.id, d.nextCount]));

      setReminders((prev) =>
        prev.map((r) => {
          const nextCount = updateMap.get(r.id);
          if (nextCount === undefined) return r;
          return { ...r, notifiedAt: notifiedIso, nagCount: nextCount };
        })
      );

      for (const { rem, isFollowUp, nextCount } of dueReminders) {
        if (isCloudActive && uid) {
          void updateReminderDoc(uid, rem.id, {
            notifiedAt: notifiedIso,
            nagCount: nextCount,
          }).catch(handleSyncFailure);
        }

        const title = isFollowUp ? `Still pending: ${rem.title}` : rem.title;
        const body = isFollowUp
          ? `Not marked done yet (reminder #${nextCount}). Repeating every ${rem.nagIntervalMinutes}m until done.`
          : rem.notes ||
            `Scheduled for ${new Date(rem.scheduledAt).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })}`;

        void dispatchPushNotification(title, body, {
          tag: `reminder-${rem.id}-${nextCount}`,
          reminderId: rem.id,
          source: 'reminder',
          soundEnabled: classSettings.soundEnabled,
          vibrationEnabled: classSettings.vibrationEnabled,
        });
        pushInAppAlert({
          id: `rem-${rem.id}-${nowMs}`,
          source: 'reminder',
          sourceId: rem.id,
          title,
          body,
          firedAt: notifiedIso,
        });
      }
    }

    // 2. To-Do task reminders (initial + custom repeat-until-done follow-ups)
    const dueTodos: Array<{ todo: TodoItem; isFollowUp: boolean; nextCount: number }> = [];
    for (const t of todos) {
      if (t.done || !t.reminderAt) continue;
      const dueMs = new Date(t.reminderAt).getTime();
      if (Number.isNaN(dueMs) || dueMs > nowMs) continue;

      const notifiedMs = t.notifiedAt ? new Date(t.notifiedAt).getTime() : 0;
      if (notifiedMs < dueMs) {
        dueTodos.push({ todo: t, isFollowUp: false, nextCount: 1 });
      } else if (t.nagIntervalMinutes && t.nagIntervalMinutes > 0) {
        const intervalMs = t.nagIntervalMinutes * 60_000;
        if (nowMs - notifiedMs >= intervalMs) {
          dueTodos.push({
            todo: t,
            isFollowUp: true,
            nextCount: (t.nagCount || 1) + 1,
          });
        }
      }
    }

    if (dueTodos.length > 0) {
      const notifiedIso = new Date().toISOString();
      const updateMap = new Map(dueTodos.map((d) => [d.todo.id, d.nextCount]));

      setTodos((prev) =>
        prev.map((t) => {
          const nextCount = updateMap.get(t.id);
          if (nextCount === undefined) return t;
          return { ...t, notifiedAt: notifiedIso, nagCount: nextCount };
        })
      );

      for (const { todo, isFollowUp, nextCount } of dueTodos) {
        if (isCloudActive && uid) {
          void updateTodoDoc(uid, todo.id, {
            notifiedAt: notifiedIso,
            nagCount: nextCount,
          }).catch(handleSyncFailure);
        }

        const title = isFollowUp ? `Still not done: ${todo.text}` : todo.text;
        const body = isFollowUp
          ? `Follow-up #${nextCount} · Repeating every ${todo.nagIntervalMinutes}m until marked done.`
          : `To-Do due at ${new Date(todo.reminderAt!).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })}${todo.nagIntervalMinutes ? ` · Repeats every ${todo.nagIntervalMinutes}m if not done` : ''}`;

        void dispatchPushNotification(title, body, {
          tag: `todo-${todo.id}-${nextCount}`,
          reminderId: todo.id,
          source: 'todo',
          soundEnabled: classSettings.soundEnabled,
          vibrationEnabled: classSettings.vibrationEnabled,
        });
        pushInAppAlert({
          id: `todo-${todo.id}-${nowMs}`,
          source: 'todo',
          sourceId: todo.id,
          title,
          body,
          firedAt: notifiedIso,
        });
      }
    }

    // 3. Daily Challenges reminders (initial + custom repeat-until-done follow-ups)
    const dueChallenges: Array<{ ch: ChallengeItem; isFollowUp: boolean; nextCount: number }> = [];
    for (const ch of challenges) {
      const dueMs = getChallengeDueTimeForDate(ch, now);
      if (dueMs === null || dueMs > nowMs) continue;

      const notifiedToday = ch.notifiedDate === todayKey && ch.notifiedAt;
      const notifiedMs = notifiedToday ? new Date(ch.notifiedAt!).getTime() : 0;

      if (notifiedMs < dueMs) {
        dueChallenges.push({ ch, isFollowUp: false, nextCount: 1 });
      } else if (ch.nagIntervalMinutes && ch.nagIntervalMinutes > 0) {
        const intervalMs = ch.nagIntervalMinutes * 60_000;
        if (nowMs - notifiedMs >= intervalMs) {
          dueChallenges.push({
            ch,
            isFollowUp: true,
            nextCount: (notifiedToday ? ch.nagCount || 1 : 1) + 1,
          });
        }
      }
    }

    if (dueChallenges.length > 0) {
      const notifiedIso = new Date().toISOString();
      const updateMap = new Map(dueChallenges.map((d) => [d.ch.id, d.nextCount]));

      setChallenges((prev) =>
        prev.map((ch) => {
          const nextCount = updateMap.get(ch.id);
          if (nextCount === undefined) return ch;
          return {
            ...ch,
            notifiedDate: todayKey,
            notifiedAt: notifiedIso,
            nagCount: nextCount,
          };
        })
      );

      for (const { ch, isFollowUp, nextCount } of dueChallenges) {
        if (isCloudActive && uid) {
          void updateChallengeDoc(uid, ch.id, {
            notifiedDate: todayKey,
            notifiedAt: notifiedIso,
            nagCount: nextCount,
          }).catch(handleSyncFailure);
        }

        const title = isFollowUp ? `Challenge pending: ${ch.title}` : `Challenge: ${ch.title}`;
        const body = isFollowUp
          ? `Follow-up #${nextCount} · Not checked in today. Repeats every ${ch.nagIntervalMinutes}m until done.`
          : ch.notes || 'Time for today’s check-in!';

        void dispatchPushNotification(title, body, {
          tag: `challenge-${ch.id}-${todayKey}-${nextCount}`,
          reminderId: ch.id,
          source: 'challenge',
          soundEnabled: classSettings.soundEnabled,
          vibrationEnabled: classSettings.vibrationEnabled,
        });
        pushInAppAlert({
          id: `ch-${ch.id}-${nowMs}`,
          source: 'challenge',
          sourceId: ch.id,
          title,
          body,
          firedAt: notifiedIso,
        });
      }
    }

    // 4. Today's automatic class reminders
    if (classSettings.enabled) {
      const todayDay = now.getDay();
      const currentMins = now.getHours() * 60 + now.getMinutes();
      const todayBlocks = getDayBlocks(todayDay);
      let updatedFired = false;

      for (const block of todayBlocks) {
        if (classSettings.mutedKeys.includes(block.key)) continue;
        const startMins = toMinutes(block.start);
        const alertWindowStart = startMins - classSettings.leadMinutes;
        if (currentMins >= alertWindowStart && currentMins < startMins) {
          const fireKey = `${todayKey}:${block.key}`;
          if (!firedClassAlertsRef.current[fireKey]) {
            firedClassAlertsRef.current[fireKey] = new Date().toISOString();
            updatedFired = true;

            const minsLeft = Math.max(1, startMins - currentMins);
            const title = `${block.subject.name} starts in ${minsLeft}m`;
            const body = `${format12h(block.start)} – ${format12h(block.end)} · ${block.subject.room}`;

            void dispatchPushNotification(title, body, {
              tag: `class-${fireKey}`,
              reminderId: block.key,
              source: 'class',
              soundEnabled: classSettings.soundEnabled,
              vibrationEnabled: classSettings.vibrationEnabled,
            });
            pushInAppAlert({
              id: `class-${fireKey}`,
              source: 'class',
              sourceId: block.key,
              title,
              body,
              firedAt: new Date().toISOString(),
            });
          }
        }
      }

      if (updatedFired) {
        const pruned: Record<string, string> = {};
        for (const [k, v] of Object.entries(firedClassAlertsRef.current)) {
          if (k.startsWith(todayKey)) pruned[k] = v;
        }
        firedClassAlertsRef.current = pruned;
        saveFiredClassAlerts(pruned);
      }
    }
  }, [now, reminders, todos, challenges, classSettings, pushInAppAlert, isCloudActive, uid, handleSyncFailure]);

  const handleToggleTodo = useCallback(
    (id: string) => {
      const target = todosRef.current.find((t) => t.id === id);
      if (!target) return;

      const nextDone = !target.done;
      let nextTodo: TodoItem;
      let cloudPatch: Parameters<typeof updateTodoDoc>[2];

      if (nextDone && target.reminderAt && target.repeat && target.repeat !== 'none') {
        const nextIso = getNextRepeatIso(target.reminderAt, target.repeat);
        if (nextIso) {
          nextTodo = {
            ...target,
            done: false,
            reminderAt: nextIso,
            notifiedAt: undefined,
            nagCount: 0,
          };
          cloudPatch = {
            done: false,
            reminderAt: nextIso,
            notifiedAt: null,
            nagCount: 0,
          };
        } else {
          nextTodo = { ...target, done: nextDone };
          cloudPatch = { done: nextDone };
        }
      } else {
        nextTodo = { ...target, done: nextDone };
        cloudPatch = { done: nextDone };
      }

      setTodos((prev) => prev.map((t) => (t.id === id ? nextTodo : t)));
      setActiveAlerts((prev) => prev.filter((a) => !(a.source === 'todo' && a.sourceId === id)));

      if (isCloudActive && uid) {
        void updateTodoDoc(uid, id, cloudPatch).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  const handlePostponeReminderToIso = useCallback(
    (id: string, iso: string) => {
      setReminders((prev) =>
        prev.map((r) =>
          r.id === id
            ? {
                ...r,
                completed: false,
                scheduledAt: iso,
                notifiedAt: undefined,
                nagCount: 0,
              }
            : r
        )
      );
      setActiveAlerts((prev) =>
        prev.filter((a) => !(a.source === 'reminder' && a.sourceId === id))
      );

      if (isCloudActive && uid) {
        void updateReminderDoc(uid, id, {
          completed: false,
          scheduledAt: iso,
          notifiedAt: null,
          nagCount: 0,
        }).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  const handlePostponeReminder = useCallback(
    (id: string, minutes: number) => {
      const nextIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      handlePostponeReminderToIso(id, nextIso);
    },
    [handlePostponeReminderToIso]
  );

  const handlePostponeTodoToIso = useCallback(
    (id: string, iso: string) => {
      setTodos((prev) =>
        prev.map((t) =>
          t.id === id
            ? {
                ...t,
                done: false,
                reminderAt: iso,
                notifiedAt: undefined,
                nagCount: 0,
              }
            : t
        )
      );
      setActiveAlerts((prev) => prev.filter((a) => !(a.source === 'todo' && a.sourceId === id)));

      if (isCloudActive && uid) {
        void updateTodoDoc(uid, id, {
          done: false,
          reminderAt: iso,
          notifiedAt: null,
          nagCount: 0,
        }).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  const handlePostponeTodo = useCallback(
    (id: string, minutes: number) => {
      const nextIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      handlePostponeTodoToIso(id, nextIso);
    },
    [handlePostponeTodoToIso]
  );

  const handlePostponeChallengeToIso = useCallback(
    (id: string, iso: string) => {
      setChallenges((prev) =>
        prev.map((ch) =>
          ch.id === id
            ? {
                ...ch,
                postponedUntil: iso,
                notifiedAt: undefined,
                nagCount: 0,
              }
            : ch
        )
      );
      setActiveAlerts((prev) =>
        prev.filter((a) => !(a.source === 'challenge' && a.sourceId === id))
      );

      if (isCloudActive && uid) {
        void updateChallengeDoc(uid, id, {
          postponedUntil: iso,
          notifiedAt: null,
          nagCount: 0,
        }).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  const handlePostponeChallenge = useCallback(
    (id: string, minutes: number) => {
      const nextIso = new Date(Date.now() + minutes * 60 * 1000).toISOString();
      handlePostponeChallengeToIso(id, nextIso);
    },
    [handlePostponeChallengeToIso]
  );

  const handleToggleReminderComplete = useCallback(
    (id: string) => {
      const target = remindersRef.current.find((r) => r.id === id);
      if (!target) return;

      const nextCompleted = !target.completed;
      let nextReminder: ReminderItem;
      let cloudPatch: Parameters<typeof updateReminderDoc>[2];

      if (nextCompleted && target.repeat !== 'none') {
        const nextIso = getNextRepeatIso(target.scheduledAt, target.repeat);
        if (nextIso) {
          nextReminder = {
            ...target,
            completed: false,
            scheduledAt: nextIso,
            notifiedAt: undefined,
            nagCount: 0,
          };
          cloudPatch = {
            completed: false,
            scheduledAt: nextIso,
            notifiedAt: null,
            nagCount: 0,
          };
        } else {
          nextReminder = { ...target, completed: nextCompleted };
          cloudPatch = { completed: nextCompleted };
        }
      } else {
        nextReminder = { ...target, completed: nextCompleted };
        cloudPatch = { completed: nextCompleted };
      }

      setReminders((prev) => prev.map((r) => (r.id === id ? nextReminder : r)));
      setActiveAlerts((prev) =>
        prev.filter((a) => !(a.source === 'reminder' && a.sourceId === id))
      );

      if (isCloudActive && uid) {
        void updateReminderDoc(uid, id, cloudPatch).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  const handleToggleChallengeToday = useCallback(
    (id: string) => {
      const target = challengesRef.current.find((ch) => ch.id === id);
      if (!target) return;

      const todayKey = getLocalDateKey(new Date());
      const hasToday = target.completedDates.includes(todayKey);
      const nextDates = hasToday
        ? target.completedDates.filter((d) => d !== todayKey)
        : [...target.completedDates, todayKey].sort();
      const nextPostponed = hasToday ? target.postponedUntil : undefined;
      const nextBestStreak = Math.max(
        target.bestStreak ?? 0,
        computeLongestStreak(nextDates)
      );

      const hasSubtasks = Boolean(target.dailyTasks && target.dailyTasks.length > 0);
      const nextDoneIndices = hasSubtasks
        ? hasToday
          ? []
          : target.dailyTasks!.map((_, idx) => idx)
        : target.dailyTaskDoneIndices;
      const nextProgressDate = hasSubtasks ? todayKey : target.dailyTaskProgressDate;

      setChallenges((prev) =>
        prev.map((ch) =>
          ch.id === id
            ? {
                ...ch,
                completedDates: nextDates,
                bestStreak: nextBestStreak,
                postponedUntil: nextPostponed,
                ...(hasSubtasks
                  ? {
                      dailyTaskProgressDate: nextProgressDate,
                      dailyTaskDoneIndices: nextDoneIndices,
                    }
                  : {}),
              }
            : ch
        )
      );
      setActiveAlerts((prev) =>
        prev.filter((a) => !(a.source === 'challenge' && a.sourceId === id))
      );

      if (isCloudActive && uid) {
        void updateChallengeDoc(uid, id, {
          completedDates: nextDates,
          bestStreak: nextBestStreak,
          postponedUntil: nextPostponed ?? null,
          ...(hasSubtasks
            ? {
                dailyTaskProgressDate: nextProgressDate ?? null,
                dailyTaskDoneIndices: nextDoneIndices ?? [],
              }
            : {}),
        }).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  const handleToggleChallengeSubtask = useCallback(
    (id: string, taskIndex: number) => {
      const target = challengesRef.current.find((ch) => ch.id === id);
      if (!target || !target.dailyTasks || taskIndex < 0 || taskIndex >= target.dailyTasks.length) {
        return;
      }

      const todayKey = getLocalDateKey(new Date());
      const currentDone = getTodayDoneTaskIndices(target, todayKey);
      const exists = currentDone.includes(taskIndex);
      const nextDoneIndices = exists
        ? currentDone.filter((i) => i !== taskIndex)
        : [...currentDone, taskIndex].sort((a, b) => a - b);

      const allDone = nextDoneIndices.length === target.dailyTasks.length;
      const hasToday = target.completedDates.includes(todayKey);

      let nextDates = target.completedDates;
      if (allDone && !hasToday) {
        nextDates = [...target.completedDates, todayKey].sort();
      } else if (!allDone && hasToday) {
        nextDates = target.completedDates.filter((d) => d !== todayKey);
      }

      const nextBestStreak = Math.max(
        target.bestStreak ?? 0,
        computeLongestStreak(nextDates)
      );
      const nextPostponed = allDone ? undefined : target.postponedUntil;

      setChallenges((prev) =>
        prev.map((ch) =>
          ch.id === id
            ? {
                ...ch,
                completedDates: nextDates,
                bestStreak: nextBestStreak,
                postponedUntil: nextPostponed,
                dailyTaskProgressDate: todayKey,
                dailyTaskDoneIndices: nextDoneIndices,
              }
            : ch
        )
      );

      if (allDone) {
        setActiveAlerts((prev) =>
          prev.filter((a) => !(a.source === 'challenge' && a.sourceId === id))
        );
      }

      if (isCloudActive && uid) {
        void updateChallengeDoc(uid, id, {
          completedDates: nextDates,
          bestStreak: nextBestStreak,
          postponedUntil: nextPostponed ?? null,
          dailyTaskProgressDate: todayKey,
          dailyTaskDoneIndices: nextDoneIndices,
        }).catch(handleSyncFailure);
      }
    },
    [isCloudActive, uid, handleSyncFailure]
  );

  // Wire native iOS/Android Capacitor Local Notification actions + Service Worker messages
  useEffect(() => {
    let cleanupNative: (() => void) | undefined;
    void initLocalNotificationEngine({
      onAction: (action, source, sourceId) => {
        if (action === 'snooze') {
          if (source === 'todo') handlePostponeTodo(sourceId, 5);
          else if (source === 'reminder') handlePostponeReminder(sourceId, 5);
          else if (source === 'challenge') handlePostponeChallenge(sourceId, 5);
        } else if (action === 'done') {
          if (source === 'todo') handleToggleTodo(sourceId);
          else if (source === 'reminder') handleToggleReminderComplete(sourceId);
          else if (source === 'challenge') handleToggleChallengeToday(sourceId);
        }
      },
    }).then((fn) => {
      cleanupNative = fn;
    });

    if (!('serviceWorker' in navigator)) {
      return () => cleanupNative?.();
    }

    const handleMessage = (event: MessageEvent) => {
      const msg = event.data;
      if (!msg || msg.type !== 'NOTIFICATION_ACTION') return;
      if (msg.action === 'snooze' && msg.reminderId) {
        if (msg.source === 'todo') handlePostponeTodo(msg.reminderId, 5);
        else if (msg.source === 'reminder') handlePostponeReminder(msg.reminderId, 5);
        else if (msg.source === 'challenge') handlePostponeChallenge(msg.reminderId, 5);
      } else if (msg.action === 'done' && msg.reminderId) {
        if (msg.source === 'todo') handleToggleTodo(msg.reminderId);
        else if (msg.source === 'reminder') handleToggleReminderComplete(msg.reminderId);
        else if (msg.source === 'challenge') handleToggleChallengeToday(msg.reminderId);
      }
    };

    navigator.serviceWorker.addEventListener('message', handleMessage);
    return () => {
      cleanupNative?.();
      navigator.serviceWorker.removeEventListener('message', handleMessage);
    };
  }, [
    handlePostponeChallenge,
    handlePostponeReminder,
    handlePostponeTodo,
    handleToggleChallengeToday,
    handleToggleReminderComplete,
    handleToggleTodo,
  ]);

  const handleRequestNotifications = async () => {
    const status = await requestLocalNotificationPermission();
    setNotificationStatus(status);
    if (status === 'granted') {
      await dispatchPushNotification(
        'My Day alerts enabled',
        'Notifications, custom repeat-until-done alerts, and challenge reminders are active.',
        {
          tag: 'myday-welcome',
          soundEnabled: classSettings.soundEnabled,
          vibrationEnabled: classSettings.vibrationEnabled,
        }
      );
    }
  };

  const handleSendTestNotification = async () => {
    const title = 'My Day test alert';
    const body = 'Notifications and offline reminders are working on this device.';
    const sent = await dispatchPushNotification(title, body, {
      tag: 'myday-test',
      soundEnabled: classSettings.soundEnabled,
      vibrationEnabled: classSettings.vibrationEnabled,
    });
    if (!sent) {
      pushInAppAlert({
        id: `test-${Date.now()}`,
        source: 'reminder',
        sourceId: 'test',
        title,
        body: 'System notification permission is not granted yet, so this in-app alert was shown.',
        firedAt: new Date().toISOString(),
      });
    }
  };

  const handleScheduleDelayedTest = async () => {
    await scheduleBackgroundTestAlert(
      5,
      classSettings.soundEnabled,
      classSettings.vibrationEnabled
    );
  };

  const handleAddTodo = (
    text: string,
    reminderAt?: string,
    repeat: RepeatRule = 'none',
    nagIntervalMinutes = 0
  ) => {
    const nextItem: TodoItem = {
      id: makeId(),
      text: text.trim().slice(0, 300),
      done: false,
      createdAt: new Date().toISOString(),
      reminderAt,
      repeat,
      nagIntervalMinutes: reminderAt && nagIntervalMinutes > 0 ? nagIntervalMinutes : 0,
      nagCount: 0,
    };
    setTodos((prev) => [nextItem, ...prev]);

    if (isCloudActive && uid) {
      void createTodoDoc(uid, nextItem).catch(handleSyncFailure);
    }
  };

  const handleUpdateTodoReminder = (
    id: string,
    reminderAt?: string,
    repeat: RepeatRule = 'none',
    nagIntervalMinutes = 0
  ) => {
    const safeNag = reminderAt && nagIntervalMinutes > 0 ? nagIntervalMinutes : 0;
    setTodos((prev) =>
      prev.map((t) =>
        t.id === id
          ? {
              ...t,
              reminderAt,
              repeat,
              nagIntervalMinutes: safeNag,
              notifiedAt: undefined,
              nagCount: 0,
            }
          : t
      )
    );

    if (isCloudActive && uid) {
      void updateTodoDoc(uid, id, {
        reminderAt: reminderAt ?? null,
        repeat,
        nagIntervalMinutes: safeNag,
        notifiedAt: null,
        nagCount: 0,
      }).catch(handleSyncFailure);
    }
  };

  const handleDeleteTodo = (id: string) => {
    setTodos((prev) => prev.filter((t) => t.id !== id));
    setActiveAlerts((prev) => prev.filter((a) => !(a.source === 'todo' && a.sourceId === id)));

    if (isCloudActive && uid) {
      void deleteTodoDoc(uid, id).catch(handleSyncFailure);
    }
  };

  const handleClearCompletedTodos = () => {
    const completedIds = todosRef.current.filter((t) => t.done).map((t) => t.id);
    setTodos((prev) => prev.filter((t) => !t.done));

    if (isCloudActive && uid) {
      for (const id of completedIds) {
        void deleteTodoDoc(uid, id).catch(handleSyncFailure);
      }
    }
  };

  const handleAddReminder = (item: Omit<ReminderItem, 'id' | 'createdAt' | 'completed'>) => {
    const next: ReminderItem = {
      ...item,
      title: item.title.trim().slice(0, 200),
      notes: item.notes?.trim().slice(0, 500),
      id: makeId(),
      completed: false,
      nagCount: 0,
      createdAt: new Date().toISOString(),
    };
    setReminders((prev) => [next, ...prev]);

    if (isCloudActive && uid) {
      void createReminderDoc(uid, next).catch(handleSyncFailure);
    }
  };

  const handleDeleteReminder = (id: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== id));
    setActiveAlerts((prev) =>
      prev.filter((a) => !(a.source === 'reminder' && a.sourceId === id))
    );

    if (isCloudActive && uid) {
      void deleteReminderDoc(uid, id).catch(handleSyncFailure);
    }
  };

  const handleAddChallenge = (
    item: Omit<ChallengeItem, 'id' | 'completedDates' | 'createdAt'>
  ) => {
    const todayKey = getLocalDateKey(new Date());
    const next: ChallengeItem = {
      ...item,
      title: item.title.trim().slice(0, 160),
      notes: item.notes?.trim().slice(0, 400),
      startedDate: item.startedDate || todayKey,
      bestStreak: item.bestStreak ?? 0,
      id: makeId(),
      completedDates: [],
      nagCount: 0,
      createdAt: new Date().toISOString(),
    };
    setChallenges((prev) => [next, ...prev]);

    if (isCloudActive && uid) {
      void createChallengeDoc(uid, next).catch(handleSyncFailure);
    }
  };

  const handleResetChallenge = (id: string) => {
    const todayKey = getLocalDateKey(new Date());
    setChallenges((prev) =>
      prev.map((ch) =>
        ch.id === id
          ? {
              ...ch,
              completedDates: [],
              startedDate: todayKey,
              bestStreak: 0,
              dailyTaskProgressDate: undefined,
              dailyTaskDoneIndices: [],
              postponedUntil: undefined,
              notifiedDate: undefined,
              notifiedAt: undefined,
              nagCount: 0,
            }
          : ch
      )
    );

    if (isCloudActive && uid) {
      void updateChallengeDoc(uid, id, {
        completedDates: [],
        startedDate: todayKey,
        bestStreak: 0,
        dailyTaskProgressDate: null,
        dailyTaskDoneIndices: [],
        postponedUntil: null,
        notifiedDate: null,
        notifiedAt: null,
        nagCount: 0,
      }).catch(handleSyncFailure);
    }
  };

  const handleDeleteChallenge = (id: string) => {
    setChallenges((prev) => prev.filter((ch) => ch.id !== id));
    setActiveAlerts((prev) =>
      prev.filter((a) => !(a.source === 'challenge' && a.sourceId === id))
    );

    if (isCloudActive && uid) {
      void deleteChallengeDoc(uid, id).catch(handleSyncFailure);
    }
  };

  const handleToggleClassMute = (blockKey: string) => {
    setClassSettings((prev) => {
      const exists = prev.mutedKeys.includes(blockKey);
      const next: ClassReminderSettings = {
        ...prev,
        mutedKeys: exists
          ? prev.mutedKeys.filter((k) => k !== blockKey)
          : [...prev.mutedKeys, blockKey].slice(0, 50),
      };
      if (isCloudActive && uid) {
        void saveUserClassSettings(uid, next).catch(handleSyncFailure);
      }
      return next;
    });
  };

  const handleAlertPostpone = (alert: ActiveAlert, minutes: number) => {
    if (alert.source === 'todo') handlePostponeTodo(alert.sourceId, minutes);
    else if (alert.source === 'reminder') handlePostponeReminder(alert.sourceId, minutes);
    else if (alert.source === 'challenge') handlePostponeChallenge(alert.sourceId, minutes);
    setActiveAlerts((prev) => prev.filter((a) => a.id !== alert.id));
  };

  const handleAlertComplete = (alert: ActiveAlert) => {
    if (alert.source === 'todo') handleToggleTodo(alert.sourceId);
    else if (alert.source === 'reminder') handleToggleReminderComplete(alert.sourceId);
    else if (alert.source === 'challenge') handleToggleChallengeToday(alert.sourceId);
    setActiveAlerts((prev) => prev.filter((a) => a.id !== alert.id));
  };

  const handleAlertDismiss = (alertId: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== alertId));
  };

  const todayDateKey = getLocalDateKey(now);

  const missedChallengeNotices = useMemo<MissedChallengeNotice[]>(() => {
    const notices: MissedChallengeNotice[] = [];
    for (const ch of challenges) {
      if (dismissedResetMap[ch.id] === todayDateKey) continue;
      const stats = getChallengeStats(ch, now);
      if (stats.wasResetByMiss) {
        notices.push({ ch, stats });
      }
    }
    return notices;
  }, [challenges, dismissedResetMap, now, todayDateKey]);

  const handleDismissResetNotice = useCallback(
    (challengeId: string) => {
      const todayKey = getLocalDateKey(new Date());
      setDismissedResetMap((prev) => {
        const next: Record<string, string> = {};
        for (const [k, v] of Object.entries(prev)) {
          if (v === todayKey) next[k] = v;
        }
        next[challengeId] = todayKey;
        saveDismissedChallengeResets(next);
        return next;
      });
    },
    []
  );

  const handleDismissAllResetNotices = useCallback(() => {
    const todayKey = getLocalDateKey(new Date());
    setDismissedResetMap((prev) => {
      const next: Record<string, string> = {};
      for (const [k, v] of Object.entries(prev)) {
        if (v === todayKey) next[k] = v;
      }
      for (const item of missedChallengeNotices) {
        next[item.ch.id] = todayKey;
      }
      saveDismissedChallengeResets(next);
      return next;
    });
  }, [missedChallengeNotices]);

  const dueReminderCount = useMemo(
    () =>
      reminders.filter((r) => !r.completed && new Date(r.scheduledAt).getTime() <= now.getTime())
        .length,
    [reminders, now]
  );

  const navItems: Array<{ id: AppTab; label: string; icon: typeof CalendarDays }> = [
    { id: 'today', label: 'Today', icon: CalendarDays },
    { id: 'todo', label: 'To-Do', icon: CheckSquare },
    { id: 'reminders', label: 'Reminders', icon: Bell },
    { id: 'challenges', label: 'Challenges', icon: Trophy },
  ];

  const handleSwitchTab = (next: AppTab) => {
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  return (
    <div className="min-h-dvh flex flex-col bg-[#F7F6F3] dark:bg-[#141413] text-[#1D1C1A] dark:text-[#F1EFEA]">
      <AlertBanner
        alerts={activeAlerts}
        isOnline={isOnline}
        updateAvailable={pwa.updateAvailable}
        onPostpone={handleAlertPostpone}
        onComplete={handleAlertComplete}
        onDismiss={handleAlertDismiss}
        onApplyUpdate={pwa.applyUpdate}
      />

      {/* Desktop 3-Zone Top Bar */}
      <header className="hidden lg:block sticky top-0 z-30 border-b border-stone-200 dark:border-stone-800 bg-[#F7F6F3]/90 dark:bg-[#141413]/90 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-6 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleSwitchTab('today')}
            className="font-display text-lg font-extrabold tracking-tight text-[#1D1C1A] dark:text-[#F1EFEA] whitespace-nowrap shrink-0"
          >
            My Day
          </button>

          <nav aria-label="Main navigation" className="flex items-center gap-7">
            {navItems.map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSwitchTab(item.id)}
                  className={`py-2 text-sm font-medium transition whitespace-nowrap shrink-0 border-b-2 ${
                    active
                      ? 'border-[#2563EB] text-[#1D1C1A] dark:text-[#F1EFEA] font-semibold'
                      : 'border-transparent text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]'
                  }`}
                >
                  {item.label}
                  {item.id === 'reminders' && dueReminderCount > 0 ? ` (${dueReminderCount})` : ''}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setContactsOpen(true)}
              aria-label="Open Google Contacts"
              className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 py-2 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition whitespace-nowrap shrink-0"
            >
              <Users className="h-4 w-4 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
              <span>Contacts</span>
            </button>
            <AuthMenu
              user={user}
              authReady={authReady}
              authBusy={authBusy}
              authError={authError}
              localGuestCount={localGuestCount}
              cloudItemCount={cloudItemCount}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onImportLocal={handleImportLocalToCloud}
              onOpenContacts={() => setContactsOpen(true)}
            />
            {!pwa.isInstalled && (
              <PWAInstallButton
                isInstallable={pwa.isInstallable}
                isInstalled={pwa.isInstalled}
                isIOS={pwa.isIOS}
                isAndroid={pwa.isAndroid}
                onInstall={pwa.install}
                variant="primary"
              />
            )}
          </div>
        </div>
      </header>

      {/* Mobile Non-Sticky Compact Top Strip */}
      <div className="lg:hidden px-4 pt-4 pb-1 flex items-center justify-between gap-2">
        <span className="font-display text-base font-extrabold tracking-tight text-[#1D1C1A] dark:text-[#F1EFEA] whitespace-nowrap">
          My Day
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={isDarkRendered ? 'Switch to light theme' : 'Switch to dark theme'}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] text-[#57554F] dark:text-[#C4C1B8]"
          >
            {isDarkRendered ? (
              <Sun className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setContactsOpen(true)}
            aria-label="Open Google Contacts"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] text-[#2563EB] dark:text-[#78A6FF]"
          >
            <Users className="h-4 w-4" aria-hidden="true" />
          </button>
          <AuthMenu
            user={user}
            authReady={authReady}
            authBusy={authBusy}
            authError={authError}
            localGuestCount={localGuestCount}
            cloudItemCount={cloudItemCount}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onImportLocal={handleImportLocalToCloud}
            onOpenContacts={() => setContactsOpen(true)}
            compact
          />
          {!pwa.isInstalled && (
            <PWAInstallButton
              isInstallable={pwa.isInstallable}
              isInstalled={pwa.isInstalled}
              isIOS={pwa.isIOS}
              isAndroid={pwa.isAndroid}
              onInstall={pwa.install}
              variant="compact"
            />
          )}
        </div>
      </div>

      {/* Main Content Workspace */}
      <main className="flex-1 mx-auto w-full max-w-6xl px-4 sm:px-6 pt-4 lg:pt-8 pb-28 lg:pb-12">
        {(tab === 'today' || tab === 'challenges') && missedChallengeNotices.length > 0 && (
          <ChallengeResetBanner
            items={missedChallengeNotices}
            onStartDayOne={handleToggleChallengeToday}
            onDismissOne={handleDismissResetNotice}
            onDismissAll={handleDismissAllResetNotices}
          />
        )}

        {tab === 'today' && (
          <TodayView
            now={now}
            selectedDay={selectedDay}
            onSelectDay={setSelectedDay}
            classSettings={classSettings}
            onToggleClassMute={handleToggleClassMute}
            todos={todos}
            reminders={reminders}
            challenges={challenges}
            onToggleTodo={handleToggleTodo}
            onToggleChallengeToday={handleToggleChallengeToday}
            onNavigate={handleSwitchTab}
          />
        )}

        {tab === 'todo' && (
          <TodoView
            now={now}
            todos={todos}
            onAddTodo={handleAddTodo}
            onToggleTodo={handleToggleTodo}
            onDeleteTodo={handleDeleteTodo}
            onPostponeTodo={handlePostponeTodo}
            onPostponeTodoToIso={handlePostponeTodoToIso}
            onUpdateTodoReminder={handleUpdateTodoReminder}
            onClearCompleted={handleClearCompletedTodos}
          />
        )}

        {tab === 'reminders' && (
          <RemindersView
            now={now}
            reminders={reminders}
            notificationStatus={notificationStatus}
            scheduledAlertsCount={scheduledAlertsCount}
            onRequestNotifications={handleRequestNotifications}
            onSendTestNotification={handleSendTestNotification}
            onScheduleDelayedTest={handleScheduleDelayedTest}
            onAddReminder={handleAddReminder}
            onToggleComplete={handleToggleReminderComplete}
            onPostponeReminder={handlePostponeReminder}
            onPostponeReminderToIso={handlePostponeReminderToIso}
            onDeleteReminder={handleDeleteReminder}
          />
        )}

        {tab === 'challenges' && (
          <ChallengesView
            now={now}
            challenges={challenges}
            notificationStatus={notificationStatus}
            dismissedResetMap={dismissedResetMap}
            onDismissResetNotice={handleDismissResetNotice}
            onRequestNotifications={handleRequestNotifications}
            onAddChallenge={handleAddChallenge}
            onToggleToday={handleToggleChallengeToday}
            onToggleSubtask={handleToggleChallengeSubtask}
            onPostponeChallenge={handlePostponeChallenge}
            onPostponeChallengeToIso={handlePostponeChallengeToIso}
            onResetChallenge={handleResetChallenge}
            onDeleteChallenge={handleDeleteChallenge}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 border-t border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-[#1A1A18]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-4 h-16 max-w-lg mx-auto px-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSwitchTab(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-xl transition ${
                  active
                    ? 'text-[#2563EB] dark:text-[#78A6FF]'
                    : 'text-[#6B6962] dark:text-[#9A978E]'
                }`}
              >
                <span className="relative">
                  <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                  {item.id === 'reminders' && dueReminderCount > 0 && (
                    <span className="sr-only">{dueReminderCount} due reminders</span>
                  )}
                </span>
                <span
                  className={`text-[11px] leading-none tracking-tight whitespace-nowrap ${
                    active ? 'font-bold' : 'font-medium'
                  }`}
                >
                  {item.label}
                  {item.id === 'reminders' && dueReminderCount > 0 ? ` (${dueReminderCount})` : ''}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <ContactsDrawer
        open={contactsOpen}
        onClose={() => setContactsOpen(false)}
        accessToken={googleAccessToken}
        authBusy={authBusy}
        onConnectGoogle={handleSignIn}
        onTokenExpired={handleContactsTokenExpired}
        onCreateContactReminder={handleAddReminder}
      />
    </div>
  );
}
