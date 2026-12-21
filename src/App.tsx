import { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FriendsLobby } from './components/FriendsLobby';
import { LevelSelect } from './components/LevelSelect';
import { MemeWheel } from './components/MemeWheel';
import { PauseMenu } from './components/PauseMenu';
import { RankBadge } from './components/RankBadge';
import { TitleMenu } from './components/TitleMenu';
import { TouchControls } from './components/TouchControls';
import { soundEngine } from './game/audio';
import { TrapGameEngine } from './game/engine';
import { getTierForLevel } from './game/levels';
import {
  MEME_SEND_COOLDOWN_MS,
  getMemeById,
  playMemeSound,
  stopMemeSound,
  type MemeSound,
} from './game/memes';
import {
  DISPLAY_NAME_MAX,
  getOrCreatePlayerId,
  leaveRoom,
  publishPlayerState,
  returnRoomToLobby,
  sendRoomMemeSound,
  startMultiplayerRound,
  subscribeToRoom,
  subscribeToRoomPlayers,
} from './game/multiplayer';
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
  RoomDoc,
  RoomPlayerDoc,
  SaveData,
  ScreenState,
} from './game/types';

const MP_NAME_KEY = 'trap_trial_mp_name_v1';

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

  // Local player identity (no Google sign-in required — just save your name!)
  const [playerId] = useState<string>(() => getOrCreatePlayerId());
  const [playerName, setPlayerName] = useState<string>(() => {
    try {
      return (localStorage.getItem(MP_NAME_KEY) || '').trim().slice(0, DISPLAY_NAME_MAX);
    } catch {
      return '';
    }
  });
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<RoomDoc | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<RoomPlayerDoc[]>([]);
  const [mpAutoAdvanceIn, setMpAutoAdvanceIn] = useState<number | null>(null);
  const [mpToast, setMpToast] = useState<string | null>(null);
  const [memeWheelOpen, setMemeWheelOpen] = useState(false);
  const [memeCooldownLeftMs, setMemeCooldownLeftMs] = useState(0);
  const [aiFriendActive, setAiFriendActive] = useState(false);
  const [aiScore, setAiScore] = useState<{ you: number; ai: number }>({ you: 0, ai: 0 });
  const [aiRoundBanner, setAiRoundBanner] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TrapGameEngine | null>(null);
  const saveRef = useRef<SaveData>(save);
  const rankToastTimerRef = useRef<number | null>(null);
  const mpToastTimerRef = useRef<number | null>(null);
  const aiBannerTimerRef = useRef<number | null>(null);
  const aiFriendActiveRef = useRef<boolean>(false);
  const memeCooldownUntilRef = useRef<number>(0);
  const lastSoundSeqRef = useRef<number | null>(null);
  const lastLocalSoundSeqRef = useRef<number>(-1);
  const lastRoundIdRef = useRef<number>(-1);
  const lastSyncSigRef = useRef<string>('');
  const autoAdvanceTriggeredRef = useRef<number>(-1);
  const lastSeenDeathsRef = useRef<Map<string, number>>(new Map());
  const teamRestartGraceUntilRef = useRef<number>(0);
  const activeRoomRef = useRef<RoomDoc | null>(null);
  const roomPlayersRef = useRef<RoomPlayerDoc[]>([]);
  const playerNameRef = useRef<string>(playerName);

  const showMpToast = useCallback((msg: string) => {
    setMpToast(msg);
    if (mpToastTimerRef.current) window.clearTimeout(mpToastTimerRef.current);
    mpToastTimerRef.current = window.setTimeout(() => {
      setMpToast(null);
    }, 1800);
  }, []);

  const showAiBanner = useCallback((msg: string) => {
    setAiRoundBanner(msg);
    if (aiBannerTimerRef.current) window.clearTimeout(aiBannerTimerRef.current);
    aiBannerTimerRef.current = window.setTimeout(() => {
      setAiRoundBanner(null);
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (rankToastTimerRef.current) window.clearTimeout(rankToastTimerRef.current);
      if (mpToastTimerRef.current) window.clearTimeout(mpToastTimerRef.current);
      if (aiBannerTimerRef.current) window.clearTimeout(aiBannerTimerRef.current);
      stopMemeSound();
    };
  }, []);

  useEffect(() => {
    aiFriendActiveRef.current = aiFriendActive;
  }, [aiFriendActive]);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    activeRoomRef.current = activeRoom;
  }, [activeRoom]);

  useEffect(() => {
    roomPlayersRef.current = roomPlayers;
  }, [roomPlayers]);

  useEffect(() => {
    playerNameRef.current = playerName;
  }, [playerName]);

  const handleSavePlayerName = useCallback((name: string) => {
    const trimmed = name.replace(/\s+/g, ' ').trim().slice(0, DISPLAY_NAME_MAX);
    setPlayerName(trimmed);
    try {
      localStorage.setItem(MP_NAME_KEY, trimmed);
    } catch {
      // Ignore storage error
    }
  }, []);

  useEffect(() => {
    soundEngine.setEnabled(save.settings.soundEnabled);
    if (!save.settings.soundEnabled) {
      stopMemeSound();
    }
    engineRef.current?.setOptions({
      fastTransition: save.settings.fastTransition,
      hapticsEnabled: save.settings.hapticsEnabled,
    });
  }, [save.settings]);

  // Smooth cooldown countdown tick while meme wheel is open in multiplayer
  const isMemeCoolingDown = memeCooldownLeftMs > 0;
  useEffect(() => {
    if (!memeWheelOpen || !isMemeCoolingDown) return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, memeCooldownUntilRef.current - Date.now());
      setMemeCooldownLeftMs(left);
    }, 100);
    return () => window.clearInterval(timer);
  }, [memeWheelOpen, isMemeCoolingDown]);

  useEffect(() => {
    if (screen !== 'PLAYING' && memeWheelOpen) {
      setMemeWheelOpen(false);
    }
  }, [screen, memeWheelOpen]);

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

  // Subscribe to active multiplayer room & friends list when joined
  useEffect(() => {
    if (!activeRoomCode) {
      setActiveRoom(null);
      setRoomPlayers([]);
      lastRoundIdRef.current = -1;
      lastSoundSeqRef.current = null;
      lastLocalSoundSeqRef.current = -1;
      return;
    }

    const unsubRoom = subscribeToRoom(
      activeRoomCode,
      (room) => {
        if (!room) {
          setActiveRoom(null);
          setActiveRoomCode(null);
          setRoomPlayers([]);
          lastRoundIdRef.current = -1;
          lastSoundSeqRef.current = null;
          lastLocalSoundSeqRef.current = -1;
          setMpToast(null);
          setMpAutoAdvanceIn(null);
          setScreen((prev) => (prev === 'PLAYING' || prev === 'PAUSED' ? 'FRIENDS_LOBBY' : prev));
          return;
        }
        setActiveRoom(room);

        // Live meme sound receiver: skip initial snapshot on join so old memes never blast
        if (lastSoundSeqRef.current === null) {
          lastSoundSeqRef.current = room.soundEventSeq;
        } else if (room.soundEventSeq > lastSoundSeqRef.current) {
          lastSoundSeqRef.current = room.soundEventSeq;
          const fromSelf = room.soundEventSeq === lastLocalSoundSeqRef.current;
          if (!fromSelf && room.soundKey) {
            const meme = getMemeById(room.soundKey);
            if (meme) {
              playMemeSound(meme.id, saveRef.current.settings.soundEnabled);
            }
          }
        }

        if (room.status === 'playing' && room.roundId !== lastRoundIdRef.current) {
          lastRoundIdRef.current = room.roundId;
          autoAdvanceTriggeredRef.current = -1;
          lastSeenDeathsRef.current.clear();
          teamRestartGraceUntilRef.current = Date.now() + 1200;
          setMpAutoAdvanceIn(null);
          setMpToast(null);
          lastSyncSigRef.current = '';
          setScreen('PLAYING');
          if (engineRef.current) {
            engineRef.current.setMultiplayerMode(true);
            engineRef.current.loadLevel(room.levelNumber, false, 0, 0);
          }
          const t = engineRef.current?.getPlayerTelemetry();
          void publishPlayerState(room.roomCode, playerId, {
            x: t?.x ?? 68,
            y: t?.y ?? 278,
            vx: 0,
            vy: 0,
            facing: 1,
            state: 'idle',
            gravityDir: 1,
            deaths: 0,
            finished: false,
          });
        } else if (room.status === 'lobby') {
          setMpToast(null);
          setMpAutoAdvanceIn(null);
          setScreen((prev) => (prev === 'PLAYING' || prev === 'PAUSED' ? 'FRIENDS_LOBBY' : prev));
        }
      },
      (err) => {
        console.warn('Room listener error:', err);
      }
    );

    const unsubPlayers = subscribeToRoomPlayers(
      activeRoomCode,
      (list) => {
        setRoomPlayers(list);
      },
      (err) => {
        console.warn('Players listener error:', err);
      }
    );

    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [activeRoomCode, playerId]);

  // Push remote friends' positions & local player name into engine for smooth canvas interpolation
  useEffect(() => {
    if (!engineRef.current) return;
    if (!activeRoomCode) {
      engineRef.current.setMultiplayerMode(false);
      return;
    }
    engineRef.current.setMultiplayerMode(true);
    const me = roomPlayers.find((p) => p.uid === playerId);
    if (me) {
      engineRef.current.setPlayerColor(me.color);
      engineRef.current.setPlayerName(me.displayName);
    } else if (playerName) {
      engineRef.current.setPlayerName(playerName);
    }
    engineRef.current.setRemotePlayers(
      roomPlayers
        .filter((p) => p.uid !== playerId)
        .map((p) => ({
          uid: p.uid,
          displayName: p.displayName,
          color: p.color,
          x: p.x,
          y: p.y,
          vx: p.vx,
          vy: p.vy,
          facing: p.facing,
          state: p.state,
          gravityDir: p.gravityDir,
          finished: p.finished,
          deaths: p.deaths,
        }))
    );
  }, [activeRoomCode, playerId, roomPlayers, playerName, screen]);

  // Shared team death rule: if ANY teammate dies mid-level (even if another player already reached the door),
  // restart the current level TOGETHER for everyone!
  useEffect(() => {
    if (!activeRoomCode || activeRoom?.status !== 'playing' || screen !== 'PLAYING') {
      return;
    }

    const inGrace = Date.now() < teamRestartGraceUntilRef.current;
    let triggerFrom: string | null = null;

    for (const p of roomPlayers) {
      if (p.uid === playerId) continue;
      const prev = lastSeenDeathsRef.current.get(p.uid);
      if (prev === undefined || inGrace) {
        lastSeenDeathsRef.current.set(p.uid, p.deaths);
        continue;
      }
      if (p.deaths > prev) {
        lastSeenDeathsRef.current.set(p.uid, p.deaths);
        triggerFrom = p.displayName;
      }
    }

    if (triggerFrom && engineRef.current) {
      engineRef.current.forceTeamRestart();
      lastSyncSigRef.current = '';
      setMpAutoAdvanceIn(null);
      showMpToast(`${triggerFrom} DIED — RESTARTING TOGETHER!`);
      const t = engineRef.current.getPlayerTelemetry();
      void publishPlayerState(activeRoomCode, playerId, {
        ...t,
        vx: 0,
        vy: 0,
        state: 'idle',
        finished: false,
      });
    }
  }, [activeRoomCode, playerId, activeRoom?.status, screen, roomPlayers, showMpToast]);

  // Auto-advance ALL players together to the next level ONLY once EVERY player reaches the door
  const finishedCount = roomPlayers.filter((p) => p.finished).length;
  const allFinished =
    Boolean(activeRoomCode && activeRoom?.status === 'playing') &&
    roomPlayers.length > 0 &&
    finishedCount === roomPlayers.length &&
    Date.now() >= teamRestartGraceUntilRef.current;

  useEffect(() => {
    if (!allFinished || !activeRoom) {
      setMpAutoAdvanceIn(null);
      return;
    }

    setMpAutoAdvanceIn(2);
    const t1 = window.setTimeout(() => setMpAutoAdvanceIn(1), 900);
    const t2 = window.setTimeout(() => {
      setMpAutoAdvanceIn(0);
      const isRoomHost = activeRoom.hostUid === playerId;
      if (isRoomHost && autoAdvanceTriggeredRef.current !== activeRoom.roundId) {
        autoAdvanceTriggeredRef.current = activeRoom.roundId;
        void startMultiplayerRound(
          activeRoom.roomCode,
          activeRoom.levelNumber + 1,
          activeRoom.roundId + 1
        );
      }
    }, 1700);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [allFinished, activeRoom?.roomCode, activeRoom?.levelNumber, activeRoom?.roundId, activeRoom?.hostUid, playerId]);

  // Quota-safe throttled multiplayer telemetry publisher (350ms, skips no-op writes)
  useEffect(() => {
    if (!activeRoomCode || screen !== 'PLAYING' || activeRoom?.status !== 'playing') {
      return;
    }
    const timer = window.setInterval(() => {
      const engine = engineRef.current;
      if (!engine) return;
      const t = engine.getPlayerTelemetry();
      const sig = `${Math.round(t.x)}:${Math.round(t.y)}:${t.facing}:${t.state}:${t.gravityDir}:${t.deaths}:${t.finished ? 1 : 0}`;
      if (sig === lastSyncSigRef.current) return;
      lastSyncSigRef.current = sig;
      void publishPlayerState(activeRoomCode, playerId, t);
    }, 350);

    return () => window.clearInterval(timer);
  }, [activeRoomCode, playerId, screen, activeRoom?.status]);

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

  const isMultiplayerActive = Boolean(activeRoomCode && activeRoom);
  const gameMounted = screen === 'PLAYING' || screen === 'PAUSED';

  useEffect(() => {
    if (!gameMounted || !canvasRef.current) {
      engineRef.current?.destroy();
      engineRef.current = null;
      return;
    }

    const startTarget = activeRoomRef.current
      ? activeRoomRef.current.levelNumber
      : isLevelUnlocked(saveRef.current, saveRef.current.currentLevel)
      ? saveRef.current.currentLevel
      : 1;

    const engine = new TrapGameEngine(canvasRef.current, startTarget, {
      onAttemptStart: (level) => {
        if (activeRoomRef.current) return;
        commitSave((draft) => {
          if (!isLevelUnlocked(draft, level)) return;
          draft.currentLevel = level;
          draft.totalAttempts += 1;
          const rec = ensureLevelRecord(draft, level);
          rec.attempts += 1;
          rec.lastPlayedAt = Date.now();
        });
      },
      onPlayerDie: (level, deathsThisLevel) => {
        const room = activeRoomRef.current;
        if (room) {
          const t = engineRef.current?.getPlayerTelemetry();
          if (t) {
            lastSyncSigRef.current = '';
            void publishPlayerState(room.roomCode, playerId, {
              ...t,
              state: 'dead',
              deaths: deathsThisLevel,
              finished: false,
            });
          }
          return;
        }
        commitSave((draft) => {
          draft.totalDeaths += 1;
          draft.currentStreak = 0;
          const rec = ensureLevelRecord(draft, level);
          rec.deaths += 1;
          rec.lastPlayedAt = Date.now();
        });
      },
      onLevelComplete: (level, timeMs) => {
        const room = activeRoomRef.current;
        if (room) {
          const t = engineRef.current?.getPlayerTelemetry();
          if (t) {
            lastSyncSigRef.current = '';
            void publishPlayerState(room.roomCode, playerId, {
              ...t,
              state: 'win',
              finished: true,
            });
          }
          return;
        }

        commitSave((draft) => {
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
      onAiMeme: (reaction) => {
        const meme = getMemeById(reaction.memeId);
        if (!meme) return;
        playMemeSound(meme.id, saveRef.current.settings.soundEnabled);
      },
      onAiRoundResult: (winner, aiName) => {
        if (winner === 'player') {
          setAiScore((prev) => ({ you: prev.you + 1, ai: prev.ai }));
          showAiBanner('YOU FINISHED FIRST! 🎉');
        } else {
          setAiScore((prev) => ({ you: prev.you, ai: prev.ai + 1 }));
          showAiBanner(`${aiName} FINISHED FIRST! 😂`);
        }
      },
    });

    engine.setOptions({
      fastTransition: saveRef.current.settings.fastTransition,
      hapticsEnabled: saveRef.current.settings.hapticsEnabled,
    });
    if (activeRoomRef.current) {
      engine.setMultiplayerMode(true);
      const me = roomPlayersRef.current.find((p) => p.uid === playerId);
      if (me) {
        engine.setPlayerColor(me.color);
        engine.setPlayerName(me.displayName);
      } else if (playerNameRef.current) {
        engine.setPlayerName(playerNameRef.current);
      }
    } else if (aiFriendActiveRef.current) {
      engine.setPlayerName(playerNameRef.current || 'YOU');
      engine.setAiFriendMode(true);
    }
    engine.start();
    engineRef.current = engine;

    return () => {
      engine.destroy();
      engineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameMounted]);

  useEffect(() => {
    const roundPaused = isMultiplayerActive && activeRoom?.status === 'round_over';
    engineRef.current?.setPaused(screen !== 'PLAYING' || roundPaused);
  }, [screen, isMultiplayerActive, activeRoom?.status]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      soundEngine.unlock();

      if (e.key === 'Escape' || e.key === 'p' || e.key === 'P') {
        if (memeWheelOpen && e.key === 'Escape') {
          e.preventDefault();
          soundEngine.click();
          setMemeWheelOpen(false);
          return;
        }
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

      if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        soundEngine.click();
        setMemeWheelOpen((prev) => !prev);
        return;
      }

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
  }, [screen, memeWheelOpen]);

  // Strict guard: impossible to enter any locked level in single-player via UI or manipulation
  const startLevel = (levelNumber: number) => {
    const requested = Math.max(1, Math.floor(levelNumber));
    if (!isLevelUnlocked(saveRef.current, requested)) {
      soundEngine.trap();
      return;
    }
    setActiveRoomCode(null);
    setActiveRoom(null);
    setRoomPlayers([]);
    setAiFriendActive(false);
    aiFriendActiveRef.current = false;
    setAiRoundBanner(null);
    setMpToast(null);
    setMpAutoAdvanceIn(null);
    lastSeenDeathsRef.current.clear();
    autoAdvanceTriggeredRef.current = -1;
    lastRoundIdRef.current = -1;
    soundEngine.unlock();
    soundEngine.click();
    commitSave((draft) => {
      draft.currentLevel = requested;
    });
    if (engineRef.current) {
      engineRef.current.setMultiplayerMode(false);
      engineRef.current.setAiFriendMode(false);
      engineRef.current.loadLevel(requested, true, 0, 0);
    }
    setScreen('PLAYING');
  };

  const startAiFriendMatch = () => {
    setActiveRoomCode(null);
    setActiveRoom(null);
    setRoomPlayers([]);
    setMpToast(null);
    setMpAutoAdvanceIn(null);
    setAiScore({ you: 0, ai: 0 });
    setAiRoundBanner(null);
    setAiFriendActive(true);
    aiFriendActiveRef.current = true;
    lastSeenDeathsRef.current.clear();
    autoAdvanceTriggeredRef.current = -1;
    lastRoundIdRef.current = -1;
    soundEngine.unlock();
    soundEngine.click();
    commitSave((draft) => {
      draft.currentLevel = 1;
    });
    if (engineRef.current) {
      engineRef.current.setMultiplayerMode(false);
      engineRef.current.setPlayerName(playerNameRef.current || 'YOU');
      engineRef.current.setAiFriendMode(true);
      engineRef.current.loadLevel(1, false, 0, 0);
    }
    setScreen('PLAYING');
  };

  const handleLeaveRoom = async () => {
    if (activeRoomCode) {
      await leaveRoom(activeRoomCode, playerId);
    }
    setActiveRoomCode(null);
    setActiveRoom(null);
    setRoomPlayers([]);
    setMpToast(null);
    setMpAutoAdvanceIn(null);
    lastSeenDeathsRef.current.clear();
    autoAdvanceTriggeredRef.current = -1;
    lastRoundIdRef.current = -1;
    engineRef.current?.setMultiplayerMode(false);
    setScreen('TITLE_MENU');
  };

  const handleHostReturnLobby = async () => {
    if (!activeRoom) return;
    soundEngine.click();
    await returnRoomToLobby(activeRoom.roomCode);
    setScreen('FRIENDS_LOBBY');
  };

  const handleControlChange = useCallback((key: 'left' | 'right' | 'jump', pressed: boolean) => {
    soundEngine.unlock();
    engineRef.current?.setInput(key, pressed);
  }, []);

  const handleSelectMeme = useCallback(
    (meme: MemeSound) => {
      soundEngine.unlock();
      const room = activeRoomRef.current;
      const me = roomPlayersRef.current.find((p) => p.uid === playerId);
      const senderName = me?.displayName || playerNameRef.current || 'You';

      if (room) {
        const now = Date.now();
        if (now < memeCooldownUntilRef.current) return;
        memeCooldownUntilRef.current = now + MEME_SEND_COOLDOWN_MS;
        setMemeCooldownLeftMs(MEME_SEND_COOLDOWN_MS);
        playMemeSound(meme.id, saveRef.current.settings.soundEnabled);
        const expectedNextSeq = (lastSoundSeqRef.current ?? room.soundEventSeq) + 1;
        lastLocalSoundSeqRef.current = expectedNextSeq;
        setMemeWheelOpen(false);
        void sendRoomMemeSound(
          room.roomCode,
          meme.id,
          senderName,
          lastSoundSeqRef.current ?? room.soundEventSeq
        ).then((confirmedSeq) => {
          if (confirmedSeq !== null) {
            lastLocalSoundSeqRef.current = confirmedSeq;
          }
        });
      } else {
        playMemeSound(meme.id, saveRef.current.settings.soundEnabled);
        if (aiFriendActiveRef.current) {
          engineRef.current?.notifyPlayerSentMeme(meme.id);
        }
        setMemeWheelOpen(false);
      }
    },
    [playerId]
  );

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

  const isHost = Boolean(activeRoom && activeRoom.hostUid === playerId);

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
            onFriends={() => {
              soundEngine.unlock();
              soundEngine.click();
              setScreen('FRIENDS_LOBBY');
            }}
          />
        )}

        {screen === 'FRIENDS_LOBBY' && (
          <ErrorBoundary onReset={() => setScreen('TITLE_MENU')}>
            <FriendsLobby
              playerId={playerId}
              playerName={playerName}
              hasSavedName={playerName.trim().length > 0}
              activeRoom={activeRoom}
              players={roomPlayers}
              onSavePlayerName={handleSavePlayerName}
              onJoinedRoom={(code) => {
                setAiFriendActive(false);
                aiFriendActiveRef.current = false;
                setActiveRoomCode(code);
              }}
              onLeaveRoom={handleLeaveRoom}
              onPlayAiFriend={startAiFriendMatch}
              onBack={() => {
                soundEngine.click();
                setScreen('TITLE_MENU');
              }}
            />
          </ErrorBoundary>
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

              {/* Ultra-clean minimal HUD: Pause, Sound toggle, optional Room badge, and LEVEL number */}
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

                  {screen === 'PLAYING' && (
                    <button
                      type="button"
                      aria-label="Open meme sound wheel"
                      onClick={() => {
                        soundEngine.unlock();
                        soundEngine.click();
                        engineRef.current?.clearInputs();
                        setMemeCooldownLeftMs(Math.max(0, memeCooldownUntilRef.current - Date.now()));
                        setMemeWheelOpen((prev) => !prev);
                      }}
                      className={`flex h-9 cursor-pointer items-center gap-1 border-2 border-[#2A0B00] px-2 text-[10px] font-black tracking-wider shadow-[2px_2px_0_#2A0B00] transition-colors sm:px-2.5 sm:text-xs ${
                        memeWheelOpen
                          ? 'bg-[#F7C753] text-[#2A0B00]'
                          : 'bg-[#661400] text-[#F7C753] hover:bg-[#822004]'
                      }`}
                    >
                      <span className="pointer-events-none text-sm leading-none">😂</span>
                      <span className="pointer-events-none">MEME</span>
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 text-xs font-black tabular-nums tracking-wider text-[#4A1800] sm:text-sm">
                  {activeRoom && (
                    <span className="border-2 border-[#661400] bg-[#F7C753]/90 px-2 py-0.5 font-mono text-[10px] text-[#661400] sm:text-xs">
                      {activeRoom.roomCode} · {finishedCount}/{roomPlayers.length} ✓
                    </span>
                  )}
                  {!activeRoom && aiFriendActive && (
                    <span className="border-2 border-[#2A0B00] bg-[#1D4ED8] px-2 py-0.5 font-mono text-[10px] text-[#FFF5D6] sm:text-xs">
                      YOU {aiScore.you} - {aiScore.ai} AI
                    </span>
                  )}
                  <span>LEVEL: {snapshot.levelNumber}</span>
                </div>
              </div>

              {aiRoundBanner && !activeRoom && aiFriendActive && (
                <div className="pointer-events-none absolute left-1/2 top-11 z-30 whitespace-nowrap border-2 border-[#2A0B00] bg-[#1D4ED8]/95 px-3 py-1 text-[10px] font-black tracking-wider text-[#FFF5D6] sm:text-xs">
                  {aiRoundBanner}
                </div>
              )}

              {/* Subtle non-blocking top status strip (never hides the live game view!) */}
              {mpToast && activeRoom?.status === 'playing' && !allFinished && (
                <div className="pointer-events-none absolute left-1/2 top-11 z-30 whitespace-nowrap border-2 border-[#2A0B00] bg-[#661400]/95 px-3 py-1 text-[10px] font-black tracking-wider text-[#FFE066] sm:text-xs">
                  {mpToast}
                </div>
              )}

              {!mpToast && activeRoom?.status === 'playing' && finishedCount > 0 && !allFinished && (
                <div className="pointer-events-none absolute left-1/2 top-11 z-30 max-w-[94%] -translate-x-1/2 truncate border-2 border-[#2A0B00] bg-[#2A0B00]/90 px-3 py-1 text-[10px] font-black tracking-wider text-[#FFF5D6] sm:text-xs">
                  <span className="text-[#4ADE80]">
                    ✓ {roomPlayers.filter((p) => p.finished).map((p) => p.displayName).join(', ')} COMPLETED
                  </span>
                  <span className="mx-1.5 text-[#F7C753]">·</span>
                  <span className="text-[#FFCB57]">
                    {roomPlayers.filter((p) => !p.finished).map((p) => p.displayName).join(', ')} LEFT
                  </span>
                </div>
              )}

              {allFinished && activeRoom?.status === 'playing' && (
                <div className="pointer-events-none absolute left-1/2 top-11 z-30 whitespace-nowrap border-2 border-[#2A0B00] bg-[#047857]/95 px-3.5 py-1 text-[11px] font-black tracking-wider text-[#FFF5D6] sm:text-xs">
                  NEXT LEVEL {activeRoom.levelNumber + 1} IN {Math.max(1, mpAutoAdvanceIn ?? 1)}...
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

            <MemeWheel
              open={screen === 'PLAYING' && memeWheelOpen}
              isMultiplayer={isMultiplayerActive}
              cooldownLeftMs={memeCooldownLeftMs}
              lastPlayedLabel={null}
              onSelect={handleSelectMeme}
              onClose={() => {
                soundEngine.click();
                setMemeWheelOpen(false);
              }}
            />

            {screen === 'PAUSED' && (
              <PauseMenu
                snapshot={snapshot}
                roomCode={activeRoom?.roomCode ?? null}
                onResume={() => {
                  soundEngine.click();
                  setScreen('PLAYING');
                }}
                onRestart={() => {
                  soundEngine.click();
                  setScreen('PLAYING');
                  lastSyncSigRef.current = '';
                  engineRef.current?.restartLevel(true);
                }}
                onLevelSelect={openLevelSelect}
                onBackToLobby={
                  activeRoom
                    ? () => {
                        soundEngine.click();
                        if (isHost) {
                          void handleHostReturnLobby();
                        } else {
                          setScreen('FRIENDS_LOBBY');
                        }
                      }
                    : undefined
                }
                onMainMenu={() => {
                  soundEngine.click();
                  if (activeRoom) {
                    void handleLeaveRoom();
                  } else {
                    setAiFriendActive(false);
                    aiFriendActiveRef.current = false;
                    setAiRoundBanner(null);
                    engineRef.current?.setAiFriendMode(false);
                    setScreen('TITLE_MENU');
                  }
                }}
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
