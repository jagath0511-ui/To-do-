import React, { useMemo } from 'react';
import {
  Bell,
  BellOff,
  CalendarPlus,
  Check,
  CheckSquare,
  Clock,
  Flame,
  Plus,
  Trophy,
} from 'lucide-react';
import {
  buildTimetableICS,
  CLASS_DAYS,
  DAY_NAMES,
  downloadTextFile,
  format12h,
  formatDuration,
  getDayBlocks,
  toMinutes,
} from '../data/timetable';
import type {
  AppTab,
  ChallengeItem,
  ClassReminderSettings,
  ReminderItem,
  TodoItem,
} from '../types';
import {
  getChallengeStats,
  getEffectiveChallengeType,
  getLocalDateKey,
  getTodayDoneTaskIndices,
} from '../utils/challengeStreaks';
import { formatReminderDateTime } from '../utils/notifications';

interface TodayViewProps {
  now: Date;
  selectedDay: number;
  onSelectDay: (day: number) => void;
  classSettings: ClassReminderSettings;
  onToggleClassMute: (blockKey: string) => void;
  todos: TodoItem[];
  reminders: ReminderItem[];
  challenges: ChallengeItem[];
  onToggleTodo: (id: string) => void;
  onToggleChallengeToday: (id: string) => void;
  onNavigate: (tab: AppTab) => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  now,
  selectedDay,
  onSelectDay,
  classSettings,
  onToggleClassMute,
  todos,
  reminders,
  challenges,
  onToggleTodo,
  onToggleChallengeToday,
  onNavigate,
}) => {
  const todayDay = now.getDay();
  const todayKey = getLocalDateKey(now);
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const isTodaySelected = selectedDay === todayDay;

  const blocks = useMemo(() => getDayBlocks(selectedDay), [selectedDay]);
  const todayBlocks = useMemo(() => getDayBlocks(todayDay), [todayDay]);

  const enrichedBlocks = useMemo(() => {
    let nextAssigned = false;
    return blocks.map((block) => {
      let state: 'done' | 'now' | 'next' | 'upcoming' = 'upcoming';
      let timingHint = '';

      if (isTodaySelected) {
        const startM = toMinutes(block.start);
        const endM = toMinutes(block.end);
        if (currentMins >= endM) {
          state = 'done';
        } else if (currentMins >= startM) {
          state = 'now';
          const left = endM - currentMins;
          timingHint = `Ends in ${formatDuration(left)}`;
        } else if (!nextAssigned) {
          state = 'next';
          nextAssigned = true;
          const until = startM - currentMins;
          timingHint = `Starts in ${formatDuration(until)}`;
        }
      }

      const isAlertActive =
        classSettings.enabled && !classSettings.mutedKeys.includes(block.key);

      return { ...block, state, timingHint, isAlertActive };
    });
  }, [blocks, isTodaySelected, currentMins, classSettings]);

  const liveHighlight = useMemo(() => {
    for (const block of todayBlocks) {
      const s = toMinutes(block.start);
      const e = toMinutes(block.end);
      if (currentMins >= s && currentMins < e) {
        return { kind: 'Now' as const, block, delta: `Ends in ${formatDuration(e - currentMins)}` };
      }
      if (currentMins < s) {
        return { kind: 'Up next' as const, block, delta: `Starts in ${formatDuration(s - currentMins)}` };
      }
    }
    return null;
  }, [todayBlocks, currentMins]);

  const activeTodos = useMemo(() => todos.filter((t) => !t.done).slice(0, 4), [todos]);
  const upcomingReminders = useMemo(
    () =>
      reminders
        .filter((r) => !r.completed)
        .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
        .slice(0, 4),
    [reminders]
  );

  const todayChallenges = useMemo(() => {
    const mapped = challenges.map((ch) => ({
      ch,
      stats: getChallengeStats(ch, now),
      effectiveType: getEffectiveChallengeType(ch),
      doneTasksCount: getTodayDoneTaskIndices(ch, todayKey).length,
    }));
    // Show pending challenges first, then checked-in challenges
    return mapped.sort((a, b) => Number(a.stats.doneToday) - Number(b.stats.doneToday));
  }, [challenges, now, todayKey]);

  const challengesDoneTodayCount = useMemo(
    () => todayChallenges.filter((item) => item.stats.doneToday).length,
    [todayChallenges]
  );

  const handleExportICS = () => {
    const ics = buildTimetableICS(classSettings.leadMinutes);
    downloadTextFile('my-day-timetable.ics', ics, 'text/calendar;charset=utf-8');
  };

  const daySummary = blocks.length
    ? `${DAY_NAMES[selectedDay]} · ${blocks.length} class${blocks.length > 1 ? 'es' : ''} · ${format12h(blocks[0].start)} to ${format12h(blocks[blocks.length - 1].end)}`
    : DAY_NAMES[selectedDay];

  const formattedDate = now.toLocaleDateString([], {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  });

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Primary Timetable Column */}
      <div className="lg:col-span-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1C1A] dark:text-[#F1EFEA]">
              {isTodaySelected ? 'Today’s classes' : `${DAY_NAMES[selectedDay]}’s classes`}
            </h1>
            <p className="mt-1.5 text-sm text-[#6B6962] dark:text-[#A3A096] tabular-nums">
              {daySummary}
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportICS}
            title="Export weekly timetable to Apple or Google Calendar"
            className="min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] px-3.5 py-2 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="h-4 w-4 text-[#2563EB] dark:text-[#6B9BFF]" aria-hidden="true" />
            <span className="hidden sm:inline">Add to Calendar</span>
            <span className="sm:hidden">Calendar</span>
          </button>
        </div>

        {/* Day Selector Tabs */}
        <div
          role="tablist"
          aria-label="Class schedule days"
          className="mt-5 grid grid-cols-6 gap-1.5 p-1 rounded-2xl bg-stone-200/70 dark:bg-[#1E1E1C] border border-stone-200/80 dark:border-stone-800"
        >
          {CLASS_DAYS.map((day) => {
            const isSelected = day === selectedDay;
            const isToday = day === todayDay;
            return (
              <button
                key={day}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => onSelectDay(day)}
                className={`min-h-[44px] rounded-xl text-xs sm:text-sm font-semibold transition whitespace-nowrap flex flex-col items-center justify-center ${
                  isSelected
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : isToday
                      ? 'bg-white dark:bg-[#282825] text-[#2563EB] dark:text-[#6B9BFF]'
                      : 'text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]'
                }`}
              >
                <span>{DAY_NAMES[day].slice(0, 3)}</span>
                {isToday && (
                  <span
                    className={`text-[10px] leading-none mt-0.5 ${
                      isSelected ? 'text-blue-100' : 'text-[#2563EB] dark:text-[#6B9BFF]'
                    }`}
                  >
                    Today
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Class Cards */}
        <div className="mt-5 space-y-3">
          {enrichedBlocks.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] px-6 py-10 text-center">
              <p className="text-base font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                No classes on {DAY_NAMES[selectedDay]}
                {isTodaySelected ? ' (today)' : ''}.
              </p>
              <p className="mt-1 text-sm text-[#6B6962] dark:text-[#A3A096]">
                Switch to Monday–Saturday above to preview the week’s schedule.
              </p>
            </div>
          ) : (
            enrichedBlocks.map((block) => {
              const isNow = block.state === 'now';
              const isNext = block.state === 'next';
              const isDone = block.state === 'done';

              return (
                <article
                  key={block.key}
                  className={`rounded-2xl border p-4 sm:p-5 transition ${
                    isNow
                      ? 'border-[#2563EB]/40 dark:border-[#6B9BFF]/45 bg-[#EBF2FF] dark:bg-[#19243B]'
                      : isNext
                        ? 'border-[#2563EB]/30 dark:border-[#6B9BFF]/35 bg-white dark:bg-[#1E1E1C]'
                        : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C]'
                  } ${isDone ? 'opacity-55' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {(isNow || isNext || isDone) && (
                        <div className="mb-1 flex items-center gap-2 text-xs font-semibold">
                          <span
                            className={
                              isNow
                                ? 'text-[#2563EB] dark:text-[#78A6FF]'
                                : isNext
                                  ? 'text-[#2563EB] dark:text-[#78A6FF]'
                                  : 'text-[#6B6962] dark:text-[#8E8B82]'
                            }
                          >
                            {isNow ? 'In progress' : isNext ? 'Next up' : 'Finished'}
                          </span>
                          {block.timingHint && (
                            <>
                              <span aria-hidden="true" className="text-stone-400">
                                ·
                              </span>
                              <span className="text-[#57554F] dark:text-[#C4C1B8] tabular-nums">
                                {block.timingHint}
                              </span>
                            </>
                          )}
                        </div>
                      )}

                      <div className="font-mono-num text-sm sm:text-base font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                        {format12h(block.start)} – {format12h(block.end)}
                      </div>

                      <h2 className="mt-1 text-base sm:text-lg font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] leading-snug">
                        {block.subject.name}
                      </h2>

                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-[#6B6962] dark:text-[#A3A096]">
                        {block.subject.teacher && (
                          <>
                            <span>{block.subject.teacher}</span>
                            <span aria-hidden="true">·</span>
                          </>
                        )}
                        <span>{block.subject.room}</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {block.periodCount} {block.periodCount === 1 ? 'period' : 'periods'} (
                          {formatDuration(block.durationMinutes)})
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleClassMute(block.key)}
                      disabled={!classSettings.enabled}
                      title={
                        !classSettings.enabled
                          ? 'Enable class alerts in Settings first'
                          : block.isAlertActive
                            ? `Alert set ${classSettings.leadMinutes}m before class — tap to mute`
                            : 'Class alert muted — tap to enable'
                      }
                      aria-label={
                        block.isAlertActive
                          ? `Mute reminder for ${block.subject.name}`
                          : `Enable reminder for ${block.subject.name}`
                      }
                      className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition shrink-0 ${
                        block.isAlertActive
                          ? 'border-[#2563EB]/25 dark:border-[#6B9BFF]/30 bg-white/80 dark:bg-[#141413]/70 text-[#2563EB] dark:text-[#78A6FF]'
                          : 'border-stone-200 dark:border-stone-800 text-[#8E8B82] dark:text-[#6B6962] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]'
                      } disabled:opacity-40`}
                    >
                      {block.isAlertActive ? (
                        <Bell className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <BellOff className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </article>
              );
            })
          )}
        </div>

        <p className="mt-5 text-xs text-[#6B6962] dark:text-[#8E8B82] leading-relaxed">
          Based on the timetable saved on 4 Nov 2026. It won’t update by itself if the college
          changes it.
        </p>
      </div>

      {/* Companion Column (Desktop + Below Fold Mobile Summary) */}
      <aside className="lg:col-span-5 space-y-6">
        {/* Live Day Status Card */}
        <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5">
          <div className="flex items-center justify-between gap-2 text-xs text-[#6B6962] dark:text-[#A3A096]">
            <span>{formattedDate}</span>
            <span className="font-mono-num">
              {now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
            </span>
          </div>

          {liveHighlight ? (
            <div className="mt-3">
              <div className="text-xs font-semibold text-[#2563EB] dark:text-[#78A6FF]">
                {liveHighlight.kind} · {liveHighlight.delta}
              </div>
              <h3 className="mt-1 text-lg font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {liveHighlight.block.subject.name}
              </h3>
              <p className="mt-1 text-sm text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                {format12h(liveHighlight.block.start)} – {format12h(liveHighlight.block.end)} ·{' '}
                {liveHighlight.block.subject.room}
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <h3 className="text-lg font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {todayBlocks.length === 0 ? 'Free day — no classes' : 'Done with classes today'}
              </h3>
              <p className="mt-1 text-sm text-[#6B6962] dark:text-[#A3A096]">
                {classSettings.enabled
                  ? `Class alerts trigger ${classSettings.leadMinutes} min before start.`
                  : 'Class auto-alerts are currently turned off.'}
              </p>
            </div>
          )}

          <div className="mt-4 pt-4 border-t border-stone-200 dark:border-stone-800 grid grid-cols-3 gap-3 text-left">
            <div>
              <div className="font-mono-num text-xl font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {todayBlocks.length}
              </div>
              <div className="text-xs text-[#6B6962] dark:text-[#A3A096]">Today’s classes</div>
            </div>
            <div>
              <div className="font-mono-num text-xl font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {todos.filter((t) => !t.done).length}
              </div>
              <div className="text-xs text-[#6B6962] dark:text-[#A3A096]">Open tasks</div>
            </div>
            <div>
              <div className="font-mono-num text-xl font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                {reminders.filter((r) => !r.completed).length}
              </div>
              <div className="text-xs text-[#6B6962] dark:text-[#A3A096]">Reminders</div>
            </div>
          </div>
        </section>

        {/* Today's Challenges Snapshot */}
        <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                Today’s challenges
              </h3>
              {todayChallenges.length > 0 && (
                <p className="text-xs text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                  {challengesDoneTodayCount} of {todayChallenges.length} checked in today
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => onNavigate('challenges')}
              className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#78A6FF] hover:underline whitespace-nowrap shrink-0"
            >
              <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{todayChallenges.length > 0 ? 'All streaks' : 'Start one'}</span>
            </button>
          </div>

          {todayChallenges.length === 0 ? (
            <p className="mt-3 text-sm text-[#6B6962] dark:text-[#A3A096]">
              No active challenges yet. Create a daily streak like Study Maths to track Day 1, Day 2, and beyond.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">
              {todayChallenges.slice(0, 5).map(({ ch, stats, effectiveType, doneTasksCount }) => {
                const subDetail =
                  effectiveType === 'scheduled' && ch.reminderTime
                    ? format12h(ch.reminderTime)
                    : effectiveType === 'checklist' && ch.dailyTasks?.length
                      ? `${doneTasksCount}/${ch.dailyTasks.length} tasks`
                      : 'Anytime';

                return (
                  <li
                    key={ch.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] truncate">
                        {ch.title}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-[#6B6962] dark:text-[#A3A096] tabular-nums">
                        <span className="inline-flex items-center gap-1 font-semibold text-[#2563EB] dark:text-[#78A6FF]">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          Day {stats.currentStreak}
                        </span>
                        {stats.wasResetByMiss && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#B43828] dark:text-[#FF9588]">
                              Missed yesterday · Auto-reset
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{subDetail}</span>
                        {stats.bestStreak > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Best {stats.bestStreak}d</span>
                          </>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleChallengeToday(ch.id)}
                      aria-label={
                        stats.doneToday
                          ? `Undo Day ${stats.currentStreak} for ${ch.title}`
                          : `Complete Day ${stats.nextDayNumber} for ${ch.title}`
                      }
                      className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3 text-xs font-semibold tabular-nums transition whitespace-nowrap shrink-0 ${
                        stats.doneToday
                          ? 'border border-[#2563EB]/40 bg-[#EBF2FF]/70 dark:bg-[#19243B]/70 text-[#2563EB] dark:text-[#78A6FF]'
                          : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {stats.doneToday ? `Day ${stats.currentStreak}` : `Day ${stats.nextDayNumber}`}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Upcoming Reminders Snapshot */}
        <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
              Upcoming reminders
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('reminders')}
              className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#78A6FF] hover:underline whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {upcomingReminders.length === 0 ? (
            <p className="mt-3 text-sm text-[#6B6962] dark:text-[#A3A096]">
              No scheduled reminders yet. Add a date and time reminder to get notified offline.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">
              {upcomingReminders.map((rem) => {
                const isOverdue = new Date(rem.scheduledAt).getTime() <= now.getTime();
                return (
                  <li key={rem.id} className="py-2.5 first:pt-0 last:pb-0">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-medium text-[#1D1C1A] dark:text-[#F1EFEA] break-words">
                        {rem.title}
                      </span>
                      <Clock
                        className={`h-4 w-4 mt-0.5 shrink-0 ${
                          isOverdue
                            ? 'text-[#C4402F] dark:text-[#FF7B6B]'
                            : 'text-[#6B6962] dark:text-[#8E8B82]'
                        }`}
                        aria-hidden="true"
                      />
                    </div>
                    <div
                      className={`mt-0.5 text-xs tabular-nums ${
                        isOverdue
                          ? 'text-[#C4402F] dark:text-[#FF7B6B] font-medium'
                          : 'text-[#6B6962] dark:text-[#A3A096]'
                      }`}
                    >
                      {isOverdue ? 'Overdue · ' : ''}
                      {formatReminderDateTime(rem.scheduledAt, now)}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Active To-Dos Snapshot */}
        <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">To-Do</h3>
            <button
              type="button"
              onClick={() => onNavigate('todo')}
              className="min-h-[36px] inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] dark:text-[#78A6FF] hover:underline whitespace-nowrap"
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open list</span>
            </button>
          </div>

          {activeTodos.length === 0 ? (
            <p className="mt-3 text-sm text-[#6B6962] dark:text-[#A3A096]">
              All caught up. Add a task in To-Do anytime.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">
              {activeTodos.map((todo) => (
                <li key={todo.id} className="py-2 first:pt-0 last:pb-0 flex items-center gap-3">
                  <input
                    type="checkbox"
                    checked={todo.done}
                    onChange={() => onToggleTodo(todo.id)}
                    aria-label={`Mark "${todo.text}" as complete`}
                    className="h-5 w-5 rounded border-stone-300 dark:border-stone-600 accent-[#2563EB] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm text-[#1D1C1A] dark:text-[#F1EFEA] truncate">
                      {todo.text}
                    </div>
                    {todo.reminderAt && (
                      <div className="text-xs text-[#2563EB] dark:text-[#78A6FF] tabular-nums">
                        {formatReminderDateTime(todo.reminderAt, now)}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </aside>
    </div>
  );
};
