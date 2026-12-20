import React, { useMemo } from 'react';
import { isLevelUnlocked } from '../game/storage';
import type { SaveData } from '../game/types';

interface LevelSelectProps {
  save: SaveData;
  onSelectLevel: (level: number) => void;
  onBack: () => void;
}

interface LevelSection {
  id: string;
  title: string;
  subtitle: string;
  start: number;
  end: number;
  headerBg: string;
  headerText: string;
}

const SECTIONS: LevelSection[] = [
  {
    id: 'bot',
    title: 'BOT',
    subtitle: 'Easy warm-up traps',
    start: 1,
    end: 20,
    headerBg: '#D46608',
    headerText: '#FFE6A3',
  },
  {
    id: 'normal',
    title: 'NORMAL',
    subtitle: 'Classic timing & tricks',
    start: 21,
    end: 40,
    headerBg: '#B84A07',
    headerText: '#FFE6A3',
  },
  {
    id: 'skilled',
    title: 'SKILLED',
    subtitle: 'Fast traps & decoys',
    start: 41,
    end: 60,
    headerBg: '#993207',
    headerText: '#FFE6A3',
  },
  {
    id: 'pro',
    title: 'PRO',
    subtitle: 'Precision challenges',
    start: 61,
    end: 80,
    headerBg: '#7A1E08',
    headerText: '#F7C753',
  },
  {
    id: 'devil',
    title: 'DEVIL',
    subtitle: 'Extreme trap sequences',
    start: 81,
    end: 100,
    headerBg: '#5B0900',
    headerText: '#F7C753',
  },
];

export const LevelSelect: React.FC<LevelSelectProps> = ({ save, onSelectLevel, onBack }) => {
  const completedSet = useMemo(() => new Set(save.completedLevels), [save.completedLevels]);

  return (
    <div className="flex h-full w-full flex-col bg-[#F7C753]">
      {/* Header bar — clean, no future count spoilers */}
      <div className="flex shrink-0 items-center justify-between bg-[#661400] px-4 py-3 text-[#F7C753] sm:px-6">
        <button
          type="button"
          onClick={onBack}
          className="pixel-text cursor-pointer border-2 border-[#F7C753] px-3 py-1 text-xs font-black hover:bg-[#822004] whitespace-nowrap"
        >
          ◀ BACK
        </button>
        <h2 className="pixel-text text-lg tracking-wider sm:text-xl">LEVELS</h2>
        <div className="w-16" />
      </div>

      {/* Single continuous scrollable list of 100 levels divided into Bot, Normal, Skilled, Pro, Devil */}
      <div className="retro-scroll flex-1 overflow-y-auto px-4 py-4 sm:px-6">
        <div className="mx-auto flex max-w-[680px] flex-col gap-6 pb-6">
          {SECTIONS.map((sec) => {
            const nums: number[] = [];
            for (let i = sec.start; i <= sec.end; i++) nums.push(i);

            return (
              <section key={sec.id} className="flex flex-col gap-3">
                {/* Clean section divider header */}
                <div
                  className="flex items-center justify-between border-[3px] border-[#4A1800] px-3.5 py-2"
                  style={{ backgroundColor: sec.headerBg, color: sec.headerText }}
                >
                  <span className="pixel-text text-base tracking-widest sm:text-lg">
                    {sec.title}
                  </span>
                  <span className="text-[11px] font-bold opacity-90">
                    {sec.subtitle}
                  </span>
                </div>

                {/* 5-column retro arched door grid (20 levels per section = 100 total) */}
                <div className="grid grid-cols-5 gap-2.5 sm:gap-3.5">
                  {nums.map((lvl) => {
                    const isUnlocked = isLevelUnlocked(save, lvl);
                    const isCompleted = completedSet.has(lvl);
                    const isCurrent = lvl === save.currentLevel;
                    const isBoss = lvl % 10 === 0;

                    return (
                      <button
                        key={lvl}
                        type="button"
                        disabled={!isUnlocked}
                        aria-label={isUnlocked ? `Play Level ${lvl}` : 'Locked Level'}
                        onClick={() => isUnlocked && onSelectLevel(lvl)}
                        className={`relative flex flex-col items-center justify-center py-1 transition-transform ${
                          isUnlocked
                            ? 'cursor-pointer hover:-translate-y-0.5 active:translate-y-0'
                            : 'cursor-not-allowed opacity-70'
                        }`}
                      >
                        <div className="relative h-14 w-12 sm:h-16 sm:w-14">
                          <svg viewBox="0 0 48 56" className="pointer-events-none h-full w-full">
                            {isBoss && isUnlocked && (
                              <>
                                <polygon points="8,14 2,2 15,10" fill="#5A1E04" />
                                <polygon points="40,14 46,2 33,10" fill="#5A1E04" />
                              </>
                            )}
                            <path
                              d="M4 52 V20 Q4 6 24 6 Q44 6 44 20 V52 Z"
                              fill={
                                !isUnlocked
                                  ? '#D5A246'
                                  : isCurrent
                                  ? '#FFE680'
                                  : isCompleted
                                  ? '#D46608'
                                  : '#F0BC46'
                              }
                              stroke={isCurrent ? '#661400' : '#4A1800'}
                              strokeWidth={isCurrent ? '4' : '3'}
                            />
                            {!isUnlocked ? (
                              /* Simple retro lock silhouette — keeps upcoming levels hidden */
                              <g fill="#6B3E0B">
                                <path
                                  d="M18 27 V23 A6 6 0 0 1 30 23 V27"
                                  fill="none"
                                  stroke="#6B3E0B"
                                  strokeWidth="3"
                                />
                                <rect x="16" y="27" width="16" height="13" />
                              </g>
                            ) : (
                              isCompleted && (
                                <path
                                  d="M16 39 L22 45 L33 32"
                                  fill="none"
                                  stroke="#2A0B00"
                                  strokeWidth="3.5"
                                  strokeLinecap="square"
                                />
                              )
                            )}
                          </svg>

                          {/* Only show level number once unlocked */}
                          {isUnlocked && (
                            <span
                              className={`pixel-text pointer-events-none absolute inset-x-0 top-3.5 text-center text-xs tabular-nums sm:top-4 sm:text-sm ${
                                isCompleted ? 'text-[#FFE680]' : 'text-[#2A0B00]'
                              }`}
                            >
                              {lvl}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
};
