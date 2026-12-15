import React, { useState } from 'react';
import { Clock, X } from 'lucide-react';
import { combineDateAndTimeToIso, toLocalDateTimeInputValues } from '../utils/notifications';

interface PostponePanelProps {
  baseIso?: string;
  allowTomorrow?: boolean;
  allowCustomDate?: boolean;
  onPostponeMinutes: (minutes: number) => void;
  onPostponeToIso?: (iso: string) => void;
  onClose: () => void;
}

export const PostponePanel: React.FC<PostponePanelProps> = ({
  baseIso,
  allowTomorrow = true,
  allowCustomDate = true,
  onPostponeMinutes,
  onPostponeToIso,
  onClose,
}) => {
  const initial = toLocalDateTimeInputValues(
    baseIso && new Date(baseIso).getTime() > Date.now()
      ? new Date(baseIso)
      : new Date(Date.now() + 30 * 60 * 1000)
  );
  const [customMins, setCustomMins] = useState('20');
  const [customDate, setCustomDate] = useState(initial.date);
  const [customTime, setCustomTime] = useState(initial.time);

  const handleApplyCustomMinutes = () => {
    const parsed = Math.max(1, Math.min(10080, parseInt(customMins, 10) || 5));
    onPostponeMinutes(parsed);
    onClose();
  };

  const handleApplyTomorrow = () => {
    const base = baseIso ? new Date(baseIso) : new Date();
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(base.getHours(), base.getMinutes(), 0, 0);
    if (onPostponeToIso) {
      onPostponeToIso(tomorrow.toISOString());
    } else {
      const diffMins = Math.max(1, Math.round((tomorrow.getTime() - Date.now()) / 60_000));
      onPostponeMinutes(diffMins);
    }
    onClose();
  };

  const handleApplyDateTime = () => {
    const iso = combineDateAndTimeToIso(customDate, customTime);
    if (!iso) return;
    if (onPostponeToIso) {
      onPostponeToIso(iso);
    } else {
      const diffMins = Math.max(1, Math.round((new Date(iso).getTime() - Date.now()) / 60_000));
      onPostponeMinutes(diffMins);
    }
    onClose();
  };

  return (
    <div className="mt-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#141413] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
          <Clock className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
          <span>Postpone reminder</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close postpone options"
          className="p-1 rounded-lg text-[#6B6962] hover:text-[#1D1C1A] dark:hover:text-[#F1EFEA]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[5, 10, 15, 30, 60].map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              onPostponeMinutes(m);
              onClose();
            }}
            className="min-h-[34px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-xs font-semibold tabular-nums text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition"
          >
            {m === 60 ? '+1 hr' : `+${m}m`}
          </button>
        ))}
        {allowTomorrow && (
          <button
            type="button"
            onClick={handleApplyTomorrow}
            className="min-h-[34px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition"
          >
            Tomorrow
          </button>
        )}
      </div>

      {/* Custom minutes postpone */}
      <div className="flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={10080}
          value={customMins}
          onChange={(e) => setCustomMins(e.target.value)}
          aria-label="Custom postpone minutes"
          className="w-20 min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-xs font-semibold tabular-nums text-[#1D1C1A] dark:text-[#F1EFEA]"
        />
        <span className="text-xs text-[#6B6962] dark:text-[#A3A096]">minutes later</span>
        <button
          type="button"
          onClick={handleApplyCustomMinutes}
          className="ml-auto min-h-[36px] rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap"
        >
          Postpone
        </button>
      </div>

      {/* Custom date & time postpone */}
      {allowCustomDate && onPostponeToIso && (
        <div className="pt-2 border-t border-stone-200 dark:border-stone-800 flex flex-wrap items-center gap-2">
          <input
            type="date"
            value={customDate}
            onChange={(e) => setCustomDate(e.target.value)}
            className="flex-1 min-w-[120px] min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-xs text-[#1D1C1A] dark:text-[#F1EFEA]"
          />
          <input
            type="time"
            value={customTime}
            onChange={(e) => setCustomTime(e.target.value)}
            className="min-w-[105px] min-h-[36px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-2.5 text-xs text-[#1D1C1A] dark:text-[#F1EFEA]"
          />
          <button
            type="button"
            onClick={handleApplyDateTime}
            className="min-h-[36px] rounded-lg border border-[#2563EB] px-3 text-xs font-semibold text-[#2563EB] dark:text-[#78A6FF] hover:bg-[#EBF2FF] dark:hover:bg-[#19243B] transition whitespace-nowrap"
          >
            Set time
          </button>
        </div>
      )}
    </div>
  );
};
