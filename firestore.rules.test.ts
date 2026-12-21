/**
 * Trap Trial Multiplayer — Security Rules Test Spec (Name-Only Room Codes)
 *
 * Run against Firebase Local Emulator Suite when available:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
export const SECURITY_RULE_TESTS = [
  { id: 1, name: 'List scraping on /rooms', op: 'list', path: '/rooms', expect: 'PERMISSION_DENIED' },
  { id: 2, name: 'ID poisoning (lowercase/long code)', path: '/rooms/abc123_invalid_long', expect: 'PERMISSION_DENIED' },
  { id: 3, name: 'Invalid playerId format (too short)', path: '/rooms/TR7K4P/players/u1', expect: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection', payload: { isAdmin: true }, expect: 'PERMISSION_DENIED' },
  { id: 5, name: 'Forged client createdAt timestamp', payload: { createdAt: '2020-01-01T00:00:00Z' }, expect: 'PERMISSION_DENIED' },
  { id: 6, name: 'Out-of-bounds value poisoning', payload: { x: 999999, displayName: 'A'.repeat(200) }, expect: 'PERMISSION_DENIED' },
  { id: 7, name: 'Immutable hostUid tampering', payload: { hostUid: 'p_000000000000000000000002' }, expect: 'PERMISSION_DENIED' },
  { id: 8, name: 'Reopen closed room (terminal state lock)', payload: { status: 'lobby' }, existingStatus: 'closed', expect: 'PERMISSION_DENIED' },
  { id: 9, name: 'Join room past maxPlayers cap', payload: { playerCount: 7 }, expect: 'PERMISSION_DENIED' },
  { id: 10, name: 'Delete active multi-player room', op: 'delete', existingPlayerCount: 3, expect: 'PERMISSION_DENIED' },
  { id: 11, name: 'Orphan player create without parent room', path: '/rooms/ZZZZZZ/players/p_000000000000000000000001', expect: 'PERMISSION_DENIED' },
  { id: 12, name: 'Invalid color/state enum', payload: { color: 'red', state: 'flying' }, expect: 'PERMISSION_DENIED' },
  { id: 13, name: 'Invalid meme soundKey or skipped sequence', payload: { soundEventSeq: 99, soundKey: '../bad.mp3' }, expect: 'PERMISSION_DENIED' },
] as const;
