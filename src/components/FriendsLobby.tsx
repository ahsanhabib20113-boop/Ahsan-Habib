import type { User } from 'firebase/auth';
import { signInWithPopup, signOut } from 'firebase/auth';
import React, { useState } from 'react';
import { auth, googleProvider } from '../firebase/config';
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
  user: User | null;
  authReady: boolean;
  activeRoom: RoomDoc | null;
  players: RoomPlayerDoc[];
  playerName: string;
  onChangePlayerName: (name: string) => void;
  onJoinedRoom: (roomCode: string) => void;
  onLeaveRoom: () => Promise<void>;
  onBack: () => void;
}

export const FriendsLobby: React.FC<FriendsLobbyProps> = ({
  user,
  authReady,
  activeRoom,
  players,
  playerName,
  onChangePlayerName,
  onJoinedRoom,
  onLeaveRoom,
  onBack,
}) => {
  const [joinCode, setJoinCode] = useState('');
  const [createMode, setCreateMode] = useState<MultiplayerMode>('coop');
  const [createLevel, setCreateLevel] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSignIn = async () => {
    soundEngine.click();
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in cancelled.';
      if (msg.includes('popup-blocked')) {
        setErrorMsg('Popup blocked. Allow popups and try again.');
      } else {
        setErrorMsg('Could not sign in with Google. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async () => {
    if (!user) return;
    soundEngine.click();
    setErrorMsg(null);
    setBusy(true);
    try {
      const safeName = sanitizeDisplayName(
        playerName || user.displayName?.split(' ')[0] || 'Host',
        'Host'
      );
      onChangePlayerName(safeName);
      const code = await createRoom(user, safeName, createLevel, createMode);
      onJoinedRoom(code);
      await copyTextToClipboard(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create room.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoin = async () => {
    if (!user) return;
    soundEngine.click();
    setErrorMsg(null);
    const cleaned = sanitizeRoomCode(joinCode);
    if (cleaned.length !== ROOM_CODE_LENGTH) {
      setErrorMsg('Enter a 6-character room code.');
      return;
    }
    setBusy(true);
    try {
      const safeName = sanitizeDisplayName(
        playerName || user.displayName?.split(' ')[0] || 'Player',
        'Player'
      );
      onChangePlayerName(safeName);
      const res = await joinRoom(user, safeName, cleaned);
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

  const isHost = Boolean(user && activeRoom && activeRoom.hostUid === user.uid);
  const myPlayer = user ? players.find((p) => p.uid === user.uid) : undefined;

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
            } else {
              onBack();
            }
          }}
          className="pixel-text cursor-pointer border-2 border-[#F7C753] bg-[#822004] px-3 py-1.5 text-xs text-[#F7C753] hover:bg-[#9C2A08]"
        >
          {activeRoom ? 'LEAVE' : 'BACK'}
        </button>

        <h2 className="pixel-text text-sm tracking-wider text-[#F7C753] sm:text-lg">
          {activeRoom ? 'FRIENDS ROOM' : 'PLAY WITH FRIENDS'}
        </h2>

        {user ? (
          <button
            type="button"
            onClick={() => {
              soundEngine.click();
              void signOut(auth);
            }}
            className="cursor-pointer border border-[#F7C753]/60 px-2 py-1 text-[10px] font-bold text-[#F7C753] hover:bg-[#822004]"
          >
            LOG OUT
          </button>
        ) : (
          <div className="w-14" />
        )}
      </div>

      {/* Scrollable body */}
      <div className="retro-scroll flex flex-1 flex-col items-center overflow-y-auto px-4 py-4">
        {!authReady && (
          <div className="my-auto text-sm font-black tracking-wider text-[#5A1E04]">
            CONNECTING...
          </div>
        )}

        {/* Signed out gate */}
        {authReady && !user && (
          <div className="pixel-border my-auto w-full max-w-[380px] bg-[#F2B83B] p-5 text-center">
            <div className="pixel-text text-base text-[#661400] sm:text-lg">
              ONLINE ROOMS
            </div>
            <p className="mt-2 text-xs font-bold leading-relaxed text-[#4A1800]">
              Sign in once to create a room code or paste a friend&apos;s code and play Trap Trial together in real time.
            </p>
            <button
              type="button"
              disabled={busy}
              onClick={handleSignIn}
              className="pixel-text pixel-border pixel-border-pressed mt-4 w-full cursor-pointer bg-[#6D1800] py-3 text-sm text-[#F7C753] disabled:opacity-60"
            >
              {busy ? 'SIGNING IN...' : 'SIGN IN WITH GOOGLE'}
            </button>
            {errorMsg && (
              <div className="mt-3 border-2 border-[#7A1E08] bg-[#FFF2D0] px-2 py-1.5 text-[11px] font-bold text-[#7A1E08]">
                {errorMsg}
              </div>
            )}
          </div>
        )}

        {/* Signed in, not in a room yet: CREATE or JOIN */}
        {authReady && user && !activeRoom && (
          <div className="flex w-full max-w-[540px] flex-col gap-3">
            {/* Nickname bar */}
            <div className="pixel-border flex items-center gap-2 bg-[#F2B83B] px-3 py-2">
              <label
                htmlFor="mp-nickname"
                className="shrink-0 text-[11px] font-black tracking-wider text-[#5A1E04]"
              >
                YOUR NAME:
              </label>
              <input
                id="mp-nickname"
                type="text"
                maxLength={DISPLAY_NAME_MAX}
                value={playerName}
                onChange={(e) => onChangePlayerName(e.target.value)}
                placeholder="Your nickname"
                className="w-full border-2 border-[#5A1E04] bg-[#FFF5D6] px-2 py-1 text-xs font-black text-[#2A0B00] outline-none"
              />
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
        {authReady && user && activeRoom && (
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
                          {pl.uid === user.uid ? ' (YOU)' : ''}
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
                      if (user) {
                        void setPlayerReady(activeRoom.roomCode, user.uid, !myPlayer?.ready);
                      }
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
