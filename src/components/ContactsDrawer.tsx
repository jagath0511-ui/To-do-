import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  Cake,
  Mail,
  Phone,
  RefreshCw,
  Search,
  Share2,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ContactsAuthError,
  createGoogleContact,
  deleteGoogleContact,
  fetchGoogleContacts,
  getNextBirthdayIso,
  type GoogleContact,
} from '../services/googleContacts';
import type { ReminderCategory, RepeatRule } from '../types';

interface ContactsDrawerProps {
  open: boolean;
  onClose: () => void;
  accessToken: string | null;
  authBusy: boolean;
  onConnectGoogle: () => Promise<boolean>;
  onTokenExpired: () => void;
  onCreateContactReminder: (payload: {
    title: string;
    notes?: string;
    scheduledAt: string;
    repeat: RepeatRule;
    category: ReminderCategory;
    nagIntervalMinutes: number;
  }) => void;
}

const MONTH_NAMES = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  label?: string;
  fullWidth?: boolean;
}> = ({ onClick, disabled = false, label = 'Sign in with Google', fullWidth = true }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={onClick}
    className={`${
      fullWidth ? 'w-full' : ''
    } min-h-[48px] inline-flex items-center justify-center gap-3 rounded-xl border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#141413] px-4 py-2.5 text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] shadow-2xs hover:bg-stone-50 dark:hover:bg-[#1E1E1C] active:scale-[0.99] transition disabled:opacity-60`}
  >
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="h-5 w-5 shrink-0 block"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
      <path fill="none" d="M0 0h48v48H0z" />
    </svg>
    <span>{label}</span>
  </button>
);

export const ContactsDrawer: React.FC<ContactsDrawerProps> = ({
  open,
  onClose,
  accessToken,
  authBusy,
  onConnectGoogle,
  onTokenExpired,
  onCreateContactReminder,
}) => {
  const [contacts, setContacts] = useState<GoogleContact[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queryText, setQueryText] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  // Add contact state + mandatory explicit confirmation
  const [showAddForm, setShowAddForm] = useState(false);
  const [givenName, setGivenName] = useState('');
  const [familyName, setFamilyName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [pendingCreate, setPendingCreate] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<GoogleContact | null>(null);
  const [mutating, setMutating] = useState(false);

  const loadContacts = useCallback(async () => {
    if (!accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchGoogleContacts(accessToken);
      setContacts(list);
    } catch (err) {
      if (err instanceof ContactsAuthError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(err instanceof Error ? err.message : 'Could not load Google Contacts.');
      }
    } finally {
      setLoading(false);
    }
  }, [accessToken, onTokenExpired]);

  useEffect(() => {
    if (open && accessToken) {
      void loadContacts();
    }
  }, [open, accessToken, loadContacts]);

  const filteredContacts = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q) ||
        c.organization?.toLowerCase().includes(q)
    );
  }, [contacts, queryText]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(null), 2800);
  };

  const handleQuickRemind = (contact: GoogleContact, isBirthday = false) => {
    if (isBirthday && contact.birthday) {
      onCreateContactReminder({
        title: `${contact.displayName}'s Birthday`,
        notes: [contact.phone, contact.email].filter(Boolean).join(' · ') || 'Wish happy birthday!',
        scheduledAt: getNextBirthdayIso(contact.birthday),
        repeat: 'none',
        category: 'personal',
        nagIntervalMinutes: 15,
      });
      showToast(`Added birthday reminder for ${contact.displayName}`);
      return;
    }

    const inOneHour = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    onCreateContactReminder({
      title: `Reach out to ${contact.displayName}`,
      notes: [contact.phone, contact.email].filter(Boolean).join(' · ') || undefined,
      scheduledAt: inOneHour,
      repeat: 'none',
      category: 'personal',
      nagIntervalMinutes: 5,
    });
    showToast(`Added 1-hour reminder for ${contact.displayName}`);
  };

  const handleInviteFriend = async (contact: GoogleContact) => {
    const shareUrl = window.location.origin;
    const message = `Hey ${contact.displayName.split(' ')[0]}, I'm using My Day to track classes, reminders, and challenges. Try it here: ${shareUrl}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'My Day — Timetable & Reminders',
          text: message,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard.writeText(message);
      showToast(`Copied invite message for ${contact.displayName}`);
    } catch {
      // Ignore cancelled share
    }
  };

  const handleConfirmCreate = async () => {
    if (!accessToken || !givenName.trim()) return;
    setMutating(true);
    setError(null);
    try {
      const created = await createGoogleContact(accessToken, {
        givenName,
        familyName,
        email,
        phone,
      });
      setContacts((prev) =>
        [created, ...prev].sort((a, b) => a.displayName.localeCompare(b.displayName))
      );
      setGivenName('');
      setFamilyName('');
      setEmail('');
      setPhone('');
      setShowAddForm(false);
      setPendingCreate(false);
      showToast(`Added ${created.displayName} to Google Contacts`);
    } catch (err) {
      setPendingCreate(false);
      if (err instanceof ContactsAuthError) {
        onTokenExpired();
      }
      setError(err instanceof Error ? err.message : 'Failed to create contact.');
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!accessToken || !pendingDelete) return;
    const target = pendingDelete;
    setMutating(true);
    setError(null);
    try {
      await deleteGoogleContact(accessToken, target.resourceName);
      setContacts((prev) => prev.filter((c) => c.resourceName !== target.resourceName));
      setPendingDelete(null);
      showToast(`Removed ${target.displayName} from Google Contacts`);
    } catch (err) {
      setPendingDelete(null);
      if (err instanceof ContactsAuthError) {
        onTokenExpired();
      }
      setError(err instanceof Error ? err.message : 'Failed to delete contact.');
    } finally {
      setMutating(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contacts-drawer-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col rounded-t-3xl sm:rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="w-10 h-1.5 rounded-full bg-stone-300 dark:bg-stone-700 mx-auto mt-3 sm:hidden shrink-0" />

        {/* Header */}
        <div className="px-5 pt-4 pb-3 border-b border-stone-200 dark:border-stone-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="h-5 w-5 text-[#2563EB] dark:text-[#78A6FF] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="contacts-drawer-title"
                className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA] truncate"
              >
                Google Contacts
              </h2>
              <p className="text-xs text-[#6B6962] dark:text-[#A3A096] truncate">
                Set call or birthday reminders and invite friends
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {accessToken && (
              <>
                <button
                  type="button"
                  onClick={() => setShowAddForm((v) => !v)}
                  aria-label="Add new Google contact"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#2563EB] dark:text-[#78A6FF] hover:bg-stone-100 dark:hover:bg-stone-800 transition"
                >
                  <UserPlus className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => void loadContacts()}
                  disabled={loading}
                  aria-label="Refresh contacts"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B6962] dark:text-[#A3A096] hover:bg-stone-100 dark:hover:bg-stone-800 transition disabled:opacity-50"
                >
                  <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close contacts"
              className="min-h-[44px] min-w-[44px] -mr-1 flex items-center justify-center rounded-xl text-[#6B6962] dark:text-[#A3A096] hover:bg-stone-100 dark:hover:bg-stone-800 transition"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 pb-safe space-y-4">
          {feedback && (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              {feedback}
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:text-red-300 flex items-center justify-between gap-2">
              <span>{error}</span>
              {accessToken && (
                <button
                  type="button"
                  onClick={() => void loadContacts()}
                  className="shrink-0 underline font-semibold"
                >
                  Retry
                </button>
              )}
            </div>
          )}

          {!accessToken ? (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#151514] p-5 text-center space-y-4">
              <div className="mx-auto h-12 w-12 rounded-2xl bg-[#2563EB]/10 dark:bg-[#6B9BFF]/15 text-[#2563EB] dark:text-[#78A6FF] flex items-center justify-center">
                <Users className="h-6 w-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <h3 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                  Connect Google Contacts
                </h3>
                <p className="text-xs leading-relaxed text-[#6B6962] dark:text-[#A3A096]">
                  Sign in with Google to view your live contacts, create one-tap call or birthday
                  reminders, and share My Day with friends. Access tokens stay in memory only.
                </p>
              </div>
              <GoogleSignInButton
                onClick={() => void onConnectGoogle()}
                disabled={authBusy}
                label={authBusy ? 'Connecting...' : 'Sign in with Google'}
              />
            </div>
          ) : (
            <>
              {showAddForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!givenName.trim()) return;
                    setPendingCreate(true);
                  }}
                  className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3] dark:bg-[#151514] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                      New Google Contact
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowAddForm(false)}
                      className="text-xs font-medium text-[#6B6962] dark:text-[#A3A096] hover:underline"
                    >
                      Cancel
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      value={givenName}
                      onChange={(e) => setGivenName(e.target.value)}
                      placeholder="First name *"
                      className="min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      type="text"
                      value={familyName}
                      onChange={(e) => setFamilyName(e.target.value)}
                      placeholder="Last name"
                      className="min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="Phone number"
                      className="min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] focus:outline-none focus:border-[#2563EB]"
                    />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email address"
                      className="min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] focus:outline-none focus:border-[#2563EB]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full min-h-[44px] rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] transition"
                  >
                    Review &amp; Save to Google Contacts
                  </button>
                </form>
              )}

              {/* Search */}
              <div className="relative">
                <Search
                  className="h-4 w-4 text-[#6B6962] dark:text-[#A3A096] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Search friends by name, email, or phone..."
                  className="w-full min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 bg-[#F7F6F3] dark:bg-[#151514] pl-10 pr-3.5 text-sm text-[#1D1C1A] dark:text-[#F1EFEA] placeholder:text-[#8A877F] focus:outline-none focus:border-[#2563EB]"
                />
              </div>

              {/* Loading Skeletons */}
              {loading ? (
                <div className="space-y-2.5" aria-label="Loading contacts">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="rounded-xl border border-stone-200 dark:border-stone-800 p-3.5 flex items-center gap-3 animate-pulse"
                    >
                      <div className="h-10 w-10 rounded-full bg-stone-200 dark:bg-stone-800 shrink-0" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3.5 w-32 rounded bg-stone-200 dark:bg-stone-800" />
                        <div className="h-3 w-48 rounded bg-stone-100 dark:bg-stone-800/60" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : filteredContacts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-stone-300 dark:border-stone-700 py-10 px-4 text-center">
                  <p className="text-sm font-semibold text-[#1D1C1A] dark:text-[#F1EFEA]">
                    {queryText.trim()
                      ? 'No matching contacts found'
                      : 'No Google Contacts found in this account'}
                  </p>
                  <p className="mt-1 text-xs text-[#6B6962] dark:text-[#A3A096]">
                    {queryText.trim()
                      ? 'Try searching with a different name, phone number, or email.'
                      : 'Tap the + icon above to save a classmate or friend to Google Contacts.'}
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {filteredContacts.map((contact) => (
                    <li
                      key={contact.resourceName}
                      className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#F7F6F3]/60 dark:bg-[#151514] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {contact.photoUrl ? (
                            <img
                              src={contact.photoUrl}
                              alt=""
                              referrerPolicy="no-referrer"
                              className="h-10 w-10 rounded-full object-cover shrink-0 border border-stone-200 dark:border-stone-700"
                            />
                          ) : (
                            <div className="h-10 w-10 rounded-full bg-[#2563EB]/10 dark:bg-[#6B9BFF]/15 text-[#2563EB] dark:text-[#78A6FF] text-xs font-bold flex items-center justify-center shrink-0">
                              {contact.displayName.slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-[#1D1C1A] dark:text-[#F1EFEA] truncate">
                              {contact.displayName}
                            </p>
                            {contact.organization && (
                              <p className="text-xs text-[#6B6962] dark:text-[#A3A096] truncate">
                                {contact.organization}
                              </p>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-[#57554F] dark:text-[#B8B5AC]">
                              {contact.phone && (
                                <span className="inline-flex items-center gap-1">
                                  <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {contact.phone}
                                </span>
                              )}
                              {contact.email && (
                                <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                                  <Mail className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  <span className="truncate">{contact.email}</span>
                                </span>
                              )}
                              {contact.birthday && (
                                <span className="inline-flex items-center gap-1 text-[#2563EB] dark:text-[#78A6FF]">
                                  <Cake className="h-3 w-3 shrink-0" aria-hidden="true" />
                                  {MONTH_NAMES[contact.birthday.month - 1]} {contact.birthday.day}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        {!contact.isOtherContact && (
                          <button
                            type="button"
                            onClick={() => setPendingDelete(contact)}
                            aria-label={`Delete ${contact.displayName} from Google Contacts`}
                            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-[#8A877F] hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition shrink-0"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <button
                          type="button"
                          onClick={() => handleQuickRemind(contact, false)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 py-1.5 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition"
                        >
                          <BellPlus className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
                          Remind in 1h
                        </button>
                        {contact.birthday && (
                          <button
                            type="button"
                            onClick={() => handleQuickRemind(contact, true)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 py-1.5 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition"
                          >
                            <Cake className="h-3.5 w-3.5 text-[#2563EB] dark:text-[#78A6FF]" aria-hidden="true" />
                            Birthday alert
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleInviteFriend(contact)}
                          className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#1E1E1C] px-3 py-1.5 text-xs font-semibold text-[#1D1C1A] dark:text-[#F1EFEA] hover:border-[#2563EB] dark:hover:border-[#6B9BFF] transition"
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Invite
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>

      {/* Explicit Confirmation Modal for Creating a Google Contact */}
      {pendingCreate && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          role="alertdialog"
          aria-modal="true"
          onClick={() => !mutating && setPendingCreate(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                Save to Google Contacts?
              </h3>
              <p className="text-sm text-[#57554F] dark:text-[#B8B5AC]">
                This will add{' '}
                <strong className="text-[#1D1C1A] dark:text-[#F1EFEA]">
                  {[givenName.trim(), familyName.trim()].filter(Boolean).join(' ')}
                </strong>{' '}
                to your Google Account contacts.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingCreate(false)}
                className="min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 px-4 py-2 text-sm font-semibold text-[#57554F] dark:text-[#B8B5AC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void handleConfirmCreate()}
                className="min-h-[44px] rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
              >
                {mutating ? 'Saving...' : 'Confirm & Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Explicit Confirmation Modal for Deleting a Google Contact */}
      {pendingDelete && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4"
          role="alertdialog"
          aria-modal="true"
          onClick={() => !mutating && setPendingDelete(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#1E1E1C] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div className="h-10 w-10 rounded-xl bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-[#1D1C1A] dark:text-[#F1EFEA]">
                  Delete from Google Contacts?
                </h3>
                <p className="text-sm text-[#57554F] dark:text-[#B8B5AC]">
                  Permanently remove{' '}
                  <strong className="text-[#1D1C1A] dark:text-[#F1EFEA]">
                    {pendingDelete.displayName}
                  </strong>{' '}
                  from your Google Account? This cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => setPendingDelete(null)}
                className="min-h-[44px] rounded-xl border border-stone-200 dark:border-stone-700 px-4 py-2 text-sm font-semibold text-[#57554F] dark:text-[#B8B5AC]"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void handleConfirmDelete()}
                className="min-h-[44px] rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {mutating ? 'Deleting...' : 'Delete Contact'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
