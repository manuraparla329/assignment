# Security Specification — ScholarDesk Firestore Rules

## 1. Data Invariants
1. All student memory records live under `/users/{userId}` and subcollections (`subjects`, `tasks`, `timetable`, `reminders`, `approvals`, `messages`).
2. Access to any document under `/users/{userId}/**` requires an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true && request.auth.uid == userId`).
3. Every document stores an immutable `ownerId` matching `request.auth.uid` and `userId`.
4. All document IDs match `^[a-zA-Z0-9_\-]+$` and are at most 128 characters long.
5. `createdAt` must equal `request.time` on creation and never change on update. `updatedAt` must equal `request.time` on creation and update.
6. Approval requests (`approvals`) lock once `status` transitions to a terminal state (`executed` or `rejected`).
7. Academic tasks (`tasks`) prevent downgrading or editing status once `status` is `submitted` or `completed` (allowing only notes/links adjustments or deletion by owner). Wait: even cleaner, lock all updates once `submitted` or `completed` except notes/links, or lock terminal status directly.
8. Arrays on `messages` (`toolActions`, `sourceUrls`) are strictly bounded to `<= 10` entries and validated for element type at index `0` when non-empty.
9. All string fields enforce explicit `.size()` maximums matching `firebase-blueprint.json`.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Cross-user profile read**: User B attempts `get /users/userA`. Expected: `PERMISSION_DENIED`.
2. **Unverified email write**: Signed-in user with `email_verified: false` creates `/users/uid/subjects/sub1`. Expected: `PERMISSION_DENIED`.
3. **Owner ID spoofing**: User A creates `/users/userA/tasks/t1` with `ownerId: "userB"`. Expected: `PERMISSION_DENIED`.
4. **Shadow field injection on create**: User A creates `/users/userA/subjects/s1` with extra key `isAdmin: true`. Expected: `PERMISSION_DENIED`.
5. **Shadow field injection on update**: User A updates `/users/userA/tasks/t1` adding `verified: true`. Expected: `PERMISSION_DENIED`.
6. **Oversized ID poisoning**: User A creates `/users/userA/tasks/{200-char-id}`. Expected: `PERMISSION_DENIED`.
7. **Forged client timestamp**: User A creates `/users/userA/reminders/r1` with `createdAt: "2020-01-01"`. Expected: `PERMISSION_DENIED`.
8. **Terminal approval tampering**: User A updates an `executed` approval back to `pending`. Expected: `PERMISSION_DENIED`.
9. **Immutable ownerId change**: User A updates `/users/userA/subjects/s1` changing `ownerId`. Expected: `PERMISSION_DENIED`.
10. **Invalid progress range**: User A sets `progressPercent: 150` on a subject. Expected: `PERMISSION_DENIED`.
11. **Oversized array**: User A writes a `ChatMessage` with 25 entries in `toolActions`. Expected: `PERMISSION_DENIED`.
12. **Blanket list scraping**: User B executes `list /users/userA/tasks`. Expected: `PERMISSION_DENIED`.
