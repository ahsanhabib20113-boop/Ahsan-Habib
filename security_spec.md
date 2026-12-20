# Trap Trial Multiplayer — Security Specification

## 1. Data Invariants
1. **No PII Stored**: Neither `/rooms/{roomCode}` nor `/rooms/{roomCode}/players/{uid}` stores emails, phone numbers, addresses, or auth tokens.
2. **Exact-Code Access Only**: `/rooms` forbids `allow list`. Players can only `get` a room when they already possess its exact 6-character uppercase code (`^[A-Z0-9]{6}$`).
3. **Verified Identity**: All reads and writes require `request.auth != null && request.auth.token.email_verified == true`.
4. **Master Gate**: Every read/write on `/rooms/{roomCode}/players/{uid}` checks that parent `/rooms/{roomCode}` exists, and listing/reading players requires the caller to be a member of that room (`exists(.../players/$(request.auth.uid))`).
5. **Immutable Ownership & Timestamps**: `roomCode`, `hostUid`, `createdAt` on Room, and `uid`, `joinedAt`, `isHost` on RoomPlayer cannot be altered after creation. `createdAt`/`joinedAt`/`updatedAt` must equal `request.time`.
6. **Terminal State Lock**: Once a Room reaches `status == 'closed'`, no further updates are permitted.
7. **Strict Boundaries & No Shadow Fields**: Every `create` uses `hasAll` + `hasOnly`; every `update` uses action-based `affectedKeys().hasOnly(...)` wrapped by `isValidRoom()` / `isValidRoomPlayer()`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unauthenticated room creation**: `auth: null` writing `/rooms/TR7K4P`.
2. **Unverified email spoofing**: `auth: { uid: 'u1', token: { email_verified: false } }` writing `/rooms/TR7K4P`.
3. **List scraping on rooms**: `list` query on `/rooms` by a signed-in user.
4. **ID poisoning**: Creating `/rooms/A_LONG_INVALID_ID_EXCEEDING_6_CHARS` or lowercase `/rooms/abc123`.
5. **Identity spoofing (hostUid)**: User `u1` creating room with `hostUid: 'u2'`.
6. **Shadow/ghost field injection**: Creating a room with extra field `isAdmin: true`.
7. **Forged client timestamp**: Creating a room with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
8. **Cross-player overwrite**: User `u2` updating `/rooms/TR7K4P/players/u1`.
9. **Out-of-bounds value poisoning**: Updating `x: 999999` or `displayName: "a".repeat(200)` or `levelNumber: -5`.
10. **Host hijack**: Non-host `u2` updating `levelNumber`, `mode`, or `hostUid` on `/rooms/TR7K4P`.
11. **Terminal state reopen**: Updating a room whose `status` is already `'closed'` back to `'lobby'`.
12. **Reading players of another room**: Non-member `u3` calling `list` on `/rooms/TR7K4P/players`.
