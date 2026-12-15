import React, { useMemo, useState } from 'react';
import { Bell, BellRing, CalendarClock, Clock, Plus, Trash2, X } from 'lucide-react';
import type { RepeatRule, TodoItem } from '../types';
import {
  combineDateAndTimeToIso,
  formatReminderDateTime,
  toLocalDateTimeInputValues,
} from '../utils/notifications';
import { NagIntervalControl } from './NagIntervalControl';
import { PostponePanel } from './PostponeControl';

interface TodoViewProps {
  now: Date;
  todos: TodoItem[];
  onAddTodo: (
    text: string,
    reminderAt?: string,
    repeat?: RepeatRule,
    nagIntervalMinutes?: number
  ) => void;
  onToggleTodo: (id: string) => void;
  onDeleteTodo: (id: string) => void;
  onPostponeTodo: (id: string, minutes: number) => void;
  onPostponeTodoToIso: (id: string, iso: string) => void;
  onUpdateTodoReminder: (
    id: string,
    reminderAt?: string,
    repeat?: RepeatRule,
    nagIntervalMinutes?: number
  ) => void;
  onClearCompleted: () => void;
}

type FilterMode = 'all' | 'active' | 'done';

export const TodoView: React.FC<TodoViewProps> = ({
  now,
  todos,
  onAddTodo,
  onToggleTodo,
  onDeleteTodo,
  onPostponeTodo,
  onPostponeTodoToIso,
  onUpdateTodoReminder,
  onClearCompleted,
}) => {
  const [text, setText] = useState('');
  const [filter, setFilter] = useState<FilterMode>('all');
  const [attachReminder, setAttachReminder] = useState(false);
  const [remDate, setRemDate] = useState(() => {
    const d = new Date(Date.now() + 5 * 60 * 1000);
    return toLocalDateTimeInputValues(d).date;
  });
  const [remTime, setRemTime] = useState(() => {
    const d = new Date(Date.now() + 5 * 60 * 1000);
    return toLocalDateTimeInputValues(d).time;
  });
  const [repeat, setRepeat] = useState<RepeatRule>('none');
  const [nagEnabled, setNagEnabled] = useState(true);
  const [nagMinutes, setNagMinutes] = useState<number>(5);

  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [postponeOpenId, setPostponeOpenId] = useState<string | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editRepeat, setEditRepeat] = useState<RepeatRule>('none');
  const [editNagEnabled, setEditNagEnabled] = useState(true);
  const [editNagMinutes, setEditNagMinutes] = useState<number>(5);

  const leftCount = useMemo(() => todos.filter((t) => !t.done).length, [todos]);
  const completedCount = todos.length - leftCount;

  const filteredTodos = useMemo(
    () =>
      todos.filter((t) => {
        if (filter === 'active') return !t.done;
        if (filter === 'done') return t.done;
        return true;
      }),
    [todos, filter]
  );

  const scheduledTaskReminders = useMemo(
    () =>
      todos
        .filter((t) => !t.done && t.reminderAt)
        .sort(
          (a, b) =>
            new Date(a.reminderAt!).getTime() - new Date(b.reminderAt!).getTime()
        ),
    [todos]
  );

  const applyQuickPreset = (minutesFromNow?: number, targetHour?: number, addDays = 0) => {
    const d = new Date();
    if (minutesFromNow !== undefined) {
      d.setMinutes(d.getMinutes() + minutesFromNow);
    } else if (targetHour !== undefined) {
      d.setDate(d.getDate() + addDays);
      d.setHours(targetHour, 0, 0, 0);
    }
    const vals = toLocalDateTimeInputValues(d);
    setRemDate(vals.date);
    setRemTime(vals.time);
    setAttachReminder(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;

    let reminderIso: string | undefined;
    if (attachReminder) {
      reminderIso = combineDateAndTimeToIso(remDate, remTime) || undefined;
    }

    onAddTodo(
      trimmed,
      reminderIso,
      attachReminder ? repeat : 'none',
      attachReminder && nagEnabled ? nagMinutes : 0
    );
    setText('');
    setAttachReminder(false);
    setRepeat('none');
    setNagEnabled(true);
    setNagMinutes(5);
  };

  const openReminderEditor = (todo: TodoItem) => {
    setPostponeOpenId(null);
    const base = todo.reminderAt
      ? new Date(todo.reminderAt)
      : new Date(Date.now() + 5 * 60 * 1000);
    const vals = toLocalDateTimeInputValues(base);
    setEditDate(vals.date);
    setEditTime(vals.time);
    setEditRepeat(todo.repeat || 'none');
    const hasNag = Boolean(todo.nagIntervalMinutes && todo.nagIntervalMinutes > 0);
    setEditNagEnabled(todo.reminderAt ? hasNag : true);
    setEditNagMinutes(todo.nagIntervalMinutes || 5);
    setEditingReminderId(todo.id);
  };

  const saveReminderEditor = (todoId: string) => {
    const iso = combineDateAndTimeToIso(editDate, editTime);
    if (iso) {
      onUpdateTodoReminder(
        todoId,
        iso,
        editRepeat,
        editNagEnabled ? editNagMinutes : 0
      );
    }
    setEditingReminderId(null);
  };

  const getNextNagHint = (todo: TodoItem): string | null => {
    if (todo.done || !todo.nagIntervalMinutes || !todo.notifiedAt) return null;
    const nextMs = new Date(todo.notifiedAt).getTime() + todo.nagIntervalMinutes * 60_000;
    const minsLeft = Math.max(1, Math.ceil((nextMs - now.getTime()) / 60_000));
    return `Next follow-up in ${minsLeft}m`;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-8">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1D1C1A] dark:text-[#F1EFEA]">
            To-Do
          </h1>
          <p className="mt-1.5 text-sm text-[#6B6962] dark:text-[#A3A096] tabular-nums">
            {todos.length > 0
              ? `${leftCount} of ${todos.length} left`
              : 'Nothing yet. Add your first task.'}
          </p>
        </div>

        {/* Add Task Form */}
        <form
          onSubmit={handleSubmit}
          className="mt-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-4"
        >
          <div className="flex gap-2">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="What needs doing?"
              maxLength={200}
              autoComplete="off"
              className="flex-1 min-w-0 min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3.5 py-2.5 text-sm sm:text-base text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8E8B82]"
            />
            <button
              type="button"
              onClick={() => {
                if (!attachReminder) {
                  const d = new Date(Date.now() + 5 * 60 * 1000);
                  const vals = toLocalDateTimeInputValues(d);
                  setRemDate(vals.date);
                  setRemTime(vals.time);
                }
                setAttachReminder((prev) => !prev);
              }}
              aria-label="Attach date and time reminder"
              aria-pressed={attachReminder}
              className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border transition shrink-0 ${
                attachReminder
                  ? 'border-[#2563EB] bg-[#EBF2FF] dark:bg-[#19243B] text-[#2563EB] dark:text-[#78A6FF]'
                  : 'border-stone-200 dark:border-stone-700 text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]'
              }`}
            >
              <CalendarClock className="h-5 w-5" aria-hidden="true" />
            </button>
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 sm:px-5 text-sm font-semibold text-white hover:bg-[#1D4ED8] active:scale-[0.98] transition whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add</span>
            </button>
          </div>

          {attachReminder && (
            <div className="mt-3 pt-3 border-t border-stone-200 dark:border-stone-800 space-y-3">
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => applyQuickPreset(5)}
                  className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition whitespace-nowrap"
                >
                  In 5m
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(15)}
                  className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition whitespace-nowrap"
                >
                  In 15m
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(60)}
                  className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition whitespace-nowrap"
                >
                  In 1 hr
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(undefined, 18, 0)}
                  className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition whitespace-nowrap"
                >
                  Today 6 PM
                </button>
                <button
                  type="button"
                  onClick={() => applyQuickPreset(undefined, 9, 1)}
                  className="min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] transition whitespace-nowrap"
                >
                  Tomorrow 9 AM
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <label className="block">
                  <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                    Date
                  </span>
                  <input
                    type="date"
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                    Time
                  </span>
                  <input
                    type="time"
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096]">
                    Schedule repeat
                  </span>
                  <select
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as RepeatRule)}
                    className="mt-1 w-full min-h-[42px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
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
            </div>
          )}
        </form>

        {/* Task List */}
        <ul className="mt-5 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] divide-y divide-stone-100 dark:divide-stone-800 overflow-hidden">
          {filteredTodos.length === 0 ? (
            <li className="px-6 py-10 text-center text-sm text-[#6B6962] dark:text-[#A3A096]">
              {todos.length > 0 ? 'No tasks in this view.' : 'All clear.'}
            </li>
          ) : (
            filteredTodos.map((todo) => {
              const isOverdue =
                !todo.done &&
                todo.reminderAt &&
                new Date(todo.reminderAt).getTime() <= now.getTime();
              const isEditing = editingReminderId === todo.id;
              const isPostponing = postponeOpenId === todo.id;
              const nextNagHint = getNextNagHint(todo);

              return (
                <li key={todo.id} className="p-3.5 sm:p-4">
                  <div className="flex items-start gap-3">
                    <label className="min-h-[44px] min-w-[32px] -my-2 flex items-center justify-center shrink-0">
                      <input
                        type="checkbox"
                        checked={todo.done}
                        onChange={() => onToggleTodo(todo.id)}
                        aria-label={`Mark "${todo.text}" as ${todo.done ? 'incomplete' : 'done'}`}
                        className="h-5 w-5 rounded border-stone-300 dark:border-stone-600 accent-[#2563EB]"
                      />
                    </label>

                    <div className="min-w-0 flex-1 py-0.5">
                      <p
                        className={`text-sm sm:text-base break-words ${
                          todo.done
                            ? 'line-through text-[#8E8B82] dark:text-[#78756C]'
                            : 'text-[#1D1C1A] dark:text-[#F1EFEA]'
                        }`}
                      >
                        {todo.text}
                      </p>
                      {todo.reminderAt && (
                        <div
                          className={`mt-1 text-xs tabular-nums flex flex-wrap items-center gap-x-1.5 gap-y-0.5 ${
                            isOverdue
                              ? 'text-[#C4402F] dark:text-[#FF7B6B] font-medium'
                              : 'text-[#2563EB] dark:text-[#78A6FF]'
                          }`}
                        >
                          <span>
                            {isOverdue ? 'Overdue · ' : 'Reminder · '}
                            {formatReminderDateTime(todo.reminderAt, now)}
                          </span>
                          {todo.repeat && todo.repeat !== 'none' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="capitalize">{todo.repeat}</span>
                            </>
                          )}
                          {!todo.done &&
                            todo.nagIntervalMinutes &&
                            todo.nagIntervalMinutes > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {nextNagHint
                                    ? `${nextNagHint} (every ${todo.nagIntervalMinutes}m)`
                                    : `Every ${todo.nagIntervalMinutes}m until done`}
                                </span>
                              </>
                            )}
                        </div>
                      )}

                      {!todo.done && todo.reminderAt && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingReminderId(null);
                              setPostponeOpenId(isPostponing ? null : todo.id);
                            }}
                            className="min-h-[32px] inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 text-xs font-medium text-[#57554F] dark:text-[#C4C1B8] hover:border-[#2563EB] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA] transition whitespace-nowrap"
                          >
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Postpone</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0 -my-1">
                      <button
                        type="button"
                        onClick={() =>
                          isEditing ? setEditingReminderId(null) : openReminderEditor(todo)
                        }
                        aria-label="Set or edit reminder"
                        title="Set date, time & repeat-until-done alert"
                        className={`min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl transition ${
                          todo.reminderAt
                            ? 'text-[#2563EB] dark:text-[#78A6FF] hover:bg-[#EBF2FF] dark:hover:bg-[#19243B]'
                            : 'text-[#8E8B82] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA] hover:bg-stone-100 dark:hover:bg-stone-800'
                        }`}
                      >
                        {todo.nagIntervalMinutes && todo.nagIntervalMinutes > 0 && !todo.done ? (
                          <BellRing className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Bell className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteTodo(todo.id)}
                        aria-label="Delete task"
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#8E8B82] hover:text-[#C4402F] dark:hover:text-[#FF7B6B] hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {isPostponing && todo.reminderAt && (
                    <div className="ml-8">
                      <PostponePanel
                        baseIso={todo.reminderAt}
                        onPostponeMinutes={(mins) => onPostponeTodo(todo.id, mins)}
                        onPostponeToIso={(iso) => onPostponeTodoToIso(todo.id, iso)}
                        onClose={() => setPostponeOpenId(null)}
                      />
                    </div>
                  )}

                  {isEditing && (
                    <div className="mt-3 ml-8 p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                          Task reminder schedule
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditingReminderId(null)}
                          aria-label="Close reminder editor"
                          className="p-1 text-[#6B6962] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="date"
                          value={editDate}
                          onChange={(e) => setEditDate(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                        />
                        <input
                          type="time"
                          value={editTime}
                          onChange={(e) => setEditTime(e.target.value)}
                          className="min-h-[40px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                        />
                        <select
                          value={editRepeat}
                          onChange={(e) => setEditRepeat(e.target.value as RepeatRule)}
                          className="min-h-[40px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA]"
                        >
                          <option value="none">Once</option>
                          <option value="daily">Daily</option>
                          <option value="weekdays">Weekdays</option>
                          <option value="weekly">Weekly</option>
                        </select>
                      </div>

                      <NagIntervalControl
                        enabled={editNagEnabled}
                        minutes={editNagMinutes}
                        onChangeEnabled={setEditNagEnabled}
                        onChangeMinutes={setEditNagMinutes}
                      />

                      <div className="flex items-center justify-between gap-2 pt-1 border-t border-stone-200 dark:border-stone-800">
                        {todo.reminderAt ? (
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateTodoReminder(todo.id, undefined, 'none', 0);
                              setEditingReminderId(null);
                            }}
                            className="text-xs font-medium text-[#C4402F] dark:text-[#FF7B6B] hover:underline"
                          >
                            Remove reminder
                          </button>
                        ) : (
                          <span />
                        )}
                        <button
                          type="button"
                          onClick={() => saveReminderEditor(todo.id)}
                          className="min-h-[36px] rounded-lg bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition"
                        >
                          Save reminder
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })
          )}
        </ul>

        {/* Filter Bar */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-stone-200/70 dark:bg-[#1E1E1C] border border-stone-200/80 dark:border-stone-800">
            {(['all', 'active', 'done'] as FilterMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setFilter(mode)}
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold capitalize transition whitespace-nowrap ${
                  filter === mode
                    ? 'bg-white dark:bg-[#2C2C29] text-[#1D1C1A] dark:text-[#F1EFEA] shadow-2xs'
                    : 'text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>

          {completedCount > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              className="min-h-[36px] px-2 text-xs font-medium text-[#6B6962] dark:text-[#A3A096] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA] underline underline-offset-4 transition"
            >
              Clear completed ({completedCount})
            </button>
          )}
        </div>
      </div>

      {/* Desktop Companion Column */}
      <aside className="lg:col-span-4 space-y-5">
        <section className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5">
          <h2 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
            Tasks with reminders
          </h2>
          {scheduledTaskReminders.length === 0 ? (
            <p className="mt-2.5 text-sm text-[#6B6962] dark:text-[#A3A096]">
              Tap the calendar-clock icon when adding a task to set a reminder that keeps notifying
              you every 5 minutes (or your custom interval) until you mark it done.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-stone-100 dark:divide-stone-800">
              {scheduledTaskReminders.map((t) => (
                <li key={t.id} className="py-2.5 first:pt-0 last:pb-0">
                  <div className="text-sm font-medium text-[#1D1C1A] dark:text-[#F1EFEA] break-words">
                    {t.text}
                  </div>
                  <div className="mt-0.5 text-xs text-[#2563EB] dark:text-[#78A6FF] tabular-nums">
                    {formatReminderDateTime(t.reminderAt!, now)}
                    {t.nagIntervalMinutes ? ` · Every ${t.nagIntervalMinutes}m until done` : ''}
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
