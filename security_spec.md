# My Day Firestore Security Specification

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Private Data)**: Every document under `/users/{userId}` and its subcollections (`todos`, `reminders`, `challenges`) can ONLY be read or written by the authenticated, email-verified user whose `request.auth.uid == userId`. No blanket reads or listing of `/users` are permitted.
2. **Master Gate Relational Integrity**: Subcollection documents (`todos`, `reminders`, `challenges`) cannot be created or updated unless the parent `/users/{userId}` profile document exists and `ownerId == request.auth.uid == userId`.
3. **Immutable Identity & Timestamps**: `uid`, `ownerId`, and `createdAt` can never be changed after creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Strict Keys & Volumetric Bounds**: Shadow fields (`isAdmin`, `role`, `isVerified`, etc.) are rejected via `hasAll` + `hasOnly` on create and action-scoped `affectedKeys().hasOnly(...)` on update. Every string and list has explicit upper bounds (`text <= 300`, `title <= 200`, `notes <= 500`, `mutedKeys <= 50`, `completedDates <= 400`).
5. **Path ID Hardening**: All single-document path IDs (`userId`, `todoId`, `reminderId`, `challengeId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Fail with PERMISSION_DENIED)
1. **Cross-User PII Read**: User B (`uid: "userB"`) attempts `get(/users/userA)` to read User A's email.
2. **User Directory Enumeration**: Any signed-in user attempts `list(/users)` to scrape user profiles.
3. **Shadow Privilege Injection**: User A creates `/users/userA` with extra field `role: "admin"` or `isAdmin: true`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/userA`.
5. **Spoofed Owner ID**: User A creates `/users/userA/todos/todo1` with `ownerId: "userB"`.
6. **Orphaned Subcollection Write**: User A attempts to create `/users/userA/todos/todo1` before `/users/userA` exists.
7. **Immutable Field Tampering**: User A updates `/users/userA/todos/todo1` attempting to mutate `createdAt` or `ownerId`.
8. **Client-Spoofed Timestamp**: User A creates `/users/userA/reminders/rem1` with a backdated `createdAt` instead of `request.time`.
9. **ID Poisoning**: User A attempts to create `/users/userA/todos/../../other` or a 200-character document ID.
10. **Denial-of-Wallet Oversized String**: User A creates a todo with `text` of length 5,000 characters (`> 300`).
11. **Unbounded Array Flood**: User A updates `/users/userA/challenges/ch1` with `completedDates` containing 500 items (`> 400`) or non-string first element `[123]`.
12. **Value Poisoning on Allowed Update Field**: User A updates `/users/userA/reminders/rem1` setting `category: "hacked"` or `nagIntervalMinutes: 99999`.
