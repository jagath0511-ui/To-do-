import React from 'react';

const PRESET_MINUTES = [5, 10, 15, 30] as const;

interface NagIntervalControlProps {
  enabled: boolean;
  minutes: number;
  onChangeEnabled: (enabled: boolean) => void;
  onChangeMinutes: (minutes: number) => void;
  label?: string;
}

export const NagIntervalControl: React.FC<NagIntervalControlProps> = ({
  enabled,
  minutes,
  onChangeEnabled,
  onChangeMinutes,
  label = 'If not marked done, notify again every',
}) => {
  const isCustom = !PRESET_MINUTES.includes(minutes as (typeof PRESET_MINUTES)[number]);

  return (
    <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#141413] p-3 space-y-2.5">
      <label className="flex items-center gap-2.5 text-xs sm:text-sm font-medium text-[#1D1C1A] dark:text-[#F1EFEA]">
        <input
          type="checkbox"
          checked={enabled}
          onChange={(e) => onChangeEnabled(e.target.checked)}
          className="h-4 w-4 accent-[#2563EB] shrink-0"
        />
        <span>{label}</span>
      </label>

      <div className="flex flex-wrap items-center gap-1.5">
        {PRESET_MINUTES.map((mins) => {
          const active = enabled && minutes === mins;
          return (
            <button
              key={mins}
              type="button"
              disabled={!enabled}
              onClick={() => onChangeMinutes(mins)}
              className={`min-h-[34px] px-2.5 rounded-lg text-xs font-semibold tabular-nums transition ${
                active
                  ? 'bg-[#2563EB] text-white'
                  : 'border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] text-[#6B6962] dark:text-[#A3A096]'
              } disabled:opacity-40`}
            >
              {mins}m
            </button>
          );
        })}

        <div
          className={`inline-flex items-center gap-1 rounded-lg border px-2 min-h-[34px] transition ${
            enabled && isCustom
              ? 'border-[#2563EB] bg-[#EBF2FF] dark:bg-[#19243B]'
              : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C]'
          } ${!enabled ? 'opacity-40' : ''}`}
        >
          <span className="text-[11px] font-medium text-[#6B6962] dark:text-[#A3A096]">
            Custom
          </span>
          <input
            type="number"
            min={1}
            max={720}
            disabled={!enabled}
            value={minutes}
            onChange={(e) => {
              const val = Math.max(1, Math.min(720, parseInt(e.target.value, 10) || 1));
              onChangeMinutes(val);
            }}
            aria-label="Custom repeat interval in minutes"
            className="w-12 bg-transparent text-xs font-semibold tabular-nums text-center text-[#1D1C1A] dark:text-[#F1EFEA] focus:outline-none"
          />
          <span className="text-[11px] text-[#6B6962] dark:text-[#A3A096]">min</span>
        </div>
      </div>
    </div>
  );
};
