import React from 'react';
import type { SaveData } from '../game/types';

interface TitleMenuProps {
  save: SaveData;
  onPlay: () => void;
  onContinue: () => void;
  onLevelSelect: () => void;
  onFriends: () => void;
}

export const TitleMenu: React.FC<TitleMenuProps> = ({
  save,
  onPlay,
  onContinue,
  onLevelSelect,
  onFriends,
}) => {
  const hasProgress = save.completedLevels.length > 0 || save.currentLevel > 1;

  // Classic jagged stalactite ceiling pattern matching the reference video header
  const spikes = Array.from({ length: 34 }, (_, i) => {
    const x1 = i * 24;
    const h = 14 + ((i * 19) % 26);
    const xm = x1 + 12;
    const x2 = x1 + 24;
    return `${x1},0 ${xm},${h} ${x2},0`;
  }).join(' ');

  // Classic decorative winding path preview in the lower background
  const nodes = [
    { x: 110, y: 80, done: true },
    { x: 185, y: 58, done: save.highestLevel > 2 },
    { x: 265, y: 84, done: save.highestLevel > 4 },
    { x: 350, y: 55, done: save.highestLevel > 6 },
    { x: 435, y: 82, active: true },
    { x: 525, y: 54, locked: true },
    { x: 615, y: 80, locked: true },
    { x: 700, y: 60, boss: true },
  ];

  return (
    <div className="relative flex h-full w-full flex-col justify-between overflow-hidden bg-[#F7C753]">
      {/* Jagged maroon devil ceiling + title */}
      <div className="relative z-10 shrink-0 bg-[#661400] pt-4 pb-4 text-center sm:pt-6 sm:pb-5">
        <h1 className="pixel-text text-3xl tracking-[0.14em] text-[#D86B14] drop-shadow-[0_3px_0_#2A0B00] sm:text-6xl">
          TRAP TRIAL
        </h1>
        <svg
          viewBox="0 0 816 44"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -bottom-[28px] left-0 h-[30px] w-full sm:-bottom-[36px] sm:h-[38px]"
        >
          <polygon points={`0,0 816,0 816,4 ${spikes}`} fill="#661400" />
        </svg>
      </div>

      {/* Subtle classic winding map background */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[44%] opacity-40">
        <svg viewBox="0 0 800 130" preserveAspectRatio="xMidYMax slice" className="h-full w-full">
          <path
            d="M 110 80 Q 148 52 185 58 T 265 84 T 350 55 T 435 82 T 525 54 T 615 80 T 700 60"
            fill="none"
            stroke="#8B3A08"
            strokeWidth="4"
            strokeDasharray="6 8"
          />
          {nodes.map((n, idx) => (
            <g key={idx} transform={`translate(${n.x - 14}, ${n.y - 22})`}>
              {n.boss ? (
                <>
                  <path d="M2 38 V14 Q14 2 26 14 V38 Z" fill="#8C3A06" stroke="#5A1E04" strokeWidth="3" />
                  <polygon points="4,12 0,2 10,8" fill="#5A1E04" />
                  <polygon points="24,12 28,2 18,8" fill="#5A1E04" />
                </>
              ) : (
                <path
                  d="M4 34 V14 Q14 4 24 14 V34 Z"
                  fill={n.active ? '#FFE066' : n.done ? '#D46608' : '#E2A238'}
                  stroke="#5A1E04"
                  strokeWidth="3"
                />
              )}
              {n.active && (
                <polygon points="14,-2 8,-12 20,-12" fill="#5A1E04" />
              )}
            </g>
          ))}
        </svg>
      </div>

      {/* Main action cluster — clean and focused */}
      <div className="relative z-20 flex flex-1 flex-col items-center justify-center gap-3 overflow-y-auto px-4 pt-9 pb-4 sm:pt-10">
        <div className="flex w-full max-w-[340px] flex-col gap-3 sm:max-w-[360px]">
          <button
            type="button"
            onClick={onPlay}
            className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#6D1800] py-3.5 text-lg text-[#F7C753] transition-colors hover:bg-[#822004] sm:py-4 sm:text-xl whitespace-nowrap"
          >
            PLAY
          </button>

          {hasProgress && (
            <button
              type="button"
              onClick={onContinue}
              className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#D46608] py-3 text-base text-[#2A0B00] transition-colors hover:bg-[#E07210] sm:text-lg whitespace-nowrap"
            >
              CONTINUE — LEVEL {save.currentLevel}
            </button>
          )}

          <button
            type="button"
            onClick={onLevelSelect}
            className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#F2B83B] py-3 text-sm text-[#2A0B00] transition-colors hover:bg-[#F7C753] sm:text-base whitespace-nowrap"
          >
            LEVEL SELECT
          </button>

          <button
            type="button"
            onClick={onFriends}
            className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#8C3A06] py-3 text-xs text-[#FFE066] transition-colors hover:bg-[#A34608] sm:text-sm whitespace-nowrap"
          >
            PLAY WITH FRIENDS
          </button>
        </div>
      </div>

      {/* Subtle footer line */}
      <div className="relative z-10 flex items-center justify-center px-4 pb-3 text-[11px] font-bold tracking-wider text-[#5A1E04] sm:pb-4">
        <span>TRAP TRIAL · CLASSIC 2D</span>
      </div>
    </div>
  );
};
