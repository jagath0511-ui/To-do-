import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Cloud,
  Copy,
  LogIn,
  LogOut,
  Share2,
  Upload,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from './ContactsDrawer';

interface AuthMenuProps {
  user: User | null;
  authReady: boolean;
  authBusy: boolean;
  authError: string | null;
  localGuestCount: number;
  cloudItemCount: number;
  onSignIn: () => Promise<boolean>;
  onSignOut: () => Promise<void>;
  onImportLocal: () => Promise<void>;
  onOpenContacts: () => void;
  compact?: boolean;
}

function getInitials(user: User): string {
  const name = user.displayName || user.email || 'U';
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export const AuthMenu: React.FC<AuthMenuProps> = ({
  user,
  authReady,
  authBusy,
  authError,
  localGuestCount,
  cloudItemCount,
  onSignIn,
  onSignOut,
  onImportLocal,
  onOpenContacts,
  compact = false,
}) => {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [importing, setImporting] = useState(false);

  const handleCopyInvite = async () => {
    const shareUrl = window.location.origin;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'My Day — Timetable, Tasks & Challenges',
          text: 'Use My Day to track classes, reminders, and daily challenges. Sign in with Google to save your own schedule.',
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore cancelled native share sheet
    }
  };

  const handleImport = async () => {
    setImporting(true);
    try {
      await onImportLocal();
    } finally {
      setImporting(false);
    }
  };

  if (!authReady) {
    return (
      <div
        aria-hidden="true"
        className="h-10 w-20 rounded-xl bg-stone-200/70 dark:bg-stone-800/70 animate-pulse shrink-0"
      />
    );
  }

  return (
    <>
      {user ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Account and sync"
          className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition shrink-0 ${
            compact ? 'px-2.5 py-1.5' : 'px-3 py-1.5'
          }`}
        >
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt=""
              referrerPolicy="no-referrer"
              className="h-6 w-6 rounded-full object-cover shrink-0"
            />
          ) : (
            <span className="h-6 w-6 rounded-full bg-[#2563EB] text-white text-[11px] font-bold flex items-center justify-center shrink-0">
              {getInitials(user)}
            </span>
          )}
          {!compact && (
            <span className="text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] max-w-[110px] truncate">
              {user.displayName?.split(' ')[0] || 'Account'}
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={`min-h-[44px] inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] font-semibold transition whitespace-nowrap shrink-0 ${
            compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-sm'
          }`}
        >
          <LogIn className="h-4 w-4 text-[#2563EB] dark:text-[#6B9BFF] shrink-0" aria-hidden="true" />
          <span>Sign in</span>
        </button>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="account-modal-title"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-6 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1.5 rounded-full bg-stone-300 dark:bg-stone-700 mx-auto mb-5 sm:hidden" />

            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                {user?.photoURL ? (
                  <img
                    src={user.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    className="h-11 w-11 rounded-full object-cover shrink-0 border border-stone-200 dark:border-stone-700"
                  />
                ) : (
                  <div className="h-11 w-11 rounded-full bg-[#2563EB]/10 dark:bg-[#6B9BFF]/15 text-[#2563EB] dark:text-[#78A6FF] flex items-center justify-center shrink-0">
                    <UserIcon className="h-5 w-5" aria-hidden="true" />
                  </div>
                )}
                <div className="min-w-0">
                  <h2
                    id="account-modal-title"
                    className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA] truncate"
                  >
                    {user ? user.displayName || 'Signed in' : 'Sign in to My Day'}
                  </h2>
                  <p className="text-xs text-[#6B6962] dark:text-[#A3A096] truncate">
                    {user
                      ? user.email
                      : 'Each person gets private cloud sync and Google Contacts access.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close account menu"
                className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 flex items-center justify-center rounded-xl text-[#6B6962] dark:text-[#A3A096] hover:bg-stone-100 dark:hover:bg-stone-800 transition"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {authError && (
              <div className="mt-4 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
                {authError}
              </div>
            )}

            {user ? (
              <div className="mt-5 space-y-3">
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#151514] p-3.5 flex items-start gap-3">
                  <Cloud
                    className="h-4 w-4 text-[#2563EB] dark:text-[#78A6FF] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <p className="text-xs leading-relaxed text-[#57554F] dark:text-[#B8B5AC]">
                    Your tasks, reminders, challenges, and class alerts are synced privately to
                    your Google account and cached offline on this device.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenContacts();
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1A1A18] px-4 py-2.5 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition"
                >
                  <Users className="h-4 w-4 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
                  Open Google Contacts
                </button>

                {localGuestCount > 0 && cloudItemCount === 0 && (
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleImport}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-[#2563EB]/30 dark:border-[#6B9BFF]/40 bg-[#2563EB]/5 dark:bg-[#6B9BFF]/10 px-4 py-2.5 text-sm font-semibold text-[#2563EB] dark:text-[#78A6FF] hover:bg-[#2563EB]/10 transition disabled:opacity-60"
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    {importing
                      ? 'Importing...'
                      : `Import ${localGuestCount} saved device item${localGuestCount === 1 ? '' : 's'}`}
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1A1A18] px-4 py-2.5 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      Link copied for friends
                    </>
                  ) : (
                    <>
                      {typeof navigator !== 'undefined' && 'share' in navigator ? (
                        <Share2 className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Copy className="h-4 w-4" aria-hidden="true" />
                      )}
                      Share app link with friends
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={authBusy}
                  onClick={async () => {
                    await onSignOut();
                    setOpen(false);
                  }}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 dark:border-stone-800 px-4 py-2.5 text-sm font-semibold text-[#6B6962] dark:text-[#A3A096] hover:text-red-600 dark:hover:text-red-400 hover:border-red-200 dark:hover:border-red-900/60 transition disabled:opacity-60"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sign out
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <GoogleSignInButton
                  disabled={authBusy}
                  label={authBusy ? 'Signing in...' : 'Sign in with Google'}
                  onClick={async () => {
                    const ok = await onSignIn();
                    if (ok) setOpen(false);
                  }}
                />

                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 px-4 py-2.5 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                      Link copied for friends
                    </>
                  ) : (
                    <>
                      <Share2 className="h-4 w-4" aria-hidden="true" />
                      Share app link with friends
                    </>
                  )}
                </button>

                <p className="text-center text-xs text-[#6B6962] dark:text-[#A3A096]">
                  Works offline even without signing in. Sign in to sync across devices and browse
                  Google Contacts.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
};
