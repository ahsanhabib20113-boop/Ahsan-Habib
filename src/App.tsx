import { useCallback, useEffect, useRef, useState } from 'react';
import { LevelSelect } from './components/LevelSelect';
import { PauseMenu } from './components/PauseMenu';
import { RankBadge } from './components/RankBadge';
import { TitleMenu } from './components/TitleMenu';
import { TouchControls } from './components/TouchControls';
import { soundEngine } from './game/audio';
import { TrapGameEngine } from './game/engine';
import { getTierForLevel } from './game/levels';
import { getRankForSave } from './game/ranking';
import {
  ensureLevelRecord,
  isLevelUnlocked,
  loadSave,
  persistSave,
  recoverFromIndexedDB,
} from './game/storage';
import type {
  EngineSnapshot,
  GameSettings,
  RankInfo,
  SaveData,
  ScreenState,
} from './game/types';

export default function App() {
  const [save, setSave] = useState<SaveData>(() => loadSave());
  const [screen, setScreen] = useState<ScreenState>('TITLE_MENU');
  const [prevScreen, setPrevScreen] = useState<ScreenState>('TITLE_MENU');
  const [rankUpBanner, setRankUpBanner] = useState<RankInfo | null>(null);
  const [snapshot, setSnapshot] = useState<EngineSnapshot>(() => ({
    levelNumber: save.currentLevel,
    tier: getTierForLevel(save.currentLevel),
    attempt: 1,
    deathsThisLevel: 0,
    canSkip: false,
    reversed: false,
    lowGravity: false,
    gravityFlipped: false,
    elapsedMs: 0,
  }));

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TrapGameEngine | null>(null);
  const saveRef = useRef<SaveData>(save);
  const rankToastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    soundEngine.setEnabled(save.settings.soundEnabled);
    engineRef.current?.setOptions({
      fastTransition: save.settings.fastTransition,
      hapticsEnabled: save.settings.hapticsEnabled,
    });
  }, [save.settings]);

  useEffect(() => {
    if (save.completedLevels.length === 0 && save.totalAttempts === 0) {
      recoverFromIndexedDB().then((recovered) => {
        if (
          recovered &&
          (recovered.completedLevels.length > 0 || recovered.totalAttempts > 0)
        ) {
          persistSave(recovered);
          setSave(recovered);
        }
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const commitSave = useCallback((mutator: (draft: SaveData) => void) => {
    const prev = saveRef.current;
    const next: SaveData = {
      ...prev,
      completedLevels: [...prev.completedLevels],
      levelRecords: { ...prev.levelRecords },
      settings: { ...prev.settings },
    };
    mutator(next);
    persistSave(next);
    saveRef.current = next;
    setSave(next);
  }, []);

  const triggerRankCheck = useCallback((updatedSave: SaveData) => {
    const { current } = getRankForSave(updatedSave);
    if (current.index > updatedSave.currentRankIndex) {
      updatedSave.currentRankIndex = current.index;
      soundEngine.rankUp();
      setRankUpBanner(current);
      if (rankToastTimerRef.current) window.clearTimeout(rankToastTimerRef.current);
      rankToastTimerRef.current = window.setTimeout(() => {
        setRankUpBanner(null);
      }, 3400);
    }
  }, []);

  const gameMounted = screen === 'PLAYING' || screen === 'PAUSED';

  useEffect(() => {
    if (!gameMounted || !canvasRef.current) {
      engineRef.current?.destroy();
      engineRef.current = null;
      return;
    }

    const startTarget = isLevelUnlocked(saveRef.current, saveRef.current.currentLevel)
      ? saveRef.current.currentLevel
      : 1;

    const engine = new TrapGameEngine(canvasRef.current, startTarget, {
      onAttemptStart: (level) => {
        commitSave((draft) => {
          if (!isLevelUnlocked(draft, level)) return;
          draft.currentLevel = level;
          draft.totalAttempts += 1;
          const rec = ensureLevelRecord(draft, level);
          rec.attempts += 1;
          rec.lastPlayedAt = Date.now();
        });
      },
      onPlayerDie: (level) => {
        commitSave((draft) => {
          draft.totalDeaths += 1;
          draft.currentStreak = 0;
          const rec = ensureLevelRecord(draft, level);
          rec.deaths += 1;
          rec.lastPlayedAt = Date.now();
        });
      },
      onLevelComplete: (level, timeMs) => {
        commitSave((draft) => {
          // Strict sequential completion verification: only accept completion of an unlocked level
          if (!isLevelUnlocked(draft, level)) return;
          const rec = ensureLevelRecord(draft, level);
          const diedBeforeOnClear = rec.deaths > 0;
          rec.completed = true;
          rec.lastPlayedAt = Date.now();
          if (rec.bestTimeMs === null || timeMs < rec.bestTimeMs) {
            rec.bestTimeMs = timeMs;
          }
          if (!draft.completedLevels.includes(level)) {
            draft.completedLevels.push(level);
            draft.completedLevels.sort((a, b) => a - b);
          }
          if (!diedBeforeOnClear) {
            draft.currentStreak += 1;
            if (draft.currentStreak > draft.bestStreak) {
              draft.bestStreak = draft.currentStreak;
            }
          }
          const nextLevel = level + 1;
          draft.currentLevel = nextLevel;
          draft.totalPlayTimeMs += timeMs;
          triggerRankCheck(draft);
        });
      },
      onSnapshot: (snap) => {
        setSnapshot(snap);
      },
    });

    engine.setOptions({
      fastTransition: saveRef.current.settings.fastTransition,
      hapticsEnabled: saveRef.current.settings.hapticsEnabled,
    });
    engine.start();
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameMounted]);

  useEffect(() => {
    engineRef.current?.setPaused(screen !== 'PLAYING');
  }, [screen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      soundEngine.unlock();

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (screen === 'PLAYING') {
          e.preventDefault();
          soundEngine.click();
          setScreen('PAUSED');
        } else if (screen === 'PAUSED') {
          e.preventDefault();
          soundEngine.click();
          setScreen('PLAYING');
        }
        return;
      }

      if (screen !== 'PLAYING' || !engineRef.current) return;

      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        engineRef.current.setInput('left', true);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        engineRef.current.setInput('right', true);
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        if (!e.repeat) {
          engineRef.current.setInput('jump', true);
        }
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        soundEngine.click();
        engineRef.current.restartLevel(true);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (!engineRef.current) return;
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        engineRef.current.setInput('left', false);
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        engineRef.current.setInput('right', false);
      } else if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        engineRef.current.setInput('jump', false);
      }
    };

    const onBlur = () => {
      engineRef.current?.clearInputs();
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [screen]);

  // Strict guard: impossible to enter any locked level via UI or URL manipulation
  const startLevel = (levelNumber: number) => {
    const requested = Math.max(1, Math.floor(levelNumber));
    if (!isLevelUnlocked(saveRef.current, requested)) {
      soundEngine.trap();
      return;
    }
    soundEngine.unlock();
    soundEngine.click();
    commitSave((draft) => {
      draft.currentLevel = requested;
    });
    if (engineRef.current) {
      engineRef.current.loadLevel(requested, true, 0, 0);
    }
    setScreen('PLAYING');
  };

  const handleControlChange = useCallback((key: 'left' | 'right' | 'jump', pressed: boolean) => {
    soundEngine.unlock();
    engineRef.current?.setInput(key, pressed);
  }, []);

  const updateSettings = (patch: Partial<GameSettings>) => {
    soundEngine.click();
    commitSave((draft) => {
      draft.settings = { ...draft.settings, ...patch };
    });
  };

  const openLevelSelect = () => {
    soundEngine.unlock();
    soundEngine.click();
    setPrevScreen(screen === 'PLAYING' ? 'PAUSED' : screen);
    setScreen('LEVEL_SELECT');
  };

  return (
    <div className="relative flex h-dvh w-screen items-center justify-center overflow-hidden bg-[#F7A924]">
      {/* Rank Up Animated Toast */}
      {rankUpBanner && (
        <div className="animate-rank-toast pointer-events-none fixed left-1/2 top-4 z-50 flex items-center gap-3 border-[3px] border-[#2A0B00] bg-[#661400] px-4 py-2 text-[#F7C753] shadow-lg">
          <RankBadge rank={rankUpBanner} size="sm" />
          <div>
            <div className="text-[10px] font-bold tracking-widest text-[#FFCB57]">RANK UP</div>
            <div className="pixel-text text-sm sm:text-base">{rankUpBanner.name}</div>
          </div>
        </div>
      )}

      {/* Full-height comfortable container on menus; EXACT 20:9 playfield (1600x720) during gameplay */}
      <div
        className={
          gameMounted
            ? 'relative flex h-full w-full flex-col items-center justify-center overflow-hidden bg-[#F7A924] sm:h-auto sm:aspect-[20/9] sm:max-h-dvh sm:max-w-[calc(100dvh*20/9)] sm:bg-[#F7C753]'
            : 'relative h-full w-full max-w-[1000px] overflow-hidden bg-[#F7C753] sm:h-auto sm:aspect-[20/9] sm:max-h-dvh sm:max-w-[calc(100dvh*20/9)]'
        }
      >
        {screen === 'TITLE_MENU' && (
          <TitleMenu
            save={save}
            onPlay={() => startLevel(1)}
            onContinue={() => startLevel(save.currentLevel)}
            onLevelSelect={openLevelSelect}
          />
        )}

        {screen === 'LEVEL_SELECT' && (
          <LevelSelect
            save={save}
            onSelectLevel={startLevel}
            onBack={() => {
              soundEngine.click();
              setScreen(prevScreen);
            }}
          />
        )}

        {gameMounted && (
          <div className="relative flex h-full w-full flex-col justify-center overflow-hidden bg-[#F7A924] sm:block sm:bg-[#F7C753]">
            {/* Exact 20:9 playfield matching 1600×720 reference ratio with zero stretching */}
            <div className="relative aspect-[20/9] w-full shrink-0 overflow-hidden bg-[#F7C753] sm:h-full sm:w-full">
              <canvas
                ref={canvasRef}
                className="block h-full w-full"
                style={{ imageRendering: 'pixelated' }}
              />

              {/* Ultra-clean minimal HUD: Pause, Sound toggle, and LEVEL number ONLY (no attempt/fail/skip) */}
              <div className="pointer-events-none absolute inset-x-0 top-0 z-30 flex items-center justify-between px-3 pt-2.5 sm:px-4 sm:pt-3">
                <div className="pointer-events-auto flex items-center gap-2">
                  <button
                    type="button"
                    aria-label="Pause Game"
                    onClick={() => {
                      soundEngine.click();
                      setScreen('PAUSED');
                    }}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center border-2 border-[#661400] bg-[#661400] text-[#F7C753] transition-colors hover:bg-[#822004]"
                  >
                    <svg viewBox="0 0 24 24" className="pointer-events-none h-4 w-4 fill-current">
                      <polygon points="16,4 6,12 16,20" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    aria-label={save.settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
                    onClick={() => updateSettings({ soundEnabled: !save.settings.soundEnabled })}
                    className="flex h-9 w-9 cursor-pointer items-center justify-center border-2 border-[#661400] bg-[#F7C753]/85 text-[#661400] hover:bg-[#661400] hover:text-[#F7C753]"
                  >
                    {save.settings.soundEnabled ? (
                      <svg viewBox="0 0 24 24" className="pointer-events-none h-4 w-4 fill-none stroke-current" strokeWidth="2.5">
                        <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="currentColor" />
                        <path d="M15.5 8.5a5 5 0 0 1 0 7" />
                      </svg>
                    ) : (
                      <svg viewBox="0 0 24 24" className="pointer-events-none h-4 w-4 fill-none stroke-current" strokeWidth="2.5">
                        <polygon points="11,5 6,9 2,9 2,15 6,15 11,19" fill="currentColor" />
                        <line x1="16" y1="9" x2="21" y2="15" />
                        <line x1="21" y1="9" x2="16" y2="15" />
                      </svg>
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-3 text-xs font-black tabular-nums tracking-wider text-[#4A1800] sm:text-sm">
                  <span>LEVEL: {snapshot.levelNumber}</span>
                </div>
              </div>

              {(snapshot.reversed || snapshot.lowGravity || snapshot.gravityFlipped) && (
                <div className="pointer-events-none absolute left-1/2 top-11 z-20 -translate-x-1/2 text-[11px] font-black tracking-wider text-[#7A1E08]">
                  {snapshot.reversed
                    ? 'CONTROLS REVERSED'
                    : snapshot.gravityFlipped
                    ? 'GRAVITY FLIPPED'
                    : 'LOW GRAVITY'}
                </div>
              )}
            </div>

            {screen === 'PLAYING' && (
              <TouchControls
                onControlChange={handleControlChange}
                large={save.settings.largeButtons}
                showHints={save.settings.showControlHints}
              />
            )}

            {screen === 'PAUSED' && (
              <PauseMenu
                snapshot={snapshot}
                onResume={() => {
                  soundEngine.click();
                  setScreen('PLAYING');
                }}
                onRestart={() => {
                  soundEngine.click();
                  setScreen('PLAYING');
                  engineRef.current?.restartLevel(true);
                }}
                onLevelSelect={openLevelSelect}
                onMainMenu={() => {
                  soundEngine.click();
                  setScreen('TITLE_MENU');
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
