# Trap Trial Multiplayer — Security Specification (Name-Only Room Codes)

## 1. Data Invariants
1. **No PII & No Sign-In**: Neither `/rooms/{roomCode}` nor `/rooms/{roomCode}/players/{uid}` stores emails, phone numbers, addresses, or auth tokens. Players pick a display name locally and receive a persistent local `playerId` (`p_<24 hex>`).
2. **Exact-Code Access Only**: `/rooms` forbids `allow list`. Players can only `get` a room when they already possess its exact 6-character uppercase code (`^[A-Z0-9]{6}$`).
3. **Master Gate**: Every read/write on `/rooms/{roomCode}/players/{uid}` requires the parent `/rooms/{roomCode}` document to exist (or `existsAfter` on room creation batch).
4. **Immutable Ownership & Timestamps**: `roomCode`, `hostUid`, `createdAt` on Room, and `uid`, `joinedAt`, `isHost` on RoomPlayer cannot be altered after creation. `createdAt`/`joinedAt`/`updatedAt` must equal `request.time`.
5. **Terminal State Lock**: Once a Room reaches `status == 'closed'`, no further updates are permitted.
6. **Delete Guard**: Deleting a room is only permitted once `playerCount <= 1` (last player cleanup).
7. **Strict Boundaries & No Shadow Fields**: Every `create` uses `hasAll` + `hasOnly`; every `update` uses action-based `affectedKeys().hasOnly(...)` wrapped by `isValidRoom()` / `isValidRoomPlayer()`.

## 2. Known Trade-off (No Login)
Because Google Sign-In was intentionally removed at the user's request, Firestore cannot cryptographically verify which device owns a given `playerId` or `hostUid`. Security relies on unguessable 6-character exact room codes (`allow list: if false;`), player cap (`maxPlayers <= 6`), and strict field/range/timestamp validation.

## 3. Blocked Payloads (Expected: `PERMISSION_DENIED`)
1. **List scraping on `/rooms`**: `list` query on `/rooms`.
2. **ID poisoning**: Creating `/rooms/abc123_invalid_long` or lowercase codes.
3. **Invalid playerId format**: `uid` shorter than 12 chars or containing disallowed characters.
4. **Shadow/ghost field injection**: Creating a room with extra field `isAdmin: true`.
5. **Forged client timestamp**: Creating a room with `createdAt: Timestamp(2020-01-01)` instead of `request.time`.
6. **Out-of-bounds value poisoning**: Updating `x: 999999`, `displayName: "A".repeat(200)`, or `levelNumber: -5`.
7. **Immutable field tampering**: Changing `hostUid`, `roomCode`, `createdAt`, `uid`, `isHost`, or `joinedAt`.
8. **Terminal state reopen**: Updating a room whose `status` is already `'closed'` back to `'lobby'`.
9. **Over-capacity room join**: Incrementing `playerCount` past `maxPlayers`.
10. **Premature room deletion**: Deleting a room while `playerCount > 1`.
11. **Orphan player creation**: Creating `/rooms/ZZZZZZ/players/...` when parent room doesn't exist.
12. **Invalid color/state enum**: Setting `color: 'red'` or `state: 'flying'`.
13. **Invalid meme sound broadcast**: Skipping `soundEventSeq` or setting `soundKey: '../evil.mp3'`.
