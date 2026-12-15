import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';

interface PWAInstallButtonProps {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  isAndroid: boolean;
  onInstall: () => Promise<boolean>;
  variant?: 'primary' | 'compact' | 'full';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  isInstallable,
  isInstalled,
  isIOS,
  isAndroid,
  onInstall,
  variant = 'primary',
}) => {
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await onInstall();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const label = isInstallable
    ? 'Install App'
    : isIOS
      ? 'Install on iOS'
      : isAndroid
        ? 'Install on Android'
        : 'Install App';

  const buttonClass =
    variant === 'full'
      ? 'w-full min-h-[48px] flex items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-5 py-3 text-sm font-semibold text-white hover:bg-[#1D4ED8] active:scale-[0.99] transition whitespace-nowrap'
      : variant === 'compact'
        ? 'min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1F1F1D] px-3.5 py-2 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition whitespace-nowrap shrink-0'
        : 'min-h-[44px] inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] active:scale-[0.98] transition whitespace-nowrap shrink-0';

  return (
    <>
      <button type="button" onClick={handleClick} className={buttonClass}>
        <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="install-guide-title"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#1E1E1C] border border-stone-200 dark:border-stone-800 p-6 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-stone-300 dark:bg-stone-700 mx-auto mb-5 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div>
                <h3
                  id="install-guide-title"
                  className="text-lg font-bold text-[#1D1C1A] dark:text-[#F1EFEA]"
                >
                  Install My Day on your device
                </h3>
                <p className="mt-1 text-sm text-[#6B6962] dark:text-[#A3A096]">
                  Works fully offline and enables Home Screen push reminders.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#6B6962] dark:text-[#A3A096] hover:bg-stone-100 dark:hover:bg-stone-800 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 bg-[#F7F6F3] dark:bg-[#151514]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                  <Share className="h-4 w-4 text-[#2563EB] dark:text-[#6B9BFF]" aria-hidden="true" />
                  <span>iPhone &amp; iPad (Safari)</span>
                </div>
                <ol className="mt-2.5 space-y-1.5 text-sm text-[#57554F] dark:text-[#B8B5AC] list-decimal list-inside">
                  <li>Open this page in Safari and tap the Share button.</li>
                  <li>Scroll down and tap Add to Home Screen.</li>
                  <li>Launch My Day from your Home Screen to enable iOS push alerts.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-stone-200 dark:border-stone-800 p-4 bg-[#F7F6F3] dark:bg-[#151514]">
                <div className="flex items-center gap-2 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                  <Smartphone className="h-4 w-4 text-[#2563EB] dark:text-[#6B9BFF]" aria-hidden="true" />
                  <span>Android (Chrome / Edge)</span>
                </div>
                <ol className="mt-2.5 space-y-1.5 text-sm text-[#57554F] dark:text-[#B8B5AC] list-decimal list-inside">
                  <li>Tap the browser menu button (three dots) in the top corner.</li>
                  <li>Tap Install app or Add to Home screen.</li>
                  <li>Confirm to install — updates apply automatically when online.</li>
                </ol>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-[#1D1C1A] dark:bg-[#F1EFEA] text-white dark:text-[#141413] text-sm font-semibold hover:opacity-90 transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
