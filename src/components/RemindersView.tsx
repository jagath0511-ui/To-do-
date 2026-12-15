import React, { useMemo, useState } from 'react';
import {
  Bell,
  BellRing,
  CalendarPlus,
  Check,
  Clock,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { buildReminderICS, downloadTextFile } from '../data/timetable';
import type { ReminderCategory, ReminderItem, RepeatRule } from '../types';
import {
  combineDateAndTimeToIso,
  formatReminderDateTime,
  toLocalDateTimeInputValues,
  type NotificationSupportStatus,
} from '../utils/notifications';
import { NagIntervalControl } from './NagIntervalControl';
import { PostponePanel } from './PostponeControl';

interface RemindersViewProps {
  now: Date;
  reminders: ReminderItem[];
  notificationStatus: NotificationSupportStatus;
  scheduledAlertsCount: number;
  onRequestNotifications: () => Promise<void>;
  onSendTestNotification: () => Promise<void>;
  onScheduleDelayedTest: () => Promise<void>;
  onAddReminder: (item: Omit<ReminderItem, 'id' | 'createdAt' | 'completed'>) => void;
  onToggleComplete: (id: string) => void;
  onPostponeReminder: (id: string, minutes: number) => void;
  onPostponeReminderToIso: (id: string, iso: string) => void;
  onDeleteReminder: (id: string) => void;
}

const CATEGORY_LABELS: Record<ReminderCategory, string> = {
  study: 'Study',
  class: 'Class',
  exam: 'Exam',
  personal: 'Personal',
};

const REPEAT_LABELS: Record<RepeatRule, string> = {
  none: 'Once',
  daily: 'Daily',
  weekdays: 'Weekdays',
  weekly: 'Weekly',
};

export const RemindersView: React.FC<RemindersViewProps> = ({
  now,
  reminders,
  notificationStatus,
  scheduledAlertsCount,
  onRequestNotifications,
  onSendTestNotification,
  onScheduleDelayedTest,
  onAddReminder,
  onToggleComplete,
  onPostponeReminder,
  onPostponeReminderToIso,
  onDeleteReminder,
}) => {
  const defaultTime = useMemo(() => {
    const d = new Date(Date.now() + 5 * 60 * 1000);
    return toLocalDateTimeInputValues(d);
  }, []);

  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(defaultTime.date);
  const [time, setTime] = useState(defaultTime.time);
  const [repeat, setRepeat] = useState<RepeatRule>('none');
  const [category, setCategory] = useState<ReminderCategory>('study');
  const [nagEnabled, setNagEnabled] = useState(true);
  const [nagMinutes, setNagMinutes] = useState<number>(5);
  const [formError, setFormError] = useState('');
  const [testFeedback, setTestFeedback] = useState('');
  const [postponeOpenId, setPostponeOpenId] = useState<string | null>(null);

  const { overdue, upcoming, completed } = useMemo(() => {
    const nowMs = now.getTime();
    const ov: ReminderItem[] = [];
    const up: ReminderItem[] = [];
    const co: ReminderItem[] = [];

    for (const r of reminders) {
      if (r.completed) {
        co.push(r);
      } else if (new Date(r.scheduledAt).getTime() <= nowMs) {
        ov.push(r);
      } else {
        up.push(r);
      }
    }

    const byDateAsc = (a: ReminderItem, b: ReminderItem) =>
      new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime();
    const byDateDesc = (a: ReminderItem, b: ReminderItem) =>
      new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime();

    return {
      overdue: ov.sort(byDateAsc),
      upcoming: up.sort(byDateAsc),
      completed: co.sort(byDateDesc),
    };
  }, [reminders, now]);

  const setPreset = (minutesFromNow?: number, hour?: number, addDays = 0) => {
    const d = new Date();
    if (minutesFromNow !== undefined) {
      d.setMinutes(d.getMinutes() + minutesFromNow);
    } else if (hour !== undefined) {
      d.setDate(d.getDate() + addDays);
      d.setHours(hour, 0, 0, 0);
    }
    const vals = toLocalDateTimeInputValues(d);
    setDate(vals.date);
    setTime(vals.time);
    setFormError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) {
      setFormError('Enter a reminder title.');
      return;
    }
    const iso = combineDateAndTimeToIso(date, time);
    if (!iso) {
      setFormError('Choose a valid date and time.');
      return;
    }

    onAddReminder({
      title: trimmed,
      notes: notes.trim() || undefined,
      scheduledAt: iso,
      repeat,
      category,
      nagIntervalMinutes: nagEnabled ? nagMinutes : 0,
    });

    setTitle('');
    setNotes('');
    setRepeat('none');
    setFormError('');
  };

  const handleTest = async () => {
    await onSendTestNotification();
    setTestFeedback('Immediate alert sent.');
    setTimeout(() => setTestFeedback(''), 3000);
  };

  const handleDelayedTest = async () => {
    await onScheduleDelayedTest();
    setTestFeedback('Background alert scheduled in 5 seconds.');
    setTimeout(() => setTestFeedback(''), 6000);
  };

  const handleDownloadICS = (rem: ReminderItem) => {
    const ics = buildReminderICS(rem.title, rem.scheduledAt, rem.notes, rem.repeat);
    const safeSlug =
      rem.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'reminder';
    downloadTextFile(`${safeSlug}.ics`, ics, 'text/calendar;charset=utf-8');
  };

  const renderReminderCard = (rem: ReminderItem, isOverdue: boolean) => {
    let nextNagLabel: string | null = null;
    if (!rem.completed && rem.nagIntervalMinutes && rem.nagIntervalMinutes > 0 && rem.notifiedAt) {
      const nextMs = new Date(rem.notifiedAt).getTime() + rem.nagIntervalMinutes * 60_000;
      const minsLeft = Math.max(1, Math.ceil((nextMs - now.getTime()) / 60_000));
      nextNagLabel = `Next follow-up in ${minsLeft}m`;
    }

    const isPostponing = postponeOpenId === rem.id;

    return (
      <article
        key={rem.id}
        className={`rounded-2xl border p-4 transition ${
          isOverdue
            ? 'border-[#C4402F]/35 dark:border-[#FF7B6B]/35 bg-[#FDF3F2] dark:bg-[#2A1918]'
            : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C]'
        } ${rem.completed ? 'opacity-60' : ''}`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span
                className={`font-semibold ${
                  isOverdue
                    ? 'text-[#C4402F] dark:text-[#FF7B6B]'
                    : 'text-[#2563EB] dark:text-[#78A6FF]'
                }`}
              >
                {isOverdue ? 'Due now' : CATEGORY_LABELS[rem.category]}
              </span>
              <span aria-hidden="true" className="text-stone-400">
                ·
              </span>
              <span className="font-mono-num text-[#57554F] dark:text-[#C4C1B8]">
                {formatReminderDateTime(rem.scheduledAt, now)}
              </span>
              {rem.repeat !== 'none' && (
                <>
                  <span aria-hidden="true" className="text-stone-400">
                    ·
                  </span>
                  <span className="text-[#6B6962] dark:text-[#A3A096]">
                    {REPEAT_LABELS[rem.repeat]}
                  </span>
                </>
              )}
              {!rem.completed && rem.nagIntervalMinutes && rem.nagIntervalMinutes > 0 && (
                <>
                  <span aria-hidden="true" className="text-stone-400">
                    ·
                  </span>
                  <span className="text-[#2563EB] dark:text-[#78A6FF]">
                    {nextNagLabel
                      ? `${nextNagLabel} (every ${rem.nagIntervalMinutes}m)`
                      : `Every ${rem.nagIntervalMinutes}m until done`}
                  </span>
                </>
              )}
            </div>

            <h3
              className={`mt-1 text-base font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] break-words ${
                rem.completed ? 'line-through' : ''
              }`}
            >
              {rem.title}
            </h3>

            {rem.notes && (
              <p className="mt-1 text-sm text-[#6B6962] dark:text-[#A3A096] break-words">
                {rem.notes}
              </p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onToggleComplete(rem.id)}
                className={`min-h-[36px] inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition whitespace-nowrap ${
                  rem.completed
                    ? 'border border-stone-200 dark:border-stone-700 text-[#57554F] dark:text-[#C4C1B8]'
                    : 'bg-[#2563EB] text-white hover:bg-[#1D4ED8]'
                }`}
              >
                {rem.completed ? (
                  <>
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Restore</span>
                  </>
                ) : (
                  <>
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mark Done</span>
                  </>
                )}
              </button>

              {!rem.completed && (
                <>
                  <button
                    type="button"
                    onClick={() => setPostponeOpenId(isPostponing ? null : rem.id)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141413] px-3 text-xs font-medium text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
                  >
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Postpone</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadICS(rem)}
                    title="Export to Apple or Google Calendar"
                    className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141413] px-3 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition whitespace-nowrap"
                  >
                    <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Calendar</span>
                  </button>
                </>
              )}
            </div>

            {isPostponing && !rem.completed && (
              <PostponePanel
                baseIso={rem.scheduledAt}
                onPostponeMinutes={(mins) => onPostponeReminder(rem.id, mins)}
                onPostponeToIso={(iso) => onPostponeReminderToIso(rem.id, iso)}
                onClose={() => setPostponeOpenId(null)}
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => onDeleteReminder(rem.id)}
            aria-label={`Delete reminder "${rem.title}"`}
            className="min-h-[44px] min-w-[44px] -mr-1 -mt-1 flex items-center justify-center rounded-xl text-[#8E8B82] hover:text-[#C4402F] dark:hover:text-[#FF7B6B] hover:bg-stone-100 dark:hover:bg-stone-800 transition shrink-0"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </article>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Create Reminder Column */}
      <div className="lg:col-span-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1C1A] dark:text-[#F1EFEA]">
            Reminders
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6962] dark:text-[#A3A096]">
            Schedule date and time alerts that work offline and keep reminding until marked done.
          </p>
        </div>

        {/* Notification Permission Banner */}
        <div className="mt-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                <BellRing className="h-4 w-4 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
                <span>
                  {notificationStatus === 'granted'
                    ? 'Push notifications active'
                    : notificationStatus === 'denied'
                      ? 'Notifications blocked'
                      : notificationStatus === 'unsupported'
                        ? 'In-app alerts active'
                        : 'Enable push notifications'}
                </span>
              </div>
              <p className="mt-1 text-xs text-[#6B6962] dark:text-[#A3A096] leading-relaxed tabular-nums">
                {notificationStatus === 'granted'
                  ? `${scheduledAlertsCount} upcoming alert${scheduledAlertsCount === 1 ? '' : 's'} scheduled on this device.`
                  : notificationStatus === 'denied'
                    ? 'Allow notifications for My Day in your browser or iOS/Android settings.'
                    : notificationStatus === 'unsupported'
                      ? 'Install My Day to your iOS Home Screen (Safari → Share → Add to Home Screen) to unlock local notifications.'
                      : 'Allow local notifications so My Day can trigger alerts for classes, tasks, and challenges.'}
              </p>
            </div>
            {notificationStatus === 'default' && (
              <button
                type="button"
                onClick={onRequestNotifications}
                className="min-h-[40px] rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap shrink-0"
              >
                Enable
              </button>
            )}
          </div>
          {notificationStatus === 'granted' && (
            <div className="mt-3 pt-3 border-t border-stone-100 dark:border-stone-800 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleTest}
                className="min-h-[36px] rounded-xl border border-stone-200 dark:border-stone-700 px-3 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
              >
                Test now
              </button>
              <button
                type="button"
                onClick={handleDelayedTest}
                className="min-h-[36px] rounded-xl border border-stone-200 dark:border-stone-700 px-3 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
              >
                5s background test
              </button>
            </div>
          )}
          {testFeedback && (
            <p className="mt-2 text-xs font-medium text-[#2563EB] dark:text-[#78A6FF]">
              {testFeedback}
            </p>
          )}
        </div>

        {/* New Reminder Form */}
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
            New date &amp; time reminder
          </h2>

          <div>
            <label
              htmlFor="rem-title"
              className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096]"
            >
              Title
            </label>
            <input
              id="rem-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFormError('');
              }}
              placeholder="e.g., Submit Digital Logic lab record"
              maxLength={140}
              className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82]"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096] mb-1.5">
              Quick time
            </div>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPreset(1)}
                className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition"
              >
                In 1m
              </button>
              <button
                type="button"
                onClick={() => setPreset(5)}
                className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition"
              >
                In 5m
              </button>
              <button
                type="button"
                onClick={() => setPreset(15)}
                className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition"
              >
                In 15m
              </button>
              <button
                type="button"
                onClick={() => setPreset(60)}
                className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition"
              >
                In 1 hr
              </button>
              <button
                type="button"
                onClick={() => setPreset(undefined, 20, 0)}
                className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition"
              >
                Tonight 8 PM
              </button>
              <button
                type="button"
                onClick={() => setPreset(undefined, 9, 1)}
                className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition"
              >
                Tomorrow 9 AM
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">Date</span>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">Time</span>
              <input
                type="time"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                Category
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ReminderCategory)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
              >
                <option value="study">Study</option>
                <option value="class">Class</option>
                <option value="exam">Exam</option>
                <option value="personal">Personal</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">Repeat</span>
              <select
                value={repeat}
                onChange={(e) => setRepeat(e.target.value as RepeatRule)}
                className="mt-1 w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
              >
                <option value="none">Once</option>
                <option value="daily">Daily</option>
                <option value="weekdays">Weekdays</option>
                <option value="weekly">Weekly</option>
              </select>
            </label>
          </div>

          <NagIntervalControl
            enabled={nagEnabled}
            minutes={nagMinutes}
            onChangeEnabled={setNagEnabled}
            onChangeMinutes={setNagMinutes}
          />

          <div>
            <label
              htmlFor="rem-notes"
              className="block text-xs font-medium text-[#6B6962] dark:text-[#A3A096]"
            >
              Notes (optional)
            </label>
            <input
              id="rem-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Room number, syllabus topics, or checklist..."
              maxLength={200}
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
            <span>Schedule reminder</span>
          </button>
        </form>
      </div>

      {/* Scheduled Reminders Feed Column */}
      <div className="lg:col-span-7 space-y-6">
        {overdue.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#C4402F] dark:text-[#FF7B6B]">
              Due &amp; Overdue ({overdue.length})
            </h2>
            <div className="space-y-3">{overdue.map((r) => renderReminderCard(r, true))}</div>
          </section>
        )}

        <section className="space-y-3">
          <h2 className="text-sm font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
            Upcoming ({upcoming.length})
          </h2>
          {upcoming.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] px-6 py-10 text-center">
              <Bell className="h-6 w-6 mx-auto text-[#8E8B82]" aria-hidden="true" />
              <p className="mt-2.5 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                No upcoming reminders scheduled
              </p>
              <p className="mt-1 text-xs text-[#6B6962] dark:text-[#A3A096]">
                Set a reminder for assignments, exams, or study sessions on the left.
              </p>
            </div>
          ) : (
            <div className="space-y-3">{upcoming.map((r) => renderReminderCard(r, false))}</div>
          )}
        </section>

        {completed.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-bold text-[#6B6962] dark:text-[#A3A096]">
              Completed ({completed.length})
            </h2>
            <div className="space-y-3">{completed.map((r) => renderReminderCard(r, false))}</div>
          </section>
        )}
      </div>
    </div>
  );
};
