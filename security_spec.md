# Mobilis Firestore Security Specification

## 1. Data Invariants
1. Every document in `/users/{userId}` MUST have `userId == request.auth.uid` and `data.uid == request.auth.uid`.
2. Users can only `get`, `create`, and `update` their own profile document; `list` and `delete` are denied to prevent PII enumeration.
3. All string fields enforce strict `.size()` bounds matching `firebase-blueprint.json`.
4. `createdAt` is immutable and must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
5. No shadow/extra fields are permitted (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update).
6. Verified email (`request.auth.token.email_verified == true`) is required for all writes.

## 2. Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. Unauthenticated read/write to `/users/uid1`.
2. Signed-in user `uid2` attempting `get` on `/users/uid1` (PII isolation).
3. Signed-in user `uid1` attempting `list` on `/users` collection.
4. `create` with mismatched `uid` (`uid: "uid2"` under `/users/uid1`).
5. `create` with spoofed `email` not matching `request.auth.token.email`.
6. `create` with unverified email token (`email_verified: false`).
7. `create` with extra shadow field `isAdmin: true`.
8. `create` with oversized `displayName` (> 80 chars) or oversized `userId` (> 128 chars).
9. `create` with invalid `preferredLanguage: "french"` (outside enum).
10. `create` with client-forged `createdAt` (`!= request.time`).
11. `update` attempting to mutate `createdAt`, `uid`, or `email`.
12. `update` with `securityAnswer` empty or > 120 chars.
