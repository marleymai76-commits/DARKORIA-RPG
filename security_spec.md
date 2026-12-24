# Darkoria Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **PII Isolation (`/users/{userId}`)**: User account documents contain `email` and full private save state. Only the authenticated verified owner (`request.auth.uid == userId`) can `get`, `create`, or `update` their own document. Blanket `list` is strictly forbidden.
2. **Public Ranking Integrity (`/leaderboard/{userId}`)**: Contains zero PII. Every document must have `uid == userId == request.auth.uid` on write and `isPublic == true`. List queries strictly enforce `resource.data.isPublic == true`.
3. **Guild Master Gate & Atomic Membership (`/guilds/{guildId}` & `/guilds/{guildId}/members/{memberId}`)**:
   - Guild creation MUST atomically create the founder's membership document in `/guilds/{guildId}/members/{uid}` (`existsAfter`).
   - Guild members are stored strictly in a subcollection (no unbounded member arrays).
   - Joining a guild MUST atomically create `/guilds/{guildId}/members/{uid}` with `role == 'member'` AND increment `memberCount` by exactly `+1` (up to 50) on the parent guild.
   - Leaving a guild MUST atomically delete `/guilds/{guildId}/members/{uid}` AND decrement `memberCount` by exactly `-1` on the parent guild.
   - Only the guild leader (`existing().leaderUid == request.auth.uid`) may edit `description` or disband/delete the guild when `memberCount <= 1`.
4. **Immutable World Boss History (`/worldBossHistory/{entryId}`)**: Once a raid victory is logged with `reporterUid == request.auth.uid` and `defeatedAt == request.time`, it is permanently immutable (`update` and `delete` forbidden).
5. **Temporal Integrity & Path Hardening**: Every single-document operation validates `isValidId()` regex + length <= 128; every string validates `.size()`; every timestamp equals `request.time`; immutable fields (`uid`, `leaderUid`, `createdAt`, `guildId`) cannot change on update.
6. **Verified Admin RBAC (`/admins/{adminId}`)**: `isAdmin()` requires `request.auth.token.email_verified == true` AND either `request.auth.token.email == 'admin-teste@darkoria.example'` or an existing `/admins/{uid}` document. Grants moderation read/update/delete overrides across collections without allowing unverified email spoofing or non-admin self-promotion.
7. **Global Seasonal Events Broadcast (`/seasonalEvents/{stateId}` & `/seasonalEventsAudit/{auditDocId}`)**: Public `get` restricted strictly to `stateId == 'global'` with zero PII (`events` map `<= 16`, bounded `history` `<= 50`), while writes require `isAdmin()`, `updatedByUid == request.auth.uid`, and `updatedAt == request.time`. Admin audit logs are isolated in `/seasonalEventsAudit/global` (`isAdmin()` only).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **PII Cross-Read**: User B calls `get /users/userA` -> DENIED (`uid != userId`).
2. **User Collection Scraping**: User A calls `list /users` -> DENIED (`allow list: if isAdmin()`).
3. **Shadow Field Injection on User Create**: User A creates `/users/userA` with extra field `isAdmin: true` -> DENIED (`keys().hasOnly(...)`).
4. **Timestamp Forgery**: User A creates `/leaderboard/userA` with client-forged `createdAt: 2020-01-01` -> DENIED (`createdAt == request.time`).
5. **Identity Spoofing on Leaderboard**: User A writes `/leaderboard/userB` with `uid: "userB"` -> DENIED (`userId == request.auth.uid`).
6. **ID Poisoning**: Attacker creates `/guilds/../../poison!@#` or 1.5KB ID -> DENIED (`isValidId(guildId)`).
7. **Orphan Guild Creation (Non-Atomic)**: User A creates `/guilds/g1` without creating `/guilds/g1/members/userA` in the same batch -> DENIED (`existsAfter(...)`).
8. **Self-Promotion to Guild Leader**: User B joins `/guilds/g1` and creates `/guilds/g1/members/userB` with `role: "leader"` -> DENIED (`role == 'member'` enforced when not `leaderUid`).
9. **Member Count Tampering**: User B joins `/guilds/g1` and sets `memberCount: 999` or modifies `leaderUid` -> DENIED (`affectedKeys().hasOnly(...)` + `incoming().memberCount == existing().memberCount + 1`).
10. **Non-Leader Guild Description Edit**: Regular member tries to update `description` on `/guilds/g1` -> DENIED (`existing().leaderUid == request.auth.uid`).
11. **Value Poisoning on Update**: Guild leader updates `description` with a 5,000-char string -> DENIED (`isValidGuild()` enforces `description.size() <= 180`).
12. **Terminal State Tampering & Admin Email Spoofing**: Non-admin user attempts `update`/`delete` on `/worldBossHistory/raid_1`, or an unverified user (`email_verified == false`) with email `'admin-teste@darkoria.example'` attempts admin read/write -> DENIED (`isAdmin()` enforces `email_verified == true`).
