import React from 'react';
import { BellRing, Check, Clock, RefreshCw, WifiOff, X } from 'lucide-react';
import type { ActiveAlert } from '../types';

interface AlertBannerProps {
  alerts: ActiveAlert[];
  isOnline: boolean;
  updateAvailable: boolean;
  onPostpone: (alert: ActiveAlert, minutes: number) => void;
  onComplete: (alert: ActiveAlert) => void;
  onDismiss: (alertId: string) => void;
  onApplyUpdate: () => void;
}

export const AlertBanner: React.FC<AlertBannerProps> = ({
  alerts,
  isOnline,
  updateAvailable,
  onPostpone,
  onComplete,
  onDismiss,
  onApplyUpdate,
}) => {
  return (
    <>
      {!isOnline && (
        <div
          role="status"
          className="border-b border-amber-300/60 dark:border-amber-700/50 bg-amber-50 dark:bg-amber-950/60 px-4 py-2 text-xs font-medium text-amber-900 dark:text-amber-200"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-center gap-2">
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Offline mode — your timetable, tasks, reminders, and challenges are saved on this device.</span>
          </div>
        </div>
      )}

      {updateAvailable && (
        <div
          role="status"
          className="border-b border-[#2563EB]/25 bg-[#EBF2FF] dark:bg-[#19243B] px-4 py-2 text-xs font-medium text-[#1D4ED8] dark:text-[#93B8FF]"
        >
          <div className="mx-auto max-w-6xl flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>A new version of My Day is ready.</span>
            </div>
            <button
              type="button"
              onClick={onApplyUpdate}
              className="px-3 py-1 rounded-lg bg-[#2563EB] text-white font-semibold hover:bg-[#1D4ED8] transition whitespace-nowrap"
            >
              Update now
            </button>
          </div>
        </div>
      )}

      {alerts.length > 0 && (
        <div
          aria-live="assertive"
          className="fixed top-4 right-4 left-4 sm:left-auto sm:w-[410px] z-50 space-y-2.5"
        >
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-2xl border border-[#2563EB]/30 dark:border-[#6B9BFF]/35 bg-white dark:bg-[#1F1F1D] p-4 shadow-xl"
            >
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EBF2FF] dark:bg-[#1C2A45] text-[#2563EB] dark:text-[#6B9BFF]">
                  <BellRing className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[#2563EB] dark:text-[#6B9BFF]">
                    {alert.source === 'class'
                      ? 'Class reminder'
                      : alert.source === 'todo'
                        ? 'Task reminder'
                        : alert.source === 'challenge'
                          ? 'Challenge reminder'
                          : 'Reminder'}
                  </div>
                  <p className="mt-0.5 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] break-words">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B6962] dark:text-[#A3A096] break-words">
                    {alert.body}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {alert.source !== 'class' && (
                      <>
                        <button
                          type="button"
                          onClick={() => onPostpone(alert, 5)}
                          className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
                        >
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>+5m</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onPostpone(alert, 15)}
                          className="min-h-[34px] inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
                        >
                          +15m
                        </button>
                        <button
                          type="button"
                          onClick={() => onPostpone(alert, 60)}
                          className="min-h-[34px] inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] transition whitespace-nowrap"
                        >
                          +1h
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => onComplete(alert)}
                      className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 py-1 text-xs font-semibold text-white hover:bg-[#1D4ED8] transition whitespace-nowrap"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{alert.source === 'class' ? 'Got it' : 'Mark done'}</span>
                    </button>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDismiss(alert.id)}
                  aria-label="Dismiss reminder"
                  className="min-h-[36px] min-w-[36px] -mr-1 -mt-1 flex items-center justify-center rounded-lg text-[#6B6962] dark:text-[#A3A096] hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
