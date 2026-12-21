import React, { useState } from 'react';
import { soundEngine } from '../game/audio';
import {
  DISPLAY_NAME_MAX,
  ROOM_CODE_LENGTH,
  copyTextToClipboard,
  createRoom,
  joinRoom,
  pasteTextFromClipboard,
  sanitizeDisplayName,
  sanitizeRoomCode,
  setPlayerReady,
  startMultiplayerRound,
  updateRoomHostSettings,
} from '../game/multiplayer';
import type { MultiplayerMode, RoomDoc, RoomPlayerDoc } from '../game/types';

interface FriendsLobbyProps {
  playerId: string;
  playerName: string;
  hasSavedName: boolean;
  activeRoom: RoomDoc | null;
  players: RoomPlayerDoc[];
  onSavePlayerName: (name: string) => void;
  onJoinedRoom: (roomCode: string) => void;
  onLeaveRoom: () => Promise<void>;
  onPlayAiFriend: () => void;
  onBack: () => void;
}

export const FriendsLobby: React.FC<FriendsLobbyProps> = ({
  playerId,
  playerName,
  hasSavedName,
  activeRoom,
  players,
  onSavePlayerName,
  onJoinedRoom,
  onLeaveRoom,
  onPlayAiFriend,
  onBack,
}) => {
  const [friendChoice, setFriendChoice] = useState<'chooser' | 'real'>(activeRoom ? 'real' : 'chooser');
  const [nameDraft, setNameDraft] = useState(playerName);
  const [editingName, setEditingName] = useState(!hasSavedName);
  const [joinCode, setJoinCode] = useState('');
  const [createMode, setCreateMode] = useState<MultiplayerMode>('coop');
  const [createLevel, setCreateLevel] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSaveName = (e?: React.FormEvent) => {
    e?.preventDefault();
    soundEngine.click();
    setErrorMsg(null);
    const cleaned = nameDraft.replace(/\s+/g, ' ').trim().slice(0, DISPLAY_NAME_MAX);
    if (!cleaned) {
      setErrorMsg('Please enter your name first.');
      return;
    }
    onSavePlayerName(cleaned);
    setNameDraft(cleaned);
    setEditingName(false);
  };

  const handleCreate = async () => {
    soundEngine.click();
    setErrorMsg(null);
    const safeName = sanitizeDisplayName(playerName, '');
    if (!safeName) {
      setEditingName(true);
      setErrorMsg('Please enter and save your name first.');
      return;
    }
    setBusy(true);
    try {
      const code = await createRoom(playerId, safeName, createLevel, createMode);
      onJoinedRoom(code);
      const ok = await copyTextToClipboard(code);
      if (ok) {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    soundEngine.click();
    setErrorMsg(null);
    const safeName = sanitizeDisplayName(playerName, '');
    if (!safeName) {
      setEditingName(true);
      setErrorMsg('Please enter and save your name first.');
      return;
    }
    const cleaned = sanitizeRoomCode(joinCode);
    if (cleaned.length !== ROOM_CODE_LENGTH) {
      setErrorMsg('Enter a 6-character room code.');
      return;
    }
    setBusy(true);
    try {
      const res = await joinRoom(playerId, safeName, cleaned);
      if (res.ok) {
        onJoinedRoom(res.roomCode);
        setJoinCode('');
      } else {
        setErrorMsg(res.error);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to join room.');
    } finally {
      setBusy(false);
    }
  };

  const handlePaste = async () => {
    soundEngine.click();
    setErrorMsg(null);
    const txt = await pasteTextFromClipboard();
    if (txt) {
      const cleaned = sanitizeRoomCode(txt);
      if (cleaned) {
        setJoinCode(cleaned);
        return;
      }
    }
    setErrorMsg('Tap the box and paste your room code manually.');
  };

  const handleCopyCode = async () => {
    if (!activeRoom) return;
    soundEngine.click();
    const ok = await copyTextToClipboard(activeRoom.roomCode);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleStartGame = async () => {
    if (!activeRoom) return;
    soundEngine.click();
    setErrorMsg(null);
    setBusy(true);
    try {
      await startMultiplayerRound(
        activeRoom.roomCode,
        activeRoom.levelNumber,
        activeRoom.roundId + 1
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not start game.');
    } finally {
      setBusy(false);
    }
  };

  const isHost = Boolean(activeRoom && activeRoom.hostUid === playerId);
  const myPlayer = players.find((p) => p.uid === playerId);

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-[#F7C753]">
      {/* Header bar matching classic Trap Trial aesthetic */}
      <div className="relative z-10 flex shrink-0 items-center justify-between border-b-[3px] border-[#2A0B00] bg-[#661400] px-3 py-2.5 sm:px-5">
        <button
          type="button"
          onClick={() => {
            soundEngine.click();
            if (activeRoom) {
              void onLeaveRoom();
            } else if (friendChoice === 'real') {
              setFriendChoice('chooser');
              setErrorMsg(null);
            } else {
              onBack();
            }
          }}
          className="pixel-text cursor-pointer border-2 border-[#F7C753] bg-[#822004] px-3 py-1.5 text-xs text-[#F7C753] hover:bg-[#9C2A08]"
        >
          {activeRoom ? 'LEAVE' : 'BACK'}
        </button>

        <h2 className="pixel-text text-sm tracking-wider text-[#F7C753] sm:text-lg">
          {activeRoom
            ? 'FRIENDS ROOM'
            : friendChoice === 'chooser'
            ? 'FRIEND MODE'
            : 'PLAY WITH REAL FRIEND'}
        </h2>

        {!activeRoom && friendChoice === 'real' && hasSavedName && !editingName ? (
          <button
            type="button"
            onClick={() => {
              soundEngine.click();
              setNameDraft(playerName);
              setEditingName(true);
              setErrorMsg(null);
            }}
            className="cursor-pointer border border-[#F7C753]/60 px-2 py-1 text-[10px] font-bold text-[#F7C753] hover:bg-[#822004]"
          >
            EDIT NAME
          </button>
        ) : (
          <div className="w-16" />
        )}
      </div>

      {/* Scrollable body */}
      <div className="retro-scroll flex flex-1 flex-col items-center overflow-y-auto px-4 py-4">
        {/* Two-option Friend Mode Chooser */}
        {!activeRoom && friendChoice === 'chooser' && (
          <div className="my-auto grid w-full max-w-[560px] grid-cols-1 gap-3.5 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                soundEngine.click();
                setFriendChoice('real');
              }}
              className="pixel-border pixel-border-pressed flex cursor-pointer flex-col items-center justify-between gap-2 bg-[#EBB035] p-5 text-center transition-colors hover:bg-[#F2BE48]"
            >
              <span className="text-3xl leading-none">👥</span>
              <div>
                <div className="pixel-text text-sm text-[#661400] sm:text-base">
                  PLAY WITH REAL FRIEND
                </div>
                <p className="mt-1.5 text-[11px] font-bold leading-snug text-[#4A1800]">
                  Create or join a 6-letter room code and play live together.
                </p>
              </div>
              <span className="pixel-text mt-1 w-full border-2 border-[#2A0B00] bg-[#6D1800] py-2 text-xs text-[#F7C753]">
                ROOM CODE
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundEngine.click();
                onPlayAiFriend();
              }}
              className="pixel-border pixel-border-pressed flex cursor-pointer flex-col items-center justify-between gap-2 bg-[#F2B83B] p-5 text-center transition-colors hover:bg-[#F7CA5E]"
            >
              <span className="text-3xl leading-none">🤖</span>
              <div>
                <div className="pixel-text text-sm text-[#1D4ED8] sm:text-base">
                  PLAY WITH AI FRIEND
                </div>
                <p className="mt-1.5 text-[11px] font-bold leading-snug text-[#4A1800]">
                  Start right away with no room code. Race &amp; laugh with funny meme reactions!
                </p>
              </div>
              <span className="pixel-text mt-1 w-full border-2 border-[#2A0B00] bg-[#1D4ED8] py-2 text-xs text-[#FFF5D6]">
                START NOW
              </span>
            </button>
          </div>
        )}

        {/* Simple Name Setup Card (NO sign-up / NO Google login) */}
        {!activeRoom && friendChoice === 'real' && editingName && (
          <form
            onSubmit={handleSaveName}
            className="pixel-border my-auto w-full max-w-[380px] bg-[#F2B83B] p-5 text-center"
          >
            <div className="pixel-text text-base text-[#661400] sm:text-lg">
              ENTER YOUR NAME
            </div>
            <p className="mt-1.5 text-xs font-bold leading-relaxed text-[#4A1800]">
              Save your nickname to play with friends using a room code. No sign-up needed!
            </p>
            <input
              type="text"
              autoFocus
              maxLength={DISPLAY_NAME_MAX}
              value={nameDraft}
              onChange={(e) => {
                setNameDraft(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              placeholder="Your name"
              className="mt-4 w-full border-[3px] border-[#4A1800] bg-[#FFF5D6] px-3 py-2.5 text-center text-base font-black text-[#2A0B00] outline-none"
            />
            {errorMsg && (
              <div className="mt-3 border-2 border-[#7A1E08] bg-[#FFF2D0] px-2 py-1.5 text-[11px] font-bold text-[#7A1E08]">
                {errorMsg}
              </div>
            )}
            <button
              type="submit"
              className="pixel-text pixel-border pixel-border-pressed mt-4 w-full cursor-pointer bg-[#6D1800] py-3 text-sm text-[#F7C753]"
            >
              SAVE
            </button>
          </form>
        )}

        {/* Saved name, not in a room yet: CREATE or JOIN */}
        {!activeRoom && friendChoice === 'real' && !editingName && (
          <div className="flex w-full max-w-[540px] flex-col gap-3">
            {/* Compact saved player badge */}
            <div className="pixel-border flex items-center justify-between bg-[#F2B83B] px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-black tracking-wider text-[#5A1E04]">
                  PLAYER:
                </span>
                <span className="pixel-text text-xs text-[#2A0B00] sm:text-sm">
                  {playerName}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundEngine.click();
                  setNameDraft(playerName);
                  setEditingName(true);
                  setErrorMsg(null);
                }}
                className="cursor-pointer border-2 border-[#4A1800] bg-[#F7C753] px-2 py-0.5 text-[10px] font-black text-[#2A0B00] hover:bg-[#FFE066]"
              >
                CHANGE
              </button>
            </div>

            {errorMsg && (
              <div className="border-2 border-[#7A1E08] bg-[#FFF2D0] px-3 py-2 text-center text-xs font-bold text-[#7A1E08]">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* CREATE ROOM */}
              <div className="pixel-border flex flex-col justify-between gap-2.5 bg-[#EBB035] p-3.5">
                <div>
                  <div className="pixel-text text-sm text-[#661400]">CREATE ROOM</div>
                  <p className="mt-1 text-[11px] font-bold text-[#4A1800]">
                    Generate a 6-letter code and share it with friends.
                  </p>

                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.click();
                        setCreateMode('coop');
                      }}
                      className={`flex-1 cursor-pointer border-2 border-[#4A1800] py-1 text-[10px] font-black ${
                        createMode === 'coop'
                          ? 'bg-[#661400] text-[#F7C753]'
                          : 'bg-[#F7C753] text-[#4A1800]'
                      }`}
                    >
                      CO-OP
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.click();
                        setCreateMode('race');
                      }}
                      className={`flex-1 cursor-pointer border-2 border-[#4A1800] py-1 text-[10px] font-black ${
                        createMode === 'race'
                          ? 'bg-[#661400] text-[#F7C753]'
                          : 'bg-[#F7C753] text-[#4A1800]'
                      }`}
                    >
                      RACE
                    </button>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2 text-[11px] font-black text-[#4A1800]">
                    <span>START LEVEL</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setCreateLevel((v) => Math.max(1, v - 1))}
                        className="h-6 w-6 cursor-pointer border-2 border-[#4A1800] bg-[#F7C753] font-black"
                      >
                        -
                      </button>
                      <span className="w-8 text-center tabular-nums">{createLevel}</span>
                      <button
                        type="button"
                        onClick={() => setCreateLevel((v) => Math.min(100, v + 1))}
                        className="h-6 w-6 cursor-pointer border-2 border-[#4A1800] bg-[#F7C753] font-black"
                      >
                        +
                      </button>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy}
                  onClick={handleCreate}
                  className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#6D1800] py-2.5 text-xs text-[#F7C753] disabled:opacity-60"
                >
                  {busy ? 'CREATING...' : 'GENERATE CODE'}
                </button>
              </div>

              {/* JOIN ROOM */}
              <div className="pixel-border flex flex-col justify-between gap-2.5 bg-[#EBB035] p-3.5">
                <div>
                  <div className="pixel-text text-sm text-[#661400]">JOIN ROOM</div>
                  <p className="mt-1 text-[11px] font-bold text-[#4A1800]">
                    Paste or enter your friend&apos;s 6-letter code.
                  </p>

                  <div className="mt-3 flex gap-1.5">
                    <input
                      type="text"
                      inputMode="text"
                      autoCapitalize="characters"
                      maxLength={ROOM_CODE_LENGTH}
                      value={joinCode}
                      onChange={(e) => setJoinCode(sanitizeRoomCode(e.target.value))}
                      placeholder="TR7K4P"
                      className="w-full border-[3px] border-[#4A1800] bg-[#FFF5D6] px-2.5 py-2 text-center font-mono text-lg font-black tracking-[0.2em] text-[#2A0B00] uppercase outline-none"
                    />
                    <button
                      type="button"
                      onClick={handlePaste}
                      className="shrink-0 cursor-pointer border-2 border-[#4A1800] bg-[#F7C753] px-2.5 text-[10px] font-black text-[#2A0B00] hover:bg-[#FFE066]"
                    >
                      PASTE
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={busy || joinCode.length !== ROOM_CODE_LENGTH}
                  onClick={handleJoin}
                  className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#D46608] py-2.5 text-xs text-[#2A0B00] disabled:opacity-50"
                >
                  {busy ? 'JOINING...' : 'JOIN ROOM'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Inside active Room Lobby */}
        {activeRoom && (
          <div className="flex w-full max-w-[560px] flex-col gap-3">
            {/* Big Shareable Room Code Card */}
            <div className="pixel-border flex flex-wrap items-center justify-between gap-2 bg-[#661400] px-4 py-3 text-[#F7C753]">
              <div>
                <div className="text-[10px] font-bold tracking-widest text-[#FFCB57]">
                  SHARE THIS ROOM CODE
                </div>
                <div className="font-mono text-2xl font-black tracking-[0.25em] sm:text-3xl">
                  {activeRoom.roomCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyCode}
                className="pixel-text cursor-pointer border-2 border-[#F7C753] bg-[#D46608] px-3.5 py-2 text-xs text-[#2A0B00] hover:bg-[#FFCB57]"
              >
                {copied ? 'COPIED!' : 'COPY CODE'}
              </button>
            </div>

            {errorMsg && (
              <div className="border-2 border-[#7A1E08] bg-[#FFF2D0] px-3 py-1.5 text-center text-xs font-bold text-[#7A1E08]">
                {errorMsg}
              </div>
            )}

            {/* Room Settings & Players */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {/* Friends list */}
              <div className="pixel-border bg-[#F2B83B] p-3">
                <div className="mb-2 flex items-center justify-between border-b-2 border-[#661400] pb-1">
                  <span className="pixel-text text-xs text-[#2A0B00]">
                    FRIENDS ({players.length}/{activeRoom.maxPlayers})
                  </span>
                  <span className="text-[10px] font-black text-[#661400]">
                    {activeRoom.mode.toUpperCase()}
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {players.map((pl) => (
                    <div
                      key={pl.uid}
                      className="flex items-center justify-between border-2 border-[#5A1E04] bg-[#FFF5D6] px-2.5 py-1.5"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className="inline-block h-4 w-4 border border-[#2A0B00]"
                          style={{ backgroundColor: pl.color }}
                        />
                        <span className="text-xs font-black text-[#2A0B00]">
                          {pl.displayName}
                          {pl.uid === playerId ? ' (YOU)' : ''}
                        </span>
                      </div>
                      <span
                        className={`text-[10px] font-black ${
                          pl.isHost
                            ? 'text-[#661400]'
                            : pl.ready
                            ? 'text-[#047857]'
                            : 'text-[#8B3A08]'
                        }`}
                      >
                        {pl.isHost ? 'HOST' : pl.ready ? 'READY' : 'WAIT'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Host Controls / Ready Button */}
              <div className="pixel-border flex flex-col justify-between gap-2.5 bg-[#EBB035] p-3">
                <div className="flex flex-col gap-2">
                  <div className="pixel-text text-xs text-[#2A0B00]">
                    LEVEL: {activeRoom.levelNumber}
                  </div>
                  <div className="text-[11px] font-bold text-[#4A1800]">
                    {activeRoom.mode === 'race'
                      ? 'TEAM MODE: If anyone dies, everyone restarts together! Next level starts only after ALL reach the door.'
                      : 'CO-OP: If anyone dies, everyone restarts together! Next level starts automatically after ALL reach the door.'}
                  </div>

                  {isHost && (
                    <>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void updateRoomHostSettings(activeRoom.roomCode, { mode: 'coop' })
                          }
                          className={`flex-1 cursor-pointer border-2 border-[#4A1800] py-1 text-[10px] font-black ${
                            activeRoom.mode === 'coop'
                              ? 'bg-[#661400] text-[#F7C753]'
                              : 'bg-[#F7C753] text-[#4A1800]'
                          }`}
                        >
                          CO-OP
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void updateRoomHostSettings(activeRoom.roomCode, { mode: 'race' })
                          }
                          className={`flex-1 cursor-pointer border-2 border-[#4A1800] py-1 text-[10px] font-black ${
                            activeRoom.mode === 'race'
                              ? 'bg-[#661400] text-[#F7C753]'
                              : 'bg-[#F7C753] text-[#4A1800]'
                          }`}
                        >
                          RACE
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-black text-[#4A1800]">
                        <span>CHOOSE LEVEL</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              void updateRoomHostSettings(activeRoom.roomCode, {
                                levelNumber: Math.max(1, activeRoom.levelNumber - 1),
                              })
                            }
                            className="h-6 w-6 cursor-pointer border-2 border-[#4A1800] bg-[#F7C753] font-black"
                          >
                            -
                          </button>
                          <span className="w-8 text-center tabular-nums">
                            {activeRoom.levelNumber}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void updateRoomHostSettings(activeRoom.roomCode, {
                                levelNumber: Math.min(100, activeRoom.levelNumber + 1),
                              })
                            }
                            className="h-6 w-6 cursor-pointer border-2 border-[#4A1800] bg-[#F7C753] font-black"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>

                {isHost ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleStartGame}
                    className="pixel-text pixel-border pixel-border-pressed w-full cursor-pointer bg-[#6D1800] py-3 text-sm text-[#F7C753] disabled:opacity-60"
                  >
                    {busy ? 'STARTING...' : 'START GAME'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.click();
                      void setPlayerReady(activeRoom.roomCode, playerId, !myPlayer?.ready);
                    }}
                    className={`pixel-text pixel-border pixel-border-pressed w-full cursor-pointer py-3 text-sm ${
                      myPlayer?.ready
                        ? 'bg-[#047857] text-[#FFF5D6]'
                        : 'bg-[#D46608] text-[#2A0B00]'
                    }`}
                  >
                    {myPlayer?.ready ? 'READY ✓' : 'TAP READY'}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
