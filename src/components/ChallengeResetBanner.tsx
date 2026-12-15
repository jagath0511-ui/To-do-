import React from 'react';
import { AlertCircle, Check, X } from 'lucide-react';
import type { ChallengeItem } from '../types';
import type { ChallengeStreakStats } from '../utils/challengeStreaks';

export interface MissedChallengeNotice {
  ch: ChallengeItem;
  stats: ChallengeStreakStats;
}

interface ChallengeResetBannerProps {
  items: MissedChallengeNotice[];
  onStartDayOne: (id: string) => void;
  onDismissOne: (id: string) => void;
  onDismissAll: () => void;
}

export const ChallengeResetBanner: React.FC<ChallengeResetBannerProps> = ({
  items,
  onStartDayOne,
  onDismissOne,
  onDismissAll,
}) => {
  if (items.length === 0) return null;

  if (items.length === 1) {
    const { ch, stats } = items[0];
    return (
      <section
        role="status"
        aria-live="polite"
        className="mb-6 rounded-2xl border border-[#C4402F]/30 dark:border-[#FF7B6B]/30 bg-[#FDECE9] dark:bg-[#2F1A18] p-4 sm:p-4.5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0 flex-1">
            <AlertCircle
              className="h-5 w-5 shrink-0 mt-0.5 text-[#B43828] dark:text-[#FF9588]"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#8E261A] dark:text-[#FFD2CC]">
                You didn’t check in yesterday — “{ch.title}” streak auto-reset to Day 0
              </p>
              <p className="mt-0.5 text-xs text-[#9F2E20] dark:text-[#FFA89D] tabular-nums">
                Check in today to start fresh on Day 1. Your best streak ({stats.bestStreak}d) and
                calendar history are saved.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onStartDayOne(ch.id)}
                  className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Complete Day 1</span>
                </button>
                <button
                  type="button"
                  onClick={() => onDismissOne(ch.id)}
                  className="min-h-[44px] inline-flex items-center rounded-xl border border-[#C4402F]/25 dark:border-[#FF7B6B]/30 bg-white/80 dark:bg-[#1E1E1C] px-3.5 text-xs font-semibold text-[#8E261A] dark:text-[#FFD2CC] hover:bg-white dark:hover:bg-[#282825] transition whitespace-nowrap"
                >
                  Dismiss
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismissOne(ch.id)}
            aria-label={`Dismiss auto-reset notice for ${ch.title}`}
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#9F2E20] dark:text-[#FFA89D] hover:bg-black/5 dark:hover:bg-white/10 transition shrink-0"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      role="status"
      aria-live="polite"
      className="mb-6 rounded-2xl border border-[#C4402F]/30 dark:border-[#FF7B6B]/30 bg-[#FDECE9] dark:bg-[#2F1A18] p-4 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <AlertCircle
            className="h-5 w-5 shrink-0 mt-0.5 text-[#B43828] dark:text-[#FF9588]"
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-[#8E261A] dark:text-[#FFD2CC] tabular-nums">
              You didn’t check in yesterday on {items.length} challenges — streaks auto-reset to Day 0
            </p>
            <p className="mt-0.5 text-xs text-[#9F2E20] dark:text-[#FFA89D]">
              Start Day 1 fresh anytime today. Your best streaks and calendar history are preserved.
            </p>

            <ul className="mt-3 divide-y divide-[#C4402F]/15 dark:divide-[#FF7B6B]/15">
              {items.map(({ ch, stats }) => (
                <li
                  key={ch.id}
                  className="py-2 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-semibold text-[#8E261A] dark:text-[#FFD2CC] truncate">
                      {ch.title}
                    </div>
                    <div className="text-[11px] text-[#9F2E20] dark:text-[#FFA89D] tabular-nums">
                      Reset to Day 0 · Best saved: {stats.bestStreak}d
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onStartDayOne(ch.id)}
                    className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap shrink-0"
                  >
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Day 1</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismissAll}
          className="min-h-[44px] inline-flex items-center gap-1 rounded-xl px-2.5 text-xs font-semibold text-[#8E261A] dark:text-[#FFD2CC] hover:bg-black/5 dark:hover:bg-white/10 transition whitespace-nowrap shrink-0"
        >
          <span>Dismiss</span>
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
};
