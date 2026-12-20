import React from 'react';
import type { RankInfo } from '../game/types';

interface RankBadgeProps {
  rank: RankInfo;
  size?: 'sm' | 'md' | 'lg';
}

export const RankBadge: React.FC<RankBadgeProps> = ({ rank, size = 'md' }) => {
  const dim = size === 'sm' ? 'h-9 w-9' : size === 'lg' ? 'h-20 w-20' : 'h-14 w-14';
  const fontSize = size === 'sm' ? 24 : rank.symbol.length > 2 ? 19 : 26;

  return (
    <div className={`${dim} shrink-0`} title={rank.name}>
      <svg viewBox="0 0 64 64" className="h-full w-full">
        {/* Shield/door silhouette matching classic arcade aesthetic */}
        <path
          d="M10 6 H54 V40 L32 58 L10 40 Z"
          fill={rank.badgeColor}
          stroke="#2A0B00"
          strokeWidth="4"
          strokeLinejoin="miter"
        />
        <path
          d="M16 12 H48 V36 L32 49 L16 36 Z"
          fill="none"
          stroke={rank.accentColor}
          strokeWidth="2.5"
        />
        {rank.index >= 9 && (
          <>
            <polygon points="10,6 2,0 18,6" fill="#2A0B00" />
            <polygon points="54,6 62,0 46,6" fill="#2A0B00" />
          </>
        )}
        <text
          x="32"
          y="35"
          textAnchor="middle"
          fill={rank.index >= 4 ? rank.accentColor : '#2A0B00'}
          fontFamily="Courier New, monospace"
          fontWeight="900"
          fontSize={fontSize}
        >
          {rank.symbol}
        </text>
      </svg>
    </div>
  );
};
