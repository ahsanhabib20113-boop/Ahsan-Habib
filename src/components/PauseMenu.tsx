import React from 'react';
import type { EngineSnapshot } from '../game/types';

interface PauseMenuProps {
  snapshot: EngineSnapshot;
  roomCode?: string | null;
  onResume: () => void;
  onRestart: () => void;
  onLevelSelect: () => void;
  onMainMenu: () => void;
  onBackToLobby?: () => void;
}

export const PauseMenu: React.FC<PauseMenuProps> = ({
  snapshot,
  roomCode,
  onResume,
  onRestart,
  onLevelSelect,
  onMainMenu,
  onBackToLobby,
}) => {
  return (
    <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#330800]/65 p-4">
      <div className="pixel-border w-full max-w-[340px] bg-[#F7C753] p-5">
        <div className="mb-4 border-b-2 border-[#661400] pb-2 text-center">
          <h2 className="pixel-text text-xl text-[#2A0B00]">PAUSED</h2>
          <div className="mt-0.5 text-xs font-bold tabular-nums text-[#5A1E04]">
            LEVEL {snapshot.levelNumber}
            {roomCode ? ` · ROOM ${roomCode}` : ''}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#6D1800] py-2.5 text-sm text-[#F7C753] whitespace-nowrap"
          >
            RESUME
          </button>
          <button
            type="button"
            onClick={onRestart}
            className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#D46608] py-2.5 text-sm text-[#2A0B00] whitespace-nowrap"
          >
            RESTART LEVEL
          </button>
          {roomCode && onBackToLobby ? (
            <button
              type="button"
              onClick={onBackToLobby}
              className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#F2B83B] py-2.5 text-sm text-[#2A0B00] whitespace-nowrap"
            >
              ROOM LOBBY
            </button>
          ) : (
            <button
              type="button"
              onClick={onLevelSelect}
              className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#F2B83B] py-2.5 text-sm text-[#2A0B00] whitespace-nowrap"
            >
              LEVEL SELECT
            </button>
          )}
          <button
            type="button"
            onClick={onMainMenu}
            className="pixel-text cursor-pointer border-2 border-[#4A1800] bg-[#E8AA2C] py-2 text-xs text-[#2A0B00] whitespace-nowrap"
          >
            {roomCode ? 'LEAVE ROOM' : 'MAIN MENU'}
          </button>
        </div>
      </div>
    </div>
  );
};

