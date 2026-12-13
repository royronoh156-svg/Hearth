# Security Specification & Payload-First TDD (`security_spec.md`)

## 1. Data Invariants

1. **Zero Phone Numbers & PII Isolation**: User emails are stored strictly in `/users/{userId}` and readable only when `request.auth.uid == userId`. The `/usernames/{username}` registry contains zero PII (`uid`, `username`, `displayName`, `avatarKey`, `bio`, timestamps only) and disallows `list` queries so handles cannot be scraped.
2. **Identity & Handle Integrity**: A user can claim a `/usernames/{username}` document only if `incoming().uid == request.auth.uid`, `incoming().username == username`, and `username` matches `^[a-z0-9_]{3,24}$`. Users cannot spoof another user's `@username` or `uid`.
3. **Master Gate Membership**: No user can read, list, or write `/conversations/{conversationId}` or `/conversations/{conversationId}/messages/{messageId}` unless `/conversations/{conversationId}/members/{request.auth.uid}` exists.
4. **Member Verification on Invite/Create**: Adding a member `{memberUid}` to `/conversations/{conversationId}/members/{memberUid}` requires that `/usernames/$(incoming().username)` exists and maps to `memberUid`, and only the conversation creator (during creation) or a group owner can add members.
5. **Temporal & Immutable Integrity**: All `createdAt`, `updatedAt`, `joinedAt`, and `lastMessageAt` timestamps must equal `request.time`. Immutable identity fields (`uid`, `username`, `ownerUid`, `senderUid`, `senderUsername`, `createdAt`) cannot change on update.
6. **Strict Schema & Size Guards**: Every document uses `keys().hasAll(...) && keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on action-branched updates, and `.size()` bounds on every string.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **PII Leak via User Profile Read**: Attacker (`uid_b`) attempts `get` on `/users/uid_a` to read Alice's email -> `PERMISSION_DENIED`.
2. **Handle Enumeration via List**: Attacker (`uid_b`) attempts `list` on `/usernames` to scrape all family handles -> `PERMISSION_DENIED`.
3. **Username Spoofing**: Attacker (`uid_b`) attempts `create` on `/usernames/alice_real` with `{ uid: 'uid_a', username: 'alice_real', ... }` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection on Profile Update**: Alice (`uid_a`) updates `/users/uid_a` adding `{ isAdmin: true, displayName: 'Alice' }` -> `PERMISSION_DENIED`.
5. **Unverified Email Bypass**: Unauthenticated or `email_verified: false` user attempts `create` on `/usernames/bob` -> `PERMISSION_DENIED`.
6. **Resource Poisoning via Oversized ID**: Attacker attempts `create` on `/conversations/<200-char-id>` -> `PERMISSION_DENIED`.
7. **Unauthorized Message Read**: Non-member (`uid_c`) attempts `get` or `list` on `/conversations/dm_a_b/messages` -> `PERMISSION_DENIED`.
8. **Message Sender Spoofing**: Member (`uid_b`) attempts `create` on `/conversations/dm_a_b/messages/msg_1` with `senderUid: 'uid_a'` or `senderUsername: 'alice'` -> `PERMISSION_DENIED`.
9. **Editing Another Member's Message**: Member (`uid_b`) attempts `update` on Alice's message `msg_1` -> `PERMISSION_DENIED`.
10. **Terminal Unsent Message Tampering**: Alice attempts to `update` a message where `existing().isDeleted == true` to restore/alter text -> `PERMISSION_DENIED`.
11. **Inbox Spam / Unread Count Poisoning**: Member (`uid_b`) attempts `update` on `/users/uid_a/chats/dm_a_b` setting `unreadCount: 999999` or modifying `isPinned` -> `PERMISSION_DENIED`.
12. **Fake Timestamp Injection**: Member (`uid_a`) attempts `create` on a message with `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
