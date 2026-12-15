import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellOff,
  BellRing,
  Calendar,
  Check,
  Clock,
  Flame,
  ListChecks,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { format12h } from '../data/timetable';
import type { ChallengeCategory, ChallengeItem, ChallengeType } from '../types';
import {
  getChallengeStats,
  getEffectiveChallengeCategory,
  getEffectiveChallengeType,
  getLocalDateKey,
  getTodayDoneTaskIndices,
  isChallengeNotificationEnabled,
} from '../utils/challengeStreaks';
import {
  formatReminderDateTime,
  type NotificationSupportStatus,
} from '../utils/notifications';
import { ChallengeCalendarGrid } from './ChallengeCalendarGrid';
import { NagIntervalControl } from './NagIntervalControl';
import { PostponePanel } from './PostponeControl';

export { getLocalDateKey };

interface ChallengesViewProps {
  now: Date;
  challenges: ChallengeItem[];
  notificationStatus: NotificationSupportStatus;
  dismissedResetMap: Record<string, string>;
  onDismissResetNotice: (challengeId: string) => void;
  onRequestNotifications: () => Promise<void>;
  onAddChallenge: (
    item: Omit<ChallengeItem, 'id' | 'completedDates' | 'createdAt'>
  ) => void;
  onToggleToday: (id: string) => void;
  onToggleSubtask: (challengeId: string, taskIndex: number) => void;
  onPostponeChallenge: (id: string, minutes: number) => void;
  onPostponeChallengeToIso: (id: string, iso: string) => void;
  onResetChallenge: (id: string) => void;
  onDeleteChallenge: (id: string) => void;
}

const TARGET_DAY_PRESETS = [7, 14, 21, 30] as const;
const SESSION_DURATION_PRESETS = [0, 15, 30, 45, 60] as const;

const CATEGORY_OPTIONS: Array<{ id: ChallengeCategory; label: string }> = [
  { id: 'study', label: 'Study' },
  { id: 'habit', label: 'Habit' },
  { id: 'fitness', label: 'Fitness' },
  { id: 'personal', label: 'Personal' },
];

const CHALLENGE_MODE_OPTIONS: Array<{
  id: ChallengeType;
  label: string;
  hint: string;
}> = [
  { id: 'anytime', label: 'Anytime', hint: 'Come check in once anytime today — no clock needed' },
  { id: 'scheduled', label: 'Timed', hint: 'Note your preferred daily time & session length' },
  { id: 'checklist', label: 'Daily Tasks', hint: 'Finish a mini daily checklist to earn the day' },
];

const CATEGORY_LABEL_MAP: Record<ChallengeCategory, string> = {
  study: 'Study',
  habit: 'Habit',
  fitness: 'Fitness',
  personal: 'Personal',
};

const STARTER_CHALLENGES: Array<
  Omit<ChallengeItem, 'id' | 'completedDates' | 'createdAt'> & { previewMeta: string }
> = [
  {
    title: 'Study Maths',
    challengeType: 'scheduled',
    category: 'study',
    targetDays: 0,
    reminderTime: '19:00',
    notificationsEnabled: false,
    durationMinutes: 45,
    nagIntervalMinutes: 0,
    notes: 'Practice problems & formulas every evening',
    previewMeta: 'Timed · 7:00 PM (45m) · Ongoing · Silent',
  },
  {
    title: 'Evening Study Routine',
    challengeType: 'checklist',
    category: 'study',
    targetDays: 0,
    notificationsEnabled: false,
    dailyTasks: [
      'Review today’s lecture notes',
      'Solve 3 practice questions',
      'Prepare tomorrow’s subjects',
    ],
    nagIntervalMinutes: 0,
    notes: 'Check off all 3 tasks to earn your daily streak',
    previewMeta: 'Daily Tasks · 3 sub-tasks · Ongoing · Silent',
  },
  {
    title: 'Read 10 Pages Daily',
    challengeType: 'anytime',
    category: 'habit',
    targetDays: 0,
    notificationsEnabled: false,
    nagIntervalMinutes: 0,
    notes: 'Complete anytime before bed — no fixed clock required',
    previewMeta: 'Anytime · Ongoing · Silent',
  },
];

function getLast7Days(today: Date): Array<{ key: string; label: string }> {
  const days: Array<{ key: string; label: string }> = [];
  for (let offset = 6; offset >= 0; offset--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    days.push({
      key: getLocalDateKey(d),
      label: d.toLocaleDateString([], { weekday: 'narrow' }),
    });
  }
  return days;
}

export const ChallengesView: React.FC<ChallengesViewProps> = ({
  now,
  challenges,
  notificationStatus,
  dismissedResetMap,
  onDismissResetNotice,
  onRequestNotifications,
  onAddChallenge,
  onToggleToday,
  onToggleSubtask,
  onPostponeChallenge,
  onPostponeChallengeToIso,
  onResetChallenge,
  onDeleteChallenge,
}) => {
  // Defaults: Anytime, Ongoing (targetDays = 0), and Silent (notificationsEnabled = false)
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [challengeType, setChallengeType] = useState<ChallengeType>('anytime');
  const [category, setCategory] = useState<ChallengeCategory>('study');
  const [targetDays, setTargetDays] = useState<number>(0);
  const [durationMinutes, setDurationMinutes] = useState<number>(45);
  const [enableNotifications, setEnableNotifications] = useState<boolean>(false);
  const [reminderTime, setReminderTime] = useState<string>('19:00');
  const [nagEnabled, setNagEnabled] = useState<boolean>(false);
  const [nagMinutes, setNagMinutes] = useState<number>(5);
  const [dailyTasks, setDailyTasks] = useState<string[]>([
    'Review today’s notes',
    'Practice 3 problems',
  ]);
  const [draftSubtask, setDraftSubtask] = useState('');
  const [formError, setFormError] = useState('');

  const [categoryFilter, setCategoryFilter] = useState<'all' | ChallengeCategory>('all');
  const [postponeOpenId, setPostponeOpenId] = useState<string | null>(null);
  const [expandedCalendarId, setExpandedCalendarId] = useState<string | null>(null);

  const todayKey = getLocalDateKey(now);
  const last7 = useMemo(() => getLast7Days(now), [now]);

  const challengeStatsList = useMemo(
    () =>
      challenges.map((ch) => ({
        ch,
        stats: getChallengeStats(ch, now),
        effectiveType: getEffectiveChallengeType(ch),
        effectiveCategory: getEffectiveChallengeCategory(ch),
        notifyOn: isChallengeNotificationEnabled(ch),
      })),
    [challenges, now]
  );

  const anyNotifiedChallenge = useMemo(
    () => challengeStatsList.some((item) => item.notifyOn),
    [challengeStatsList]
  );

  const summary = useMemo(() => {
    let completedToday = 0;
    let activeStreaks = 0;
    let topBestStreak = 0;
    for (const item of challengeStatsList) {
      if (item.stats.doneToday) completedToday++;
      if (item.stats.currentStreak > 0) activeStreaks++;
      if (item.stats.bestStreak > topBestStreak) topBestStreak = item.stats.bestStreak;
    }
    return { completedToday, activeStreaks, topBestStreak };
  }, [challengeStatsList]);

  const filteredChallenges = useMemo(() => {
    if (categoryFilter === 'all') return challengeStatsList;
    return challengeStatsList.filter((item) => item.effectiveCategory === categoryFilter);
  }, [challengeStatsList, categoryFilter]);

  const handleModeChange = (nextMode: ChallengeType) => {
    setChallengeType(nextMode);
    setFormError('');
  };

  const handleAddSubtask = () => {
    const clean = draftSubtask.trim();
    if (!clean || dailyTasks.length >= 8) return;
    setDailyTasks((prev) => [...prev, clean.slice(0, 120)]);
    setDraftSubtask('');
    setFormError('');
  };

  const handleRemoveSubtask = (index: number) => {
    setDailyTasks((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Enter a challenge name.');
      return;
    }

    const cleanedTasks =
      challengeType === 'checklist'
        ? dailyTasks.map((t) => t.trim()).filter(Boolean).slice(0, 8)
        : undefined;

    if (challengeType === 'checklist' && (!cleanedTasks || cleanedTasks.length === 0)) {
      setFormError('Add at least one daily task for a checklist challenge.');
      return;
    }

    const hasTime = challengeType === 'scheduled' || enableNotifications;

    onAddChallenge({
      title: trimmed,
      notes: notes.trim() || undefined,
      challengeType,
      category,
      startedDate: todayKey,
      targetDays: Math.max(0, Math.min(365, targetDays)),
      bestStreak: 0,
      reminderTime: hasTime ? reminderTime : undefined,
      notificationsEnabled: enableNotifications,
      durationMinutes:
        challengeType === 'scheduled' && durationMinutes > 0 ? durationMinutes : undefined,
      dailyTasks: cleanedTasks,
      nagIntervalMinutes: enableNotifications && nagEnabled ? nagMinutes : 0,
    });

    setTitle('');
    setNotes('');
    setDraftSubtask('');
    setFormError('');
  };

  const handleQuickAddStarter = (starter: (typeof STARTER_CHALLENGES)[number]) => {
    const { previewMeta: _meta, ...payload } = starter;
    onAddChallenge({
      ...payload,
      startedDate: todayKey,
      bestStreak: 0,
    });
  };

  const selectedModeMeta =
    CHALLENGE_MODE_OPTIONS.find((m) => m.id === challengeType) ?? CHALLENGE_MODE_OPTIONS[0];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Create Challenge Column */}
      <div className="lg:col-span-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1C1A] dark:text-[#F1EFEA]">
            Challenges
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6962] dark:text-[#A3A096] tabular-nums">
            {challenges.length > 0
              ? `${summary.completedToday} of ${challenges.length} checked in today · Miss a day and streak auto-resets to Day 0.`
              : 'Personal daily streaks — silent by default, ongoing or target-based, tracking Day 1, Day 2, Day 3.'}
          </p>
        </div>

        {/* Summary Metrics Strip */}
        {challenges.length > 0 && (
          <div className="mt-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-4 grid grid-cols-3 gap-3">
            <div>
              <div className="font-mono-num text-xl font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {summary.completedToday}/{challenges.length}
              </div>
              <div className="text-xs text-[#6B6962] dark:text-[#A3A096]">Done today</div>
            </div>
            <div>
              <div className="font-mono-num text-xl font-bold text-[#2563EB] dark:text-[#78A6FF]">
                {summary.activeStreaks}
              </div>
              <div className="text-xs text-[#6B6962] dark:text-[#A3A096]">Active streaks</div>
            </div>
            <div>
              <div className="font-mono-num text-xl font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {summary.topBestStreak}d
              </div>
              <div className="text-xs text-[#6B6962] dark:text-[#A3A096]">Best streak</div>
            </div>
          </div>
        )}

        {/* Only prompt for notification permission if user opted into notifications on a challenge */}
        {notificationStatus === 'default' && anyNotifiedChallenge && (
          <div className="mt-4 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                <BellRing className="h-4 w-4 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
                <span>Enable opted-in alerts</span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B6962] dark:text-[#A3A096]">
                Allow notifications for the challenges where you turned alerts on.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestNotifications}
              className="min-h-[44px] rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap shrink-0"
            >
              Enable
            </button>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
            Start a challenge
          </h2>

          {/* Challenge Name */}
          <div>
            <label
              htmlFor="ch-title"
              className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096]"
            >
              Challenge goal
            </label>
            <input
              id="ch-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormError('');
              }}
              placeholder="e.g., Study Maths, Workout, Read 10 pages"
              maxLength={140}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82]"
            />
          </div>

          {/* Challenge Type Segmented Selector */}
          <div>
            <span className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096] mb-1.5">
              Challenge type
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-[#F7F6F3] dark:bg-[#141413] border border-stone-200 dark:border-stone-800">
              {CHALLENGE_MODE_OPTIONS.map((mode) => {
                const active = challengeType === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => handleModeChange(mode.id)}
                    className={`min-h-[40px] rounded-lg px-2 text-xs font-semibold transition whitespace-nowrap ${
                      active
                        ? 'bg-[#2563EB] text-white'
                        : 'text-[#57554F] dark:text-[#C4C1B8] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px] text-[#6B6962] dark:text-[#A3A096]">
              {selectedModeMeta.hint}
            </p>
          </div>

          {/* Category Selector */}
          <div>
            <span className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096] mb-1.5">
              Category
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {CATEGORY_OPTIONS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategory(cat.id)}
                  className={`min-h-[38px] rounded-lg text-xs font-semibold transition ${
                    category === cat.id
                      ? 'bg-[#1D1C1A] dark:bg-[#F1EFEA] text-white dark:text-[#141413]'
                      : 'border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] text-[#57554F] dark:text-[#C4C1B8]'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Target Days (Ongoing default + optional targets) */}
          <div>
            <span className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096] mb-1.5">
              Target days
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTargetDays(0)}
                className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  targetDays === 0
                    ? 'bg-[#2563EB] text-white'
                    : 'border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] text-[#57554F] dark:text-[#C4C1B8]'
                }`}
              >
                Ongoing
              </button>
              {TARGET_DAY_PRESETS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setTargetDays(days)}
                  className={`min-h-[38px] px-3 rounded-lg text-xs font-semibold tabular-nums transition ${
                    targetDays === days
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] text-[#57554F] dark:text-[#C4C1B8]'
                  }`}
                >
                  {days}d
                </button>
              ))}
              <div className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-2 min-h-[38px]">
                <span className="text-[11px] text-[#6B6962] dark:text-[#A3A096]">Custom</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={targetDays === 0 ? '' : targetDays}
                  placeholder="—"
                  onChange={(e) => {
                    const val = parseInt(e.target.value, 10);
                    if (Number.isNaN(val) || val <= 0) {
                      setTargetDays(0);
                    } else {
                      setTargetDays(Math.min(365, val));
                    }
                  }}
                  aria-label="Custom target days"
                  className="w-11 bg-transparent text-xs font-semibold tabular-nums text-center text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82] focus:outline-none"
                />
                <span className="text-[11px] text-[#6B6962] dark:text-[#A3A096]">days</span>
              </div>
            </div>
            <p className="mt-1.5 text-[11px] text-[#6B6962] dark:text-[#A3A096]">
              {targetDays === 0
                ? 'Ongoing streak — keeps counting Day 1, Day 2, Day 3 with no end limit.'
                : `Fixed goal — tracks progress toward ${targetDays} completed days.`}
            </p>
          </div>

          {/* Daily Checklist Tasks Editor (only in checklist mode) */}
          {challengeType === 'checklist' && (
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#6B6962] dark:text-[#A3A096]">
                  Daily sub-tasks ({dailyTasks.length}/8)
                </span>
                <span className="text-[11px] text-[#8E8B82]">
                  Complete all to earn today’s day
                </span>
              </div>

              {dailyTasks.length > 0 && (
                <ul className="space-y-1.5">
                  {dailyTasks.map((task, idx) => (
                    <li
                      key={`${task}-${idx}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 py-2 text-xs text-[#1D1C1A] dark:text-[#F1EFEA]"
                    >
                      <span className="truncate">{task}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveSubtask(idx)}
                        aria-label={`Remove sub-task "${task}"`}
                        className="min-h-[32px] min-w-[32px] -mr-1 flex items-center justify-center rounded-lg text-[#8E8B82] hover:text-[#C4402F] dark:hover:text-[#FF7B6B] transition shrink-0"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {dailyTasks.length < 8 && (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draftSubtask}
                    onChange={(e) => setDraftSubtask(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddSubtask();
                      }
                    }}
                    placeholder="Add a daily sub-task..."
                    maxLength={120}
                    className="flex-1 min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-xs sm:text-sm text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82]"
                  />
                  <button
                    type="button"
                    onClick={handleAddSubtask}
                    disabled={!draftSubtask.trim()}
                    className="min-h-[44px] px-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] disabled:opacity-40 transition whitespace-nowrap"
                  >
                    Add
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Timed mode preferred schedule (silent by default) */}
          {challengeType === 'scheduled' && (
            <div className="space-y-3 pt-1">
              <label className="block">
                <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                  Daily personal time
                </span>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                />
              </label>

              <div>
                <span className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096] mb-1.5">
                  Session duration (optional)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SESSION_DURATION_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setDurationMinutes(mins)}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold tabular-nums transition ${
                        durationMinutes === mins
                          ? 'bg-[#2563EB] text-white'
                          : 'border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] text-[#57554F] dark:text-[#C4C1B8]'
                      }`}
                    >
                      {mins === 0 ? 'None' : `${mins}m`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Opt-in notification toggle (OFF by default across ALL modes) */}
          <div className="space-y-3 pt-1 border-t border-stone-100 dark:border-stone-800/80">
            <label className="flex items-start justify-between gap-3 pt-2 cursor-pointer">
              <div className="min-w-0">
                <span className="block text-xs sm:text-sm font-medium text-[#1D1C1A] dark:text-[#F1EFEA]">
                  Notify me daily (optional)
                </span>
                <span className="block text-[11px] text-[#6B6962] dark:text-[#A3A096]">
                  Off by default — no alerts or calling; check in on your own.
                </span>
              </div>
              <input
                type="checkbox"
                checked={enableNotifications}
                onChange={(e) => setEnableNotifications(e.target.checked)}
                className="h-4 w-4 mt-1 accent-[#2563EB] shrink-0"
              />
            </label>

            {enableNotifications && (
              <>
                {challengeType !== 'scheduled' && (
                  <label className="block">
                    <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                      Notification time
                    </span>
                    <input
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                    />
                  </label>
                )}

                <NagIntervalControl
                  enabled={nagEnabled}
                  minutes={nagMinutes}
                  onChangeEnabled={setNagEnabled}
                  onChangeMinutes={setNagMinutes}
                  label="If not checked in today, notify again every"
                />
              </>
            )}
          </div>

          {/* Notes */}
          <div>
            <label
              htmlFor="ch-notes"
              className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096]"
            >
              Notes (optional)
            </label>
            <input
              id="ch-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Rules, chapter goal, or daily minimum..."
              maxLength={180}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82]"
            />
          </div>

          {formError && (
            <p className="text-xs font-medium text-[#C4402F] dark:text-[#FF7B6B]">{formError}</p>
          )}

          <button
            type="submit"
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 text-sm font-semibold text-white hover:bg-[#1D4ED8] active:scale-[0.99] transition"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Create challenge</span>
          </button>
        </form>
      </div>

      {/* Active Challenges Column */}
      <div className="lg:col-span-7 space-y-4">
        {challenges.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-6 space-y-5">
            <div className="text-center py-2">
              <Trophy className="h-6 w-6 mx-auto text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
              <h2 className="mt-2.5 text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                Start your Day 1 streak
              </h2>
              <p className="mt-1 text-xs text-[#6B6962] dark:text-[#A3A096]">
                All starters are ongoing and silent — come back each day to climb Day 1, Day 2, Day 3.
              </p>
            </div>

            <div className="space-y-2.5">
              {STARTER_CHALLENGES.map((preset) => (
                <div
                  key={preset.title}
                  className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#141413] p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                      {preset.title}
                    </div>
                    <div className="mt-0.5 text-xs text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                      {preset.previewMeta}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickAddStarter(preset)}
                    className="min-h-[44px] rounded-xl bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap shrink-0"
                  >
                    Start
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <>
            {/* Category Filter Bar */}
            <div
              role="group"
              aria-label="Filter challenges by category"
              className="flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold tabular-nums transition ${
                  categoryFilter === 'all'
                    ? 'bg-[#1D1C1A] dark:bg-[#F1EFEA] text-white dark:text-[#141413]'
                    : 'border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB]'
                }`}
              >
                All ({challenges.length})
              </button>
              {CATEGORY_OPTIONS.map((cat) => {
                const count = challengeStatsList.filter(
                  (item) => item.effectiveCategory === cat.id
                ).length;
                if (count === 0) return null;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold tabular-nums transition ${
                      categoryFilter === cat.id
                        ? 'bg-[#1D1C1A] dark:bg-[#F1EFEA] text-white dark:text-[#141413]'
                        : 'border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB]'
                    }`}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>

            {filteredChallenges.length === 0 ? (
              <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-6 text-center text-sm text-[#6B6962] dark:text-[#A3A096]">
                No challenges in this category yet.
              </div>
            ) : (
              <div className="space-y-4">
                {filteredChallenges.map(({ ch, stats, effectiveType, effectiveCategory, notifyOn }) => {
                  const hasTarget = ch.targetDays > 0;
                  const pct = hasTarget
                    ? Math.min(100, Math.round((stats.totalCompleted / ch.targetDays) * 100))
                    : 0;
                  const isGoalComplete = hasTarget && stats.totalCompleted >= ch.targetDays;
                  const hasActivePostpone =
                    notifyOn &&
                    !stats.doneToday &&
                    ch.postponedUntil &&
                    new Date(ch.postponedUntil).getTime() > now.getTime();
                  const isPostponeOpen = postponeOpenId === ch.id;
                  const isCalendarOpen = expandedCalendarId === ch.id;
                  const todayDoneTasks = getTodayDoneTaskIndices(ch, todayKey);
                  const hasChecklist =
                    effectiveType === 'checklist' && ch.dailyTasks && ch.dailyTasks.length > 0;
                  const showCardResetNotice =
                    stats.wasResetByMiss && dismissedResetMap[ch.id] !== todayKey;

                  const modeLabel =
                    effectiveType === 'scheduled'
                      ? ch.reminderTime
                        ? `Daily at ${format12h(ch.reminderTime)}${
                            ch.durationMinutes ? ` (${ch.durationMinutes}m)` : ''
                          }`
                        : 'Timed'
                      : effectiveType === 'checklist'
                        ? `${todayDoneTasks.length}/${ch.dailyTasks?.length ?? 0} tasks today`
                        : notifyOn && ch.reminderTime
                          ? `Anytime · Alert ${format12h(ch.reminderTime)}`
                          : 'Anytime daily';

                  return (
                    <article
                      key={ch.id}
                      className={`rounded-2xl border p-4 sm:p-5 transition ${
                        stats.doneToday
                          ? 'border-[#2563EB]/35 dark:border-[#6B9BFF]/40 bg-[#EBF2FF]/55 dark:bg-[#19243B]/60'
                          : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          {/* Prominent Day 1 -> Day 2 -> Day 3 Streak Readout */}
                          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                            <span className="inline-flex items-center gap-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-tight tabular-nums text-[#2563EB] dark:text-[#78A6FF]">
                              <Flame className="h-5 w-5 shrink-0" aria-hidden="true" />
                              Day {stats.currentStreak}
                            </span>

                            <span className="text-xs font-semibold text-[#57554F] dark:text-[#C4C1B8] tabular-nums">
                              Best: {stats.bestStreak}d
                            </span>

                            {stats.doneToday && (
                              <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                <Check className="h-3.5 w-3.5 stroke-[2.5]" aria-hidden="true" />
                                Checked in today
                              </span>
                            )}
                          </div>

                          {/* Title & Notes */}
                          <h3 className="mt-1.5 text-base sm:text-lg font-bold text-[#1D1C1A] dark:text-[#F1EFEA] break-words">
                            {ch.title}
                          </h3>

                          {ch.notes && (
                            <p className="mt-0.5 text-xs sm:text-sm text-[#6B6962] dark:text-[#A3A096] break-words">
                              {ch.notes}
                            </p>
                          )}

                          {/* Clean unboxed metadata strip */}
                          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                            <span className="font-medium text-[#1D1C1A] dark:text-[#F1EFEA]">
                              {CATEGORY_LABEL_MAP[effectiveCategory]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{modeLabel}</span>
                            <span aria-hidden="true">·</span>
                            {hasTarget ? (
                              <span>
                                {stats.totalCompleted} / {ch.targetDays} days ({pct}%)
                              </span>
                            ) : (
                              <span>
                                Ongoing · {stats.totalCompleted}{' '}
                                {stats.totalCompleted === 1 ? 'day' : 'days'} total
                              </span>
                            )}
                            {!notifyOn && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <BellOff className="h-3 w-3" aria-hidden="true" />
                                  Silent
                                </span>
                              </>
                            )}
                            {stats.missedDaysCount > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="text-[#B43828] dark:text-[#FF9588] font-medium">
                                  {stats.missedDaysCount} missed
                                </span>
                              </>
                            )}
                            {isGoalComplete && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                                  Goal reached
                                </span>
                              </>
                            )}
                          </div>

                          {/* Missed-day auto-reset message inside card (until dismissed or checked in) */}
                          {showCardResetNotice && (
                            <div className="mt-2.5 flex items-start justify-between gap-2 rounded-xl border border-[#C4402F]/25 dark:border-[#FF7B6B]/25 bg-[#FDECE9]/80 dark:bg-[#3A1E1B]/65 px-3 py-2.5 text-xs text-[#9F2E20] dark:text-[#FFA398]">
                              <div className="flex items-start gap-2 min-w-0">
                                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                                <span>
                                  <strong className="font-semibold">
                                    You didn’t check in yesterday — streak auto-reset to Day 0.
                                  </strong>{' '}
                                  Complete today to start Day 1 fresh (Best:{' '}
                                  <span className="tabular-nums">{stats.bestStreak}d</span> saved).
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => onDismissResetNotice(ch.id)}
                                aria-label={`Dismiss missed-day notice for ${ch.title}`}
                                className="min-h-[32px] min-w-[32px] -mr-1 -mt-1 flex items-center justify-center rounded-lg text-[#9F2E20] dark:text-[#FFA398] hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          )}

                          {/* Active postpone / nag status ONLY when user opted into notifications */}
                          {notifyOn &&
                            (hasActivePostpone ||
                              (ch.reminderTime &&
                                ch.nagIntervalMinutes &&
                                ch.nagIntervalMinutes > 0)) && (
                              <div className="mt-1.5 text-xs text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                                {hasActivePostpone
                                  ? `Postponed to ${formatReminderDateTime(ch.postponedUntil!, now)}`
                                  : `Repeats every ${ch.nagIntervalMinutes}m after ${format12h(
                                      ch.reminderTime!
                                    )} until checked in`}
                              </div>
                            )}

                          {/* Daily Checklist Sub-tasks */}
                          {hasChecklist && (
                            <div className="mt-3 rounded-xl border border-stone-200/90 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#141413] p-3 space-y-1">
                              <div className="flex items-center justify-between text-[11px] font-semibold text-[#6B6962] dark:text-[#A3A096] pb-1">
                                <span className="inline-flex items-center gap-1.5">
                                  <ListChecks
                                    className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#78A6FF]"
                                    aria-hidden="true"
                                  />
                                  Today’s tasks
                                </span>
                                <span className="tabular-nums">
                                  {todayDoneTasks.length} of {ch.dailyTasks!.length} done
                                </span>
                              </div>
                              {ch.dailyTasks!.map((taskLabel, idx) => {
                                const isChecked = todayDoneTasks.includes(idx);
                                return (
                                  <label
                                    key={`${ch.id}-task-${idx}`}
                                    className="flex items-center gap-3 min-h-[40px] px-1 rounded-lg hover:bg-white/70 dark:hover:bg-[#1E1E1C]/70 cursor-pointer transition"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isChecked}
                                      onChange={() => onToggleSubtask(ch.id, idx)}
                                      className="h-4.5 w-4.5 rounded border-stone-300 dark:border-stone-600 accent-[#2563EB] shrink-0"
                                    />
                                    <span
                                      className={`text-xs sm:text-sm ${
                                        isChecked
                                          ? 'line-through text-[#8E8B82] dark:text-[#7A776E]'
                                          : 'text-[#1D1C1A] dark:text-[#F1EFEA]'
                                      }`}
                                    >
                                      {taskLabel}
                                    </span>
                                  </label>
                                );
                              })}
                            </div>
                          )}

                          {/* Target Progress Bar (ONLY when a fixed day target > 0 is set) */}
                          {hasTarget && (
                            <div className="mt-3 h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#2563EB] dark:bg-[#6B9BFF] transition-all"
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          )}

                          {/* Compact Last 7 Days Strip */}
                          <div className="mt-3 flex items-center gap-1.5">
                            {last7.map((d) => {
                              const checked = ch.completedDates.includes(d.key);
                              const isCurrent = d.key === todayKey;
                              const isMissed =
                                !checked && d.key >= stats.startDateKey && d.key < todayKey;
                              return (
                                <div
                                  key={d.key}
                                  title={`${d.key}: ${
                                    checked
                                      ? 'Completed'
                                      : isMissed
                                        ? 'Missed'
                                        : isCurrent
                                          ? 'Today (pending)'
                                          : 'Before start'
                                  }`}
                                  className={`flex h-8 w-8 flex-col items-center justify-center rounded-lg text-[10px] font-semibold leading-none ${
                                    checked
                                      ? 'bg-[#2563EB] text-white'
                                      : isMissed
                                        ? 'bg-[#FDECE9] dark:bg-[#3A1E1B] border border-[#C4402F]/30 text-[#B43828] dark:text-[#FF9588]'
                                        : isCurrent
                                          ? 'border-2 border-[#2563EB] dark:border-[#78A6FF] text-[#2563EB] dark:text-[#78A6FF]'
                                          : 'bg-stone-100 dark:bg-stone-800 text-[#8E8B82]'
                                  }`}
                                >
                                  <span>{d.label}</span>
                                  {checked && (
                                    <Check className="h-2.5 w-2.5 mt-0.5 stroke-[3]" aria-hidden="true" />
                                  )}
                                  {isMissed && (
                                    <X className="h-2.5 w-2.5 mt-0.5 stroke-[2.5]" aria-hidden="true" />
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Primary & Secondary Action Row */}
                          <div className="mt-4 flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => onToggleToday(ch.id)}
                              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-4 text-xs sm:text-sm font-semibold transition whitespace-nowrap tabular-nums ${
                                stats.doneToday
                                  ? 'border border-[#2563EB]/40 bg-white dark:bg-[#141413] text-[#2563EB] dark:text-[#78A6FF] hover:border-[#2563EB]'
                                  : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8] active:scale-[0.99]'
                              }`}
                            >
                              <Check className="h-4 w-4" aria-hidden="true" />
                              <span>
                                {stats.doneToday
                                  ? `Day ${stats.currentStreak} completed`
                                  : `Complete Day ${stats.nextDayNumber}`}
                              </span>
                            </button>

                            <button
                              type="button"
                              aria-expanded={isCalendarOpen}
                              onClick={() =>
                                setExpandedCalendarId(isCalendarOpen ? null : ch.id)
                              }
                              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                                isCalendarOpen
                                  ? 'border-[#2563EB] bg-[#EBF2FF] dark:bg-[#19243B] text-[#2563EB] dark:text-[#78A6FF]'
                                  : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141413] text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB]'
                              }`}
                            >
                              <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>{isCalendarOpen ? 'Hide calendar' : 'Calendar'}</span>
                            </button>

                            {notifyOn && !stats.doneToday && ch.reminderTime && (
                              <button
                                type="button"
                                onClick={() =>
                                  setPostponeOpenId(isPostponeOpen ? null : ch.id)
                                }
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141413] px-3 text-xs font-medium text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
                              >
                                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Postpone</span>
                              </button>
                            )}

                            {(stats.totalCompleted > 0 || stats.missedDaysCount > 0) && (
                              <button
                                type="button"
                                onClick={() => onResetChallenge(ch.id)}
                                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 px-3 text-xs font-medium text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA] transition whitespace-nowrap"
                              >
                                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Reset</span>
                              </button>
                            )}
                          </div>

                          {isPostponeOpen && (
                            <PostponePanel
                              baseIso={ch.postponedUntil}
                              allowTomorrow={false}
                              allowCustomDate={true}
                              onPostponeMinutes={(mins) => onPostponeChallenge(ch.id, mins)}
                              onPostponeToIso={(iso) => onPostponeChallengeToIso(ch.id, iso)}
                              onClose={() => setPostponeOpenId(null)}
                            />
                          )}

                          {isCalendarOpen && (
                            <ChallengeCalendarGrid
                              completedDates={ch.completedDates}
                              startDateKey={stats.startDateKey}
                              todayKey={todayKey}
                              now={now}
                            />
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => onDeleteChallenge(ch.id)}
                          aria-label={`Delete challenge "${ch.title}"`}
                          className="min-h-[44px] min-w-[44px] -mr-1 -mt-1 flex items-center justify-center rounded-xl text-[#8E8B82] hover:text-[#C4402F] dark:hover:text-[#FF7B6B] hover:bg-stone-100 dark:hover:bg-stone-800 transition shrink-0"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
