/**
 * Trap Trial Multiplayer — Security Rules Test Spec (Dirty Dozen)
 *
 * Run against Firebase Local Emulator Suite when available:
 *   firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"
 */
export const DIRTY_DOZEN_PAYLOADS = [
  { id: 1, name: 'Unauthenticated room create', auth: null, path: '/rooms/TR7K4P', expect: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email spoofing', auth: { uid: 'u1', emailVerified: false }, path: '/rooms/TR7K4P', expect: 'PERMISSION_DENIED' },
  { id: 3, name: 'List scraping on /rooms', op: 'list', path: '/rooms', expect: 'PERMISSION_DENIED' },
  { id: 4, name: 'ID poisoning (lowercase/long code)', path: '/rooms/abc123_invalid_long', expect: 'PERMISSION_DENIED' },
  { id: 5, name: 'Identity spoofing hostUid', auth: { uid: 'u1', emailVerified: true }, payload: { hostUid: 'u2' }, expect: 'PERMISSION_DENIED' },
  { id: 6, name: 'Shadow field injection', payload: { isAdmin: true }, expect: 'PERMISSION_DENIED' },
  { id: 7, name: 'Forged client createdAt timestamp', payload: { createdAt: '2020-01-01T00:00:00Z' }, expect: 'PERMISSION_DENIED' },
  { id: 8, name: 'Cross-player update', auth: { uid: 'u2', emailVerified: true }, path: '/rooms/TR7K4P/players/u1', expect: 'PERMISSION_DENIED' },
  { id: 9, name: 'Out-of-bounds value poisoning', payload: { x: 999999, displayName: 'A'.repeat(200) }, expect: 'PERMISSION_DENIED' },
  { id: 10, name: 'Non-host hijack of levelNumber/mode', auth: { uid: 'u2', emailVerified: true }, payload: { levelNumber: 99 }, expect: 'PERMISSION_DENIED' },
  { id: 11, name: 'Reopen closed room (terminal state lock)', payload: { status: 'lobby' }, existingStatus: 'closed', expect: 'PERMISSION_DENIED' },
  { id: 12, name: 'Non-member list players in room', auth: { uid: 'u3', emailVerified: true }, op: 'list', path: '/rooms/TR7K4P/players', expect: 'PERMISSION_DENIED' },
] as const;
