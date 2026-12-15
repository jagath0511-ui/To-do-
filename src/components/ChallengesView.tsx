import React, { useMemo, useState } from 'react';
import {
  BellRing,
  Check,
  Clock,
  Flame,
  Plus,
  RotateCcw,
  Trash2,
  Trophy,
} from 'lucide-react';
import { format12h } from '../data/timetable';
import type { ChallengeItem } from '../types';
import {
  formatReminderDateTime,
  type NotificationSupportStatus,
} from '../utils/notifications';
import { NagIntervalControl } from './NagIntervalControl';
import { PostponePanel } from './PostponeControl';

interface ChallengesViewProps {
  now: Date;
  challenges: ChallengeItem[];
  notificationStatus: NotificationSupportStatus;
  onRequestNotifications: () => Promise<void>;
  onAddChallenge: (
    item: Omit<ChallengeItem, 'id' | 'completedDates' | 'createdAt'>
  ) => void;
  onToggleToday: (id: string) => void;
  onPostponeChallenge: (id: string, minutes: number) => void;
  onPostponeChallengeToIso: (id: string, iso: string) => void;
  onResetChallenge: (id: string) => void;
  onDeleteChallenge: (id: string) => void;
}

const DURATION_PRESETS = [7, 14, 21, 30] as const;

const STARTER_CHALLENGES: Array<{
  title: string;
  targetDays: number;
  reminderTime: string;
  notes: string;
}> = [
  {
    title: 'Daily C Programming Practice',
    targetDays: 21,
    reminderTime: '19:30',
    notes: 'Solve at least 2 problems every evening',
  },
  {
    title: '30-Min Revision After Classes',
    targetDays: 30,
    reminderTime: '17:30',
    notes: 'Review today’s DLD, LAC, and Physics notes',
  },
  {
    title: 'No Phone for First 45m After Waking',
    targetDays: 14,
    reminderTime: '07:00',
    notes: 'Start the morning focused before college',
  },
];

export function getLocalDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function computeStreak(completedDates: string[], today: Date): number {
  const set = new Set(completedDates);
  let streak = 0;
  const cursor = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  if (!set.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (set.has(getLocalDateKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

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
  onRequestNotifications,
  onAddChallenge,
  onToggleToday,
  onPostponeChallenge,
  onPostponeChallengeToIso,
  onResetChallenge,
  onDeleteChallenge,
}) => {
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [targetDays, setTargetDays] = useState<number>(21);
  const [enableReminder, setEnableReminder] = useState(true);
  const [reminderTime, setReminderTime] = useState('19:30');
  const [nagEnabled, setNagEnabled] = useState(true);
  const [nagMinutes, setNagMinutes] = useState<number>(5);
  const [formError, setFormError] = useState('');
  const [postponeOpenId, setPostponeOpenId] = useState<string | null>(null);

  const todayKey = getLocalDateKey(now);
  const last7 = useMemo(() => getLast7Days(now), [now]);

  const completedTodayCount = useMemo(
    () => challenges.filter((c) => c.completedDates.includes(todayKey)).length,
    [challenges, todayKey]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Enter a challenge name.');
      return;
    }

    onAddChallenge({
      title: trimmed,
      notes: notes.trim() || undefined,
      targetDays: Math.max(1, Math.min(365, targetDays)),
      reminderTime: enableReminder ? reminderTime : undefined,
      nagIntervalMinutes: enableReminder && nagEnabled ? nagMinutes : 0,
    });

    setTitle('');
    setNotes('');
    setFormError('');
  };

  const handleQuickAddStarter = (starter: (typeof STARTER_CHALLENGES)[number]) => {
    onAddChallenge({
      title: starter.title,
      notes: starter.notes,
      targetDays: starter.targetDays,
      reminderTime: starter.reminderTime,
      nagIntervalMinutes: 5,
    });
  };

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
              ? `${completedTodayCount} of ${challenges.length} checked in today`
              : 'Build daily streaks with automatic reminders until you check in.'}
          </p>
        </div>

        {notificationStatus === 'default' && (
          <div className="mt-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-4 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                <BellRing className="h-4 w-4 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
                <span>Enable challenge notifications</span>
              </div>
              <p className="mt-0.5 text-xs text-[#6B6962] dark:text-[#A3A096]">
                Get daily nudges and 5-minute follow-ups until you mark today complete.
              </p>
            </div>
            <button
              type="button"
              onClick={onRequestNotifications}
              className="min-h-[40px] rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap shrink-0"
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
              placeholder="e.g., Revise notes for 30 minutes daily"
              maxLength={140}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82]"
            />
          </div>

          <div>
            <span className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096] mb-1.5">
              Target days
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              {DURATION_PRESETS.map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setTargetDays(days)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold tabular-nums transition ${
                    targetDays === days
                      ? 'bg-[#2563EB] text-white'
                      : 'border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] text-[#57554F] dark:text-[#C4C1B8]'
                  }`}
                >
                  {days}d
                </button>
              ))}
              <div className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-2 min-h-[36px]">
                <span className="text-[11px] text-[#6B6962] dark:text-[#A3A096]">Custom</span>
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={targetDays}
                  onChange={(e) =>
                    setTargetDays(Math.max(1, Math.min(365, parseInt(e.target.value, 10) || 1)))
                  }
                  aria-label="Custom target days"
                  className="w-12 bg-transparent text-xs font-semibold tabular-nums text-center text-[#1D1C1A] dark:text-[#F1EFEA] focus:outline-none"
                />
                <span className="text-[11px] text-[#6B6962] dark:text-[#A3A096]">days</span>
              </div>
            </div>
          </div>

          <div className="space-y-3 pt-1">
            <label className="flex items-center justify-between gap-3 text-xs sm:text-sm font-medium text-[#1D1C1A] dark:text-[#F1EFEA]">
              <span>Daily notification reminder</span>
              <input
                type="checkbox"
                checked={enableReminder}
                onChange={(e) => setEnableReminder(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>

            {enableReminder && (
              <>
                <label className="block">
                  <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                    Daily reminder time
                  </span>
                  <input
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                  />
                </label>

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
              placeholder="Rules or daily minimum..."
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
      <div className="lg:col-span-7 space-y-5">
        {challenges.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-6 space-y-5">
            <div className="text-center py-2">
              <Trophy className="h-6 w-6 mx-auto text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
              <h2 className="mt-2.5 text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                Start your first daily challenge
              </h2>
              <p className="mt-1 text-xs text-[#6B6962] dark:text-[#A3A096]">
                Pick a quick preset below or create your own custom challenge.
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
                      {preset.targetDays} days · Daily at {format12h(preset.reminderTime)} · Repeats every 5m until done
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleQuickAddStarter(preset)}
                    className="min-h-[38px] rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap shrink-0"
                  >
                    Start
                  </button>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3.5">
            {challenges.map((ch) => {
              const doneToday = ch.completedDates.includes(todayKey);
              const totalDone = ch.completedDates.length;
              const streak = computeStreak(ch.completedDates, now);
              const pct = Math.min(100, Math.round((totalDone / ch.targetDays) * 100));
              const isGoalComplete = totalDone >= ch.targetDays;
              const hasActivePostpone =
                !doneToday &&
                ch.postponedUntil &&
                new Date(ch.postponedUntil).getTime() > now.getTime();
              const isPostponeOpen = postponeOpenId === ch.id;

              return (
                <article
                  key={ch.id}
                  className={`rounded-2xl border p-4 sm:p-5 transition ${
                    doneToday
                      ? 'border-[#2563EB]/30 dark:border-[#6B9BFF]/35 bg-[#EBF2FF]/60 dark:bg-[#19243B]/60'
                      : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs tabular-nums">
                        <span className="font-semibold text-[#2563EB] dark:text-[#78A6FF] inline-flex items-center gap-1">
                          <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                          {streak} day streak
                        </span>
                        <span aria-hidden="true" className="text-stone-400">
                          ·
                        </span>
                        <span className="text-[#57554F] dark:text-[#C4C1B8]">
                          {totalDone} / {ch.targetDays} days ({pct}%)
                        </span>
                        {isGoalComplete && (
                          <>
                            <span aria-hidden="true" className="text-stone-400">
                              ·
                            </span>
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              Goal completed
                            </span>
                          </>
                        )}
                      </div>

                      <h3 className="mt-1 text-base sm:text-lg font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] break-words">
                        {ch.title}
                      </h3>

                      {ch.notes && (
                        <p className="mt-0.5 text-xs sm:text-sm text-[#6B6962] dark:text-[#A3A096] break-words">
                          {ch.notes}
                        </p>
                      )}

                      {ch.reminderTime && (
                        <div className="mt-1.5 text-xs text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                          {hasActivePostpone
                            ? `Postponed to ${formatReminderDateTime(ch.postponedUntil!, now)}`
                            : `Daily alert at ${format12h(ch.reminderTime)}`}
                          {ch.nagIntervalMinutes && ch.nagIntervalMinutes > 0
                            ? ` · Every ${ch.nagIntervalMinutes}m until checked in`
                            : ''}
                        </div>
                      )}

                      {/* Progress Bar */}
                      <div className="mt-3 h-1.5 w-full rounded-full bg-stone-200 dark:bg-stone-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#2563EB] dark:bg-[#6B9BFF] transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>

                      {/* Last 7 Days Check-in Strip */}
                      <div className="mt-3 flex items-center gap-1.5">
                        {last7.map((d) => {
                          const checked = ch.completedDates.includes(d.key);
                          const isCurrent = d.key === todayKey;
                          return (
                            <div
                              key={d.key}
                              title={`${d.key}: ${checked ? 'Done' : 'Missed/Pending'}`}
                              className={`flex h-7 w-7 items-center justify-center rounded-lg text-[11px] font-semibold ${
                                checked
                                  ? 'bg-[#2563EB] text-white'
                                  : isCurrent
                                    ? 'border border-[#2563EB]/50 text-[#2563EB] dark:text-[#78A6FF]'
                                    : 'bg-stone-100 dark:bg-stone-800 text-[#8E8B82]'
                              }`}
                            >
                              {d.label}
                            </div>
                          );
                        })}
                      </div>

                      {/* Action Buttons */}
                      <div className="mt-4 flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onToggleToday(ch.id)}
                          className={`min-h-[38px] inline-flex items-center gap-1.5 rounded-xl px-3.5 text-xs font-semibold transition whitespace-nowrap ${
                            doneToday
                              ? 'border border-[#2563EB]/40 bg-white dark:bg-[#141413] text-[#2563EB] dark:text-[#78A6FF]'
                              : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{doneToday ? 'Done today' : 'Mark today done'}</span>
                        </button>

                        {!doneToday && ch.reminderTime && (
                          <button
                            type="button"
                            onClick={() =>
                              setPostponeOpenId(isPostponeOpen ? null : ch.id)
                            }
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141413] px-3 text-xs font-medium text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Postpone</span>
                          </button>
                        )}

                        {totalDone > 0 && (
                          <button
                            type="button"
                            onClick={() => onResetChallenge(ch.id)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 px-3 text-xs font-medium text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA] transition whitespace-nowrap"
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
      </div>
    </div>
  );
};
