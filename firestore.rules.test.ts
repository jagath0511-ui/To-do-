/**
 * Security Rules Verification Specification for My Day Firestore Rules.
 * Covers all 12 Dirty Dozen adversarial payloads defined in security_spec.md.
 * Run with Firebase Emulator Suite + @firebase/rules-unit-testing when testing locally.
 */

export interface AdversarialCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email_verified: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: AdversarialCase[] = [
  {
    id: 1,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: '/users/userA',
    auth: { uid: 'userB', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'User Directory Enumeration',
    operation: 'list',
    path: '/users',
    auth: { uid: 'userA', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Privilege Injection',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      uid: 'userA',
      displayName: 'User A',
      email: 'a@example.com',
      role: 'admin',
      classSettings: {
        enabled: true,
        leadMinutes: 10,
        mutedKeys: [],
        soundEnabled: true,
        vibrationEnabled: true,
      },
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Write',
    operation: 'create',
    path: '/users/userA',
    auth: { uid: 'userA', email_verified: false },
    payload: {
      uid: 'userA',
      displayName: 'User A',
      email: 'a@example.com',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Spoofed Owner ID',
    operation: 'create',
    path: '/users/userA/todos/todo-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userB',
      text: 'Spoofed task',
      done: false,
      repeat: 'none',
      nagIntervalMinutes: 5,
      nagCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Orphaned Subcollection Write',
    operation: 'create',
    path: '/users/ghostUser/todos/todo-1',
    auth: { uid: 'ghostUser', email_verified: true },
    payload: {
      ownerId: 'ghostUser',
      text: 'Orphaned task',
      done: false,
      repeat: 'none',
      nagIntervalMinutes: 0,
      nagCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Immutable Field Tampering',
    operation: 'update',
    path: '/users/userA/todos/todo-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userB',
      createdAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Client-Spoofed Timestamp',
    operation: 'create',
    path: '/users/userA/reminders/rem-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      title: 'Backdated',
      scheduledAt: '2026-12-16T09:00:00.000Z',
      repeat: 'none',
      category: 'study',
      completed: false,
      nagIntervalMinutes: 5,
      nagCount: 0,
      createdAt: '2020-01-01T00:00:00.000Z',
      updatedAt: '2020-01-01T00:00:00.000Z',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'ID Poisoning',
    operation: 'create',
    path: `/users/userA/todos/${'x'.repeat(200)}`,
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      text: 'Long ID',
      done: false,
      repeat: 'none',
      nagIntervalMinutes: 0,
      nagCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Denial-of-Wallet Oversized String',
    operation: 'create',
    path: '/users/userA/todos/todo-big',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      ownerId: 'userA',
      text: 'A'.repeat(5000),
      done: false,
      repeat: 'none',
      nagIntervalMinutes: 0,
      nagCount: 0,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Unbounded Array Flood',
    operation: 'update',
    path: '/users/userA/challenges/ch-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      completedDates: [123],
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Value Poisoning on Allowed Update Field',
    operation: 'update',
    path: '/users/userA/reminders/rem-1',
    auth: { uid: 'userA', email_verified: true },
    payload: {
      category: 'hacked',
      nagIntervalMinutes: 99999,
    },
    expected: 'PERMISSION_DENIED',
  },
];
