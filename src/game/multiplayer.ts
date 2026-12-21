import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { OperationType, handleFirestoreError } from '../firebase/errors';
import type {
  MultiplayerMode,
  PlayerAnimState,
  RoomDoc,
  RoomPlayerDoc,
  RoomStatus,
} from './types';

// Exact schema constants synchronized verbatim with firebase-blueprint.json & firestore.rules
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_PATTERN = /^[A-Z0-9]{6}$/;
export const MAX_ROOM_PLAYERS = 6;
export const MIN_ROOM_PLAYERS = 2;
export const DISPLAY_NAME_MAX = 24;
export const LEVEL_MIN = 1;
export const LEVEL_MAX = 9999;
export const SOUND_EVENT_SEQ_MAX = 1000000;
export const SOUND_KEY_MAX = 32;
export const SOUND_KEY_PATTERN = /^[a-z0-9_]{2,32}$/;

const MP_PLAYER_ID_KEY = 'trap_trial_mp_player_id_v1';
const PLAYER_ID_PATTERN = /^[a-zA-Z0-9_-]{12,64}$/;

// Distinct crisp silhouette palette (classic minimalist readability on golden playfield)
export const FRIEND_COLORS = [
  '#0E0704', // Host / slot 0 - Classic Black
  '#B91C1C', // Slot 1 - Crimson
  '#1D4ED8', // Slot 2 - Cobalt
  '#047857', // Slot 3 - Emerald
  '#6D28D9', // Slot 4 - Violet
  '#0F766E', // Slot 5 - Teal
] as const;

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function clamp(v: number, min: number, max: number): number {
  if (!Number.isFinite(v)) return min;
  return Math.max(min, Math.min(max, v));
}

function generateRandomHex(bytesLen: number): string {
  const bytes = new Uint8Array(bytesLen);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytesLen; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Generates or loads a persistent local player ID (no Google sign-in required).
 */
export function getOrCreatePlayerId(): string {
  try {
    const existing = localStorage.getItem(MP_PLAYER_ID_KEY);
    if (existing && PLAYER_ID_PATTERN.test(existing)) {
      return existing;
    }
  } catch {
    // Ignore storage read errors
  }

  const created = `p_${generateRandomHex(12)}`;
  try {
    localStorage.setItem(MP_PLAYER_ID_KEY, created);
  } catch {
    // Ignore storage write errors
  }
  return created;
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return code;
}

export function sanitizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, ROOM_CODE_LENGTH);
}

export function sanitizeDisplayName(raw: string, fallback = 'Player'): string {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, DISPLAY_NAME_MAX);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function pickPlayerColor(index: number): string {
  return FRIEND_COLORS[Math.abs(index) % FRIEND_COLORS.length];
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy (works in iframes & Android WebView)
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', 'true');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export async function pasteTextFromClipboard(): Promise<string | null> {
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      return await navigator.clipboard.readText();
    }
  } catch {
    return null;
  }
  return null;
}

function mapRoomDoc(data: Record<string, unknown>, fallbackCode: string): RoomDoc {
  return {
    roomCode: String(data.roomCode ?? fallbackCode),
    hostUid: String(data.hostUid ?? ''),
    hostName: String(data.hostName ?? 'Host'),
    levelNumber: Number(data.levelNumber ?? 1),
    mode: data.mode === 'coop' ? 'coop' : 'race',
    status: (data.status as RoomStatus) ?? 'lobby',
    roundId: Number(data.roundId ?? 0),
    winnerUid: String(data.winnerUid ?? ''),
    winnerName: String(data.winnerName ?? ''),
    maxPlayers: Number(data.maxPlayers ?? MAX_ROOM_PLAYERS),
    playerCount: Number(data.playerCount ?? 0),
    soundEventSeq: Number(data.soundEventSeq ?? 0),
    soundKey: String(data.soundKey ?? ''),
    soundSender: String(data.soundSender ?? ''),
  };
}

function mapPlayerDoc(data: Record<string, unknown>, fallbackUid: string): RoomPlayerDoc {
  return {
    uid: String(data.uid ?? fallbackUid),
    displayName: String(data.displayName ?? 'Player'),
    color: String(data.color ?? FRIEND_COLORS[1]),
    isHost: Boolean(data.isHost),
    ready: Boolean(data.ready),
    x: Number(data.x ?? 80),
    y: Number(data.y ?? 270),
    vx: Number(data.vx ?? 0),
    vy: Number(data.vy ?? 0),
    facing: data.facing === -1 ? -1 : 1,
    state: (data.state as PlayerAnimState) ?? 'idle',
    gravityDir: data.gravityDir === -1 ? -1 : 1,
    deaths: Number(data.deaths ?? 0),
    finished: Boolean(data.finished),
  };
}

export async function createRoom(
  playerId: string,
  rawName: string,
  startLevel: number,
  mode: MultiplayerMode
): Promise<string> {
  const displayName = sanitizeDisplayName(rawName, 'Host');
  const levelNumber = Math.floor(clamp(startLevel, LEVEL_MIN, LEVEL_MAX));

  for (let attempt = 0; attempt < 3; attempt++) {
    const roomCode = generateRoomCode();
    const roomPath = `rooms/${roomCode}`;
    const roomRef = doc(db, 'rooms', roomCode);
    const playerRef = doc(db, 'rooms', roomCode, 'players', playerId);

    try {
      const existing = await getDoc(roomRef);
      if (existing.exists()) {
        continue;
      }

      const batch = writeBatch(db);
      batch.set(roomRef, {
        roomCode,
        hostUid: playerId,
        hostName: displayName,
        levelNumber,
        mode,
        status: 'lobby',
        roundId: 0,
        winnerUid: '',
        winnerName: '',
        maxPlayers: MAX_ROOM_PLAYERS,
        playerCount: 1,
        soundEventSeq: 0,
        soundKey: '',
        soundSender: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      batch.set(playerRef, {
        uid: playerId,
        displayName,
        color: FRIEND_COLORS[0],
        isHost: true,
        ready: true,
        x: 68,
        y: 278,
        vx: 0,
        vy: 0,
        facing: 1,
        state: 'idle',
        gravityDir: 1,
        deaths: 0,
        finished: false,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      return roomCode;
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, roomPath);
    }
  }

  throw new Error('Could not generate a unique room code. Please try again.');
}

export async function joinRoom(
  playerId: string,
  rawName: string,
  rawCode: string
): Promise<{ ok: true; roomCode: string } | { ok: false; error: string }> {
  const roomCode = sanitizeRoomCode(rawCode);
  if (!ROOM_CODE_PATTERN.test(roomCode)) {
    return { ok: false, error: 'Room code must be 6 letters or numbers.' };
  }

  const displayName = sanitizeDisplayName(rawName, 'Player');
  const roomPath = `rooms/${roomCode}`;
  const roomRef = doc(db, 'rooms', roomCode);
  const playerRef = doc(db, 'rooms', roomCode, 'players', playerId);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) {
      return { ok: false, error: 'Room not found. Check the 6-character code.' };
    }

    const room = mapRoomDoc(snap.data() as Record<string, unknown>, roomCode);
    if (room.status === 'closed') {
      return { ok: false, error: 'This room has been closed by the host.' };
    }

    const existingPlayer = await getDoc(playerRef);
    if (existingPlayer.exists()) {
      await updateDoc(playerRef, {
        displayName,
        updatedAt: serverTimestamp(),
      });
      return { ok: true, roomCode };
    }

    if (room.playerCount >= room.maxPlayers) {
      return { ok: false, error: `Room is full (${room.maxPlayers}/${room.maxPlayers}).` };
    }

    const color = pickPlayerColor(room.playerCount);
    const batch = writeBatch(db);
    batch.update(roomRef, {
      playerCount: room.playerCount + 1,
      updatedAt: serverTimestamp(),
    });
    batch.set(playerRef, {
      uid: playerId,
      displayName,
      color,
      isHost: room.hostUid === playerId,
      ready: false,
      x: 68,
      y: 278,
      vx: 0,
      vy: 0,
      facing: 1,
      state: 'idle',
      gravityDir: 1,
      deaths: 0,
      finished: false,
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return { ok: true, roomCode };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, roomPath);
  }
}

export async function leaveRoom(roomCode: string, playerId: string): Promise<void> {
  const code = sanitizeRoomCode(roomCode);
  if (!ROOM_CODE_PATTERN.test(code)) return;

  const roomRef = doc(db, 'rooms', code);
  const playerRef = doc(db, 'rooms', code, 'players', playerId);

  try {
    const snap = await getDoc(roomRef);
    if (!snap.exists()) return;
    const room = mapRoomDoc(snap.data() as Record<string, unknown>, code);

    const playerSnap = await getDoc(playerRef);
    if (!playerSnap.exists()) return;

    if (room.hostUid === playerId && room.playerCount <= 1) {
      await deleteDoc(playerRef);
      await deleteDoc(roomRef);
      return;
    }

    const batch = writeBatch(db);
    batch.delete(playerRef);
    batch.update(roomRef, {
      playerCount: Math.max(0, room.playerCount - 1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    console.warn('leaveRoom notice:', error);
  }
}

export async function setPlayerReady(roomCode: string, playerId: string, ready: boolean): Promise<void> {
  const path = `rooms/${roomCode}/players/${playerId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', playerId), {
      ready,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateRoomHostSettings(
  roomCode: string,
  patch: { levelNumber?: number; mode?: MultiplayerMode }
): Promise<void> {
  const path = `rooms/${roomCode}`;
  const update: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (patch.levelNumber !== undefined) {
    update.levelNumber = Math.floor(clamp(patch.levelNumber, LEVEL_MIN, LEVEL_MAX));
  }
  if (patch.mode !== undefined) {
    update.mode = patch.mode;
  }
  try {
    await updateDoc(doc(db, 'rooms', roomCode), update);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function startMultiplayerRound(
  roomCode: string,
  levelNumber: number,
  nextRoundId: number
): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      levelNumber: Math.floor(clamp(levelNumber, LEVEL_MIN, LEVEL_MAX)),
      status: 'playing',
      roundId: Math.floor(clamp(nextRoundId, 0, 100000)),
      winnerUid: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function returnRoomToLobby(roomCode: string): Promise<void> {
  const path = `rooms/${roomCode}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode), {
      status: 'lobby',
      winnerUid: '',
      winnerName: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function sendRoomMemeSound(
  roomCode: string,
  soundKey: string,
  rawSenderName: string,
  currentSeq: number
): Promise<number | null> {
  const code = sanitizeRoomCode(roomCode);
  if (!ROOM_CODE_PATTERN.test(code)) return null;
  const cleanKey = soundKey.trim().toLowerCase().slice(0, SOUND_KEY_MAX);
  if (!SOUND_KEY_PATTERN.test(cleanKey)) return null;
  const sender = sanitizeDisplayName(rawSenderName, 'Player');
  const nextSeq = Math.floor(clamp(currentSeq + 1, 1, SOUND_EVENT_SEQ_MAX));
  const path = `rooms/${code}`;
  try {
    await updateDoc(doc(db, 'rooms', code), {
      soundEventSeq: nextSeq,
      soundKey: cleanKey,
      soundSender: sender,
      updatedAt: serverTimestamp(),
    });
    return nextSeq;
  } catch (error) {
    console.warn('Meme sound broadcast skipped:', path, error);
    return null;
  }
}

export interface PlayerSyncPayload {
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  state: PlayerAnimState;
  gravityDir: -1 | 1;
  deaths: number;
  finished: boolean;
}

export async function publishPlayerState(
  roomCode: string,
  playerId: string,
  payload: PlayerSyncPayload
): Promise<void> {
  const path = `rooms/${roomCode}/players/${playerId}`;
  try {
    await updateDoc(doc(db, 'rooms', roomCode, 'players', playerId), {
      x: Math.round(clamp(payload.x, -100, 1100) * 10) / 10,
      y: Math.round(clamp(payload.y, -120, 560) * 10) / 10,
      vx: Math.round(clamp(payload.vx, -800, 800) * 10) / 10,
      vy: Math.round(clamp(payload.vy, -1200, 1200) * 10) / 10,
      facing: payload.facing === -1 ? -1 : 1,
      state: payload.state,
      gravityDir: payload.gravityDir === -1 ? -1 : 1,
      deaths: Math.floor(clamp(payload.deaths, 0, 9999)),
      finished: Boolean(payload.finished),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.warn('Sync pulse skipped:', path, error);
  }
}

export function subscribeToRoom(
  roomCode: string,
  onRoom: (room: RoomDoc | null) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `rooms/${roomCode}`;
  return onSnapshot(
    doc(db, 'rooms', roomCode),
    (snapshot) => {
      if (!snapshot.exists()) {
        onRoom(null);
        return;
      }
      onRoom(mapRoomDoc(snapshot.data() as Record<string, unknown>, roomCode));
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeToRoomPlayers(
  roomCode: string,
  onPlayers: (players: RoomPlayerDoc[]) => void,
  onError?: (err: Error) => void
): () => void {
  const path = `rooms/${roomCode}/players`;
  const q = query(collection(db, 'rooms', roomCode, 'players'), limit(MAX_ROOM_PLAYERS));
  return onSnapshot(
    q,
    (snapshot) => {
      const list: RoomPlayerDoc[] = [];
      snapshot.forEach((docSnap) => {
        list.push(mapPlayerDoc(docSnap.data() as Record<string, unknown>, docSnap.id));
      });
      list.sort((a, b) => {
        if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
        return a.displayName.localeCompare(b.displayName);
      });
      onPlayers(list);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError?.(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}
