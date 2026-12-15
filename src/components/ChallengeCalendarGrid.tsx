import React, { useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { getLocalDateKey } from '../utils/challengeStreaks';

interface ChallengeCalendarGridProps {
  completedDates: string[];
  startDateKey: string;
  todayKey: string;
  now: Date;
}

const WEEKDAY_HEADERS = [
  { short: 'S', full: 'Sunday' },
  { short: 'M', full: 'Monday' },
  { short: 'T', full: 'Tuesday' },
  { short: 'W', full: 'Wednesday' },
  { short: 'T', full: 'Thursday' },
  { short: 'F', full: 'Friday' },
  { short: 'S', full: 'Saturday' },
];

export const ChallengeCalendarGrid: React.FC<ChallengeCalendarGridProps> = ({
  completedDates,
  startDateKey,
  todayKey,
  now,
}) => {
  const [viewYear, setViewYear] = useState<number>(() => now.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => now.getMonth());

  const completedSet = useMemo(() => new Set(completedDates), [completedDates]);

  const monthData = useMemo(() => {
    const firstOfMonth = new Date(viewYear, viewMonth, 1);
    const firstWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const monthLabel = firstOfMonth.toLocaleDateString([], {
      month: 'long',
      year: 'numeric',
    });

    let completedInMonth = 0;
    let missedInMonth = 0;

    const cells: Array<
      | { kind: 'empty'; key: string }
      | {
          kind: 'day';
          key: string;
          dayNum: number;
          status: 'completed' | 'missed' | 'today-pending' | 'inactive';
        }
    > = [];

    for (let i = 0; i < firstWeekday; i++) {
      cells.push({ kind: 'empty', key: `empty-${i}` });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateKey = getLocalDateKey(new Date(viewYear, viewMonth, day));
      const isCompleted = completedSet.has(dateKey);
      let status: 'completed' | 'missed' | 'today-pending' | 'inactive';

      if (isCompleted) {
        status = 'completed';
        completedInMonth++;
      } else if (dateKey === todayKey) {
        status = 'today-pending';
      } else if (dateKey >= startDateKey && dateKey < todayKey) {
        status = 'missed';
        missedInMonth++;
      } else {
        status = 'inactive';
      }

      cells.push({
        kind: 'day',
        key: dateKey,
        dayNum: day,
        status,
      });
    }

    return {
      monthLabel,
      cells,
      completedInMonth,
      missedInMonth,
    };
  }, [viewYear, viewMonth, completedSet, startDateKey, todayKey]);

  const isViewingCurrentMonth =
    viewYear === now.getFullYear() && viewMonth === now.getMonth();

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleJumpToday = () => {
    setViewYear(now.getFullYear());
    setViewMonth(now.getMonth());
  };

  return (
    <div className="mt-4 rounded-xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#141413] p-3.5 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h4 className="text-sm font-bold text-[#1D1C1A] dark:text-[#F1EFEA] truncate">
            {monthData.monthLabel}
          </h4>
          {!isViewingCurrentMonth && (
            <button
              type="button"
              onClick={handleJumpToday}
              className="text-xs font-semibold text-[#2563EB] dark:text-[#78A6FF] hover:underline whitespace-nowrap"
            >
              Today
            </button>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={handlePrevMonth}
            aria-label="Previous month"
            className="min-h-[44px] min-w-[44px] -my-2 flex items-center justify-center rounded-lg text-[#57554F] dark:text-[#C4C1B8] hover:bg-stone-200/70 dark:hover:bg-stone-800 transition"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleNextMonth}
            aria-label="Next month"
            className="min-h-[44px] min-w-[44px] -my-2 flex items-center justify-center rounded-lg text-[#57554F] dark:text-[#C4C1B8] hover:bg-stone-200/70 dark:hover:bg-stone-800 transition"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Weekday headers */}
      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_HEADERS.map((d, idx) => (
          <div
            key={`${d.full}-${idx}`}
            aria-label={d.full}
            className="text-[11px] font-semibold text-[#8E8B82] dark:text-[#7A776E] py-1"
          >
            {d.short}
          </div>
        ))}
      </div>

      {/* Days grid */}
      <div className="mt-1 grid grid-cols-7 gap-1.5">
        {monthData.cells.map((cell) => {
          if (cell.kind === 'empty') {
            return <div key={cell.key} className="h-9" aria-hidden="true" />;
          }

          if (cell.status === 'completed') {
            return (
              <div
                key={cell.key}
                title={`${cell.key} — Completed`}
                aria-label={`${cell.key}, completed`}
                className="h-9 rounded-lg bg-[#2563EB] text-white flex flex-col items-center justify-center leading-none tabular-nums"
              >
                <span className="text-[11px] font-bold">{cell.dayNum}</span>
                <Check className="h-2.5 w-2.5 mt-0.5 stroke-[3]" aria-hidden="true" />
              </div>
            );
          }

          if (cell.status === 'missed') {
            return (
              <div
                key={cell.key}
                title={`${cell.key} — Missed`}
                aria-label={`${cell.key}, missed`}
                className="h-9 rounded-lg bg-[#FDECE9] dark:bg-[#3A1E1B] border border-[#C4402F]/25 dark:border-[#FF7B6B]/25 text-[#B43828] dark:text-[#FF9588] flex flex-col items-center justify-center leading-none tabular-nums"
              >
                <span className="text-[11px] font-semibold">{cell.dayNum}</span>
                <X className="h-2.5 w-2.5 mt-0.5 stroke-[2.5]" aria-hidden="true" />
              </div>
            );
          }

          if (cell.status === 'today-pending') {
            return (
              <div
                key={cell.key}
                title={`${cell.key} — Today (not checked in yet)`}
                aria-label={`${cell.key}, today, pending`}
                className="h-9 rounded-lg border-2 border-[#2563EB] dark:border-[#78A6FF] bg-white dark:bg-[#1E1E1C] text-[#2563EB] dark:text-[#78A6FF] flex flex-col items-center justify-center leading-none tabular-nums"
              >
                <span className="text-[11px] font-bold">{cell.dayNum}</span>
                <span className="text-[8px] font-semibold mt-0.5 uppercase tracking-tight">Now</span>
              </div>
            );
          }

          return (
            <div
              key={cell.key}
              title={cell.key}
              className="h-9 rounded-lg bg-white/60 dark:bg-[#1E1E1C]/60 text-[#8E8B82] dark:text-[#6B6962] flex items-center justify-center text-[11px] font-medium tabular-nums"
            >
              {cell.dayNum}
            </div>
          );
        })}
      </div>

      {/* Legend + monthly summary */}
      <div className="mt-3 pt-2.5 border-t border-stone-200/80 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6B6962] dark:text-[#A3A096] tabular-nums">
        <div className="flex flex-wrap items-center gap-3">
          <span className="inline-flex items-center gap-1">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#2563EB] text-white">
              <Check className="h-2.5 w-2.5 stroke-[3]" aria-hidden="true" />
            </span>
            <span>Completed ({monthData.completedInMonth})</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded bg-[#FDECE9] dark:bg-[#3A1E1B] border border-[#C4402F]/30 text-[#B43828] dark:text-[#FF9588]">
              <X className="h-2.5 w-2.5 stroke-[2.5]" aria-hidden="true" />
            </span>
            <span>Missed ({monthData.missedInMonth})</span>
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded border-2 border-[#2563EB] dark:border-[#78A6FF] bg-white dark:bg-[#1E1E1C]" />
            <span>Today</span>
          </span>
        </div>
        <span>Started {startDateKey}</span>
      </div>
    </div>
  );
};
