import type { RankInfo, SaveData } from './types';

export const RANKS: RankInfo[] = [
  {
    index: 0,
    name: 'New Player',
    minScore: 0,
    minCompleted: 0,
    badgeColor: '#B87A35',
    accentColor: '#5A1E04',
    symbol: 'I',
  },
  {
    index: 1,
    name: 'Beginner',
    minScore: 100,
    minCompleted: 2,
    badgeColor: '#C97B18',
    accentColor: '#4A1800',
    symbol: 'II',
  },
  {
    index: 2,
    name: 'Runner',
    minScore: 300,
    minCompleted: 6,
    badgeColor: '#D46608',
    accentColor: '#3A1100',
    symbol: 'III',
  },
  {
    index: 3,
    name: 'Skilled Player',
    minScore: 650,
    minCompleted: 12,
    badgeColor: '#BA4B0E',
    accentColor: '#2A0B00',
    symbol: 'IV',
  },
  {
    index: 4,
    name: 'Advanced Player',
    minScore: 1200,
    minCompleted: 20,
    badgeColor: '#9E320C',
    accentColor: '#F7C753',
    symbol: 'V',
  },
  {
    index: 5,
    name: 'Expert',
    minScore: 2200,
    minCompleted: 35,
    badgeColor: '#8B1E0A',
    accentColor: '#F9D678',
    symbol: 'VI',
  },
  {
    index: 6,
    name: 'Master',
    minScore: 3800,
    minCompleted: 60,
    badgeColor: '#6D1408',
    accentColor: '#F9D678',
    symbol: 'VII',
  },
  {
    index: 7,
    name: 'Elite',
    minScore: 6500,
    minCompleted: 100,
    badgeColor: '#5A0E08',
    accentColor: '#FFCA4B',
    symbol: 'VIII',
  },
  {
    index: 8,
    name: 'Legendary',
    minScore: 11000,
    minCompleted: 175,
    badgeColor: '#4D1F3F',
    accentColor: '#FFD66B',
    symbol: 'IX',
  },
  {
    index: 9,
    name: 'Devil Player',
    minScore: 20000,
    minCompleted: 300,
    badgeColor: '#440600',
    accentColor: '#FF5C2B',
    symbol: 'X',
  },
  {
    index: 10,
    name: 'Ultimate Legend',
    minScore: 36000,
    minCompleted: 500,
    badgeColor: '#1E0602',
    accentColor: '#FFE066',
    symbol: 'MAX',
  },
];

/**
 * Computes a skill-weighted rank score combining completed levels,
 * death efficiency, attempts per clear, highest level reached, and streaks.
 */
export function computeRankScore(save: SaveData): number {
  const completed = save.completedLevels.length;
  if (completed === 0 && save.totalAttempts === 0) return 0;

  const avgDeaths = completed > 0 ? save.totalDeaths / completed : save.totalDeaths;
  const efficiencyFactor =
    completed > 0 ? Math.max(0.55, Math.min(1.65, 1.55 - avgDeaths * 0.08)) : 0.6;

  // Higher level tiers grant richer base points
  let levelWeightedPoints = 0;
  for (const lvl of save.completedLevels) {
    levelWeightedPoints += 42 + Math.floor(Math.sqrt(lvl) * 14);
  }

  const streakBonus = save.bestStreak * 18;
  const heightBonus = Math.max(0, save.highestLevel - 1) * 8;
  const raw = (levelWeightedPoints * efficiencyFactor) + streakBonus + heightBonus;
  return Math.max(0, Math.round(raw));
}

export function getRankForSave(save: SaveData): {
  current: RankInfo;
  next: RankInfo | null;
  score: number;
  progress: number;
  efficiencyPercent: number;
  avgDeathsPerClear: number;
} {
  const score = computeRankScore(save);
  const completed = save.completedLevels.length;

  let current = RANKS[0];
  for (let i = RANKS.length - 1; i >= 0; i--) {
    const r = RANKS[i];
    if (score >= r.minScore && completed >= r.minCompleted) {
      current = r;
      break;
    }
  }

  const next = current.index < RANKS.length - 1 ? RANKS[current.index + 1] : null;
  let progress = 1;
  if (next) {
    const scoreRatio = Math.min(
      1,
      Math.max(0, (score - current.minScore) / Math.max(1, next.minScore - current.minScore))
    );
    const levelRatio = Math.min(
      1,
      Math.max(0, (completed - current.minCompleted) / Math.max(1, next.minCompleted - current.minCompleted))
    );
    progress = Math.min(scoreRatio, levelRatio * 1.05);
    progress = Math.max(0, Math.min(1, progress));
  }

  const avgDeathsPerClear = completed > 0 ? save.totalDeaths / completed : save.totalDeaths;
  const efficiencyPercent =
    save.totalAttempts > 0
      ? Math.round(Math.min(100, (completed / Math.max(1, save.totalAttempts)) * 100))
      : 100;

  return { current, next, score, progress, efficiencyPercent, avgDeathsPerClear };
}
