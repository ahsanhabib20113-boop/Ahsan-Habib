import type { GameSettings, LevelAttemptRecord, SaveData } from './types';

const STORAGE_KEY = 'trap_trial_save_v1';
const SIG_KEY = 'trap_trial_sig_v1';
const IDB_NAME = 'trap_trial_db';
const IDB_STORE = 'saves';

export const DEFAULT_SETTINGS: GameSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  fastTransition: false,
  largeButtons: false,
  showControlHints: true,
};

export function createDefaultSave(): SaveData {
  return {
    highestLevel: 1,
    currentLevel: 1,
    completedLevels: [],
    totalAttempts: 0,
    totalDeaths: 0,
    currentRankIndex: 0,
    bestStreak: 0,
    currentStreak: 0,
    totalPlayTimeMs: 0,
    levelRecords: {},
    settings: { ...DEFAULT_SETTINGS },
  };
}

/**
 * Deterministic local checksum to guard sequential progression against casual tampering.
 */
function computeSignature(data: SaveData): string {
  const payload = `${data.highestLevel}|${data.completedLevels.join(',')}|${data.totalAttempts}|${data.totalDeaths}|TT_SEQ_LOCK_2026`;
  let h = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    h ^= payload.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

/**
 * Computes the strictly contiguous highest unlocked level.
 * Level K is unlocked ONLY if levels 1..(K-1) are all completed.
 */
export function getSequentialMaxUnlocked(completedLevels: number[]): number {
  const set = new Set(completedLevels);
  let next = 1;
  while (set.has(next)) {
    next += 1;
  }
  return next;
}

export function isLevelUnlocked(save: SaveData, levelNumber: number): boolean {
  const lvl = Math.floor(levelNumber);
  if (!Number.isFinite(lvl) || lvl < 1) return false;
  if (lvl === 1) return true;
  const maxUnlocked = getSequentialMaxUnlocked(save.completedLevels);
  return lvl <= maxUnlocked;
}

/**
 * Strictly enforces sequential unlock integrity on any loaded save snapshot.
 */
function normalizeSave(raw: Partial<SaveData> | null | undefined, expectedSig?: string | null): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;

  const rawCompleted = Array.isArray(raw.completedLevels)
    ? Array.from(new Set(raw.completedLevels.map((n) => Math.max(1, Math.floor(Number(n) || 0))))).filter((n) => n >= 1).sort((a, b) => a - b)
    : [];

  // Keep only the contiguous completed chain starting at level 1
  const validCompleted: number[] = [];
  for (let i = 0; i < rawCompleted.length; i++) {
    if (rawCompleted[i] === validCompleted.length + 1) {
      validCompleted.push(rawCompleted[i]);
    } else if (rawCompleted[i] > validCompleted.length + 1) {
      break;
    }
  }

  const strictMax = getSequentialMaxUnlocked(validCompleted);
  const rawCurrent = Math.max(1, Math.floor(Number(raw.currentLevel) || 1));

  const normalized: SaveData = {
    highestLevel: strictMax,
    currentLevel: Math.min(rawCurrent, strictMax),
    completedLevels: validCompleted,
    totalAttempts: Math.max(0, Number(raw.totalAttempts) || 0),
    totalDeaths: Math.max(0, Number(raw.totalDeaths) || 0),
    currentRankIndex: Math.max(0, Number(raw.currentRankIndex) || 0),
    bestStreak: Math.max(0, Number(raw.bestStreak) || 0),
    currentStreak: Math.max(0, Number(raw.currentStreak) || 0),
    totalPlayTimeMs: Math.max(0, Number(raw.totalPlayTimeMs) || 0),
    levelRecords:
      raw.levelRecords && typeof raw.levelRecords === 'object' ? raw.levelRecords : {},
    settings: {
      ...DEFAULT_SETTINGS,
      ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
    },
  };

  // If signature was present and mismatched, reject forged progress beyond level 1
  if (expectedSig !== undefined && expectedSig !== null && computeSignature(normalized) !== expectedSig) {
    // Preserve valid settings, reset forged jumps back to strict verified state
    return {
      ...createDefaultSave(),
      settings: normalized.settings,
    };
  }

  return normalized;
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultSave();
    const sig = localStorage.getItem(SIG_KEY);
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    const normalized = normalizeSave(parsed, sig);
    return normalized;
  } catch {
    return createDefaultSave();
  }
}

function mirrorToIndexedDB(data: SaveData, sig: string) {
  try {
    if (typeof indexedDB === 'undefined') return;
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => {
      try {
        const db = req.result;
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put({ data, sig }, 'primary');
      } catch {
        // Ignore IDB quota errors silently
      }
    };
  } catch {
    // Fallback to localStorage only
  }
}

export async function recoverFromIndexedDB(): Promise<SaveData | null> {
  try {
    if (typeof indexedDB === 'undefined') return null;
    return await new Promise((resolve) => {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onerror = () => resolve(null);
      req.onsuccess = () => {
        try {
          const db = req.result;
          const tx = db.transaction(IDB_STORE, 'readonly');
          const getReq = tx.objectStore(IDB_STORE).get('primary');
          getReq.onsuccess = () => {
            const val = getReq.result;
            if (!val) {
              resolve(null);
              return;
            }
            if (val.data && typeof val.sig === 'string') {
              resolve(normalizeSave(val.data, val.sig));
            } else {
              resolve(normalizeSave(val, null));
            }
          };
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      };
    });
  } catch {
    return null;
  }
}

export function persistSave(data: SaveData) {
  // Always enforce sequential invariant before persisting
  const strictMax = getSequentialMaxUnlocked(data.completedLevels);
  data.highestLevel = strictMax;
  data.currentLevel = Math.max(1, Math.min(data.currentLevel, strictMax));

  const sig = computeSignature(data);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    localStorage.setItem(SIG_KEY, sig);
  } catch {
    // ignore storage errors
  }
  mirrorToIndexedDB(data, sig);
}

export function resetSaveData(): SaveData {
  const fresh = createDefaultSave();
  persistSave(fresh);
  return fresh;
}

export function ensureLevelRecord(save: SaveData, level: number): LevelAttemptRecord {
  if (!save.levelRecords[level]) {
    save.levelRecords[level] = {
      level,
      attempts: 0,
      deaths: 0,
      completed: false,
      bestTimeMs: null,
      lastPlayedAt: Date.now(),
    };
  }
  return save.levelRecords[level];
}
