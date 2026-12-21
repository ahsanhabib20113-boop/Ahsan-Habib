import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MEME_RINGS, getMemesByRing, type MemeRingId, type MemeSound } from '../game/memes';

interface MemeWheelProps {
  open: boolean;
  isMultiplayer: boolean;
  cooldownLeftMs: number;
  lastPlayedLabel: string | null;
  onSelect: (meme: MemeSound) => void;
  onClose: () => void;
}

const SLOTS = 8;
const STEP_DEG = 360 / SLOTS;

function normalizeAngle(deg: number): number {
  let a = deg % 360;
  if (a > 180) a -= 360;
  if (a < -180) a += 360;
  return a;
}

export const MemeWheel: React.FC<MemeWheelProps> = ({
  open,
  isMultiplayer,
  cooldownLeftMs,
  lastPlayedLabel,
  onSelect,
  onClose,
}) => {
  const [ringIndex, setRingIndex] = useState(0);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

  const wheelRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startAngle: number;
    startRot: number;
    startX: number;
    startY: number;
    moved: boolean;
  } | null>(null);

  const activeRing: MemeRingId = MEME_RINGS[ringIndex].id;
  const items = useMemo(() => getMemesByRing(activeRing), [activeRing]);

  useEffect(() => {
    if (!open) {
      setIsDragging(false);
      setHoveredSlot(null);
      dragRef.current = null;
    }
  }, [open]);

  const getPointerAngle = useCallback((clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    return (Math.atan2(clientY - cy, clientX - cx) * 180) / Math.PI;
  }, []);

  const handleWheelPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragRef.current = {
      pointerId: e.pointerId,
      startAngle: getPointerAngle(e.clientX, e.clientY),
      startRot: rotationDeg,
      startX: e.clientX,
      startY: e.clientY,
      moved: false,
    };
  };

  const handleWheelPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
    if (!d.moved && dist > 10) {
      d.moved = true;
      setIsDragging(true);
    }
    if (d.moved) {
      const curAngle = getPointerAngle(e.clientX, e.clientY);
      const delta = normalizeAngle(curAngle - d.startAngle);
      setRotationDeg(d.startRot + delta);
    }
  };

  const handleWheelPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = dragRef.current;
    if (!d || d.pointerId !== e.pointerId) return;
    const wasMoved = d.moved;
    dragRef.current = null;
    setIsDragging(false);
    if (wasMoved) {
      // Gentle snap to nearest 45-degree notch like Free Fire's emote wheel
      setRotationDeg((prev) => Math.round(prev / STEP_DEG) * STEP_DEG);
    }
  };

  const cycleRing = (dir: -1 | 1) => {
    setRingIndex((prev) => (prev + dir + MEME_RINGS.length) % MEME_RINGS.length);
    setRotationDeg((prev) => prev + dir * 45);
  };

  const spinWheel = (dir: -1 | 1) => {
    setRotationDeg((prev) => prev + dir * STEP_DEG);
  };

  const handleSlotClick = (e: React.MouseEvent<HTMLButtonElement>, meme: MemeSound) => {
    e.stopPropagation();
    if (isDragging) return;
    if (isMultiplayer && cooldownLeftMs > 0) return;
    onSelect(meme);
  };

  if (!open) return null;

  const previewMeme = hoveredSlot !== null ? items[hoveredSlot] : null;
  const onCooldown = isMultiplayer && cooldownLeftMs > 0;
  const cooldownSec = (cooldownLeftMs / 1000).toFixed(1);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#1A0600]/65 px-3 py-2 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Meme sound wheel"
      onClick={onClose}
    >
      {/* Top Ring Tabs (3 rings x 8 sounds = 24 viral memes) */}
      <div
        className="mb-2 flex items-center gap-1.5 sm:mb-3 sm:gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Previous meme ring"
          onClick={() => cycleRing(-1)}
          className="flex h-8 w-8 cursor-pointer items-center justify-center border-2 border-[#2A0B00] bg-[#661400] text-sm font-black text-[#F7C753] shadow-[2px_2px_0_#2A0B00] active:translate-x-[1px] active:translate-y-[1px]"
        >
          ◀
        </button>

        {MEME_RINGS.map((ring, idx) => {
          const active = idx === ringIndex;
          return (
            <button
              key={ring.id}
              type="button"
              onClick={() => {
                setRingIndex(idx);
                setHoveredSlot(null);
              }}
              className={`cursor-pointer border-2 border-[#2A0B00] px-2.5 py-1 text-[10px] font-black tracking-wider shadow-[2px_2px_0_#2A0B00] transition-colors sm:px-3 sm:text-xs ${
                active
                  ? 'bg-[#F7C753] text-[#2A0B00]'
                  : 'bg-[#4A1200] text-[#F7C753]/80 hover:bg-[#661400]'
              }`}
            >
              <span className="mr-1">{ring.badge}</span>
              {ring.title}
            </button>
          );
        })}

        <button
          type="button"
          aria-label="Next meme ring"
          onClick={() => cycleRing(1)}
          className="flex h-8 w-8 cursor-pointer items-center justify-center border-2 border-[#2A0B00] bg-[#661400] text-sm font-black text-[#F7C753] shadow-[2px_2px_0_#2A0B00] active:translate-x-[1px] active:translate-y-[1px]"
        >
          ▶
        </button>
      </div>

      {/* Circular Free Fire-Style Rotatable Emote / Meme Wheel */}
      <div className="relative flex items-center justify-center" onClick={(e) => e.stopPropagation()}>
        {/* Left/Right Spin Arrow Controls for easy thumb spin */}
        <button
          type="button"
          aria-label="Spin wheel left"
          onClick={() => spinWheel(-1)}
          className="mr-2 hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-[#2A0B00] bg-[#661400]/95 text-base font-black text-[#F7C753] shadow-[2px_2px_0_#2A0B00] hover:bg-[#8A2206] sm:flex"
        >
          ↺
        </button>

        <div
          ref={wheelRef}
          onPointerDown={handleWheelPointerDown}
          onPointerMove={handleWheelPointerMove}
          onPointerUp={handleWheelPointerUp}
          onPointerCancel={handleWheelPointerUp}
          style={{
            touchAction: 'none',
            width: 'min(76vw, 66dvh, 328px)',
            height: 'min(76vw, 66dvh, 328px)',
          }}
          className="relative flex items-center justify-center rounded-full border-[4px] border-[#2A0B00] bg-[#4A1200]/92 shadow-[0_8px_0_#2A0B00,inset_0_0_0_3px_rgba(247,199,83,0.45)]"
        >
          {/* Decorative segmented SVG radial spokes (rotates with wheel!) */}
          <svg
            viewBox="0 0 200 200"
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{
              transform: `rotate(${rotationDeg}deg)`,
              transition: isDragging ? 'none' : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <circle
              cx="100"
              cy="100"
              r="94"
              fill="none"
              stroke="rgba(247,199,83,0.28)"
              strokeWidth="2"
            />
            <circle
              cx="100"
              cy="100"
              r="46"
              fill="none"
              stroke="rgba(247,199,83,0.4)"
              strokeWidth="2"
            />
            {Array.from({ length: SLOTS }).map((_, i) => {
              const rad = ((i * STEP_DEG - 90 - STEP_DEG / 2) * Math.PI) / 180;
              const x1 = 100 + Math.cos(rad) * 40;
              const y1 = 100 + Math.sin(rad) * 40;
              const x2 = 100 + Math.cos(rad) * 96;
              const y2 = 100 + Math.sin(rad) * 96;
              return (
                <line
                  key={i}
                  x1={x1}
                  y1={y1}
                  x2={x2}
                  y2={y2}
                  stroke="rgba(247,199,83,0.35)"
                  strokeWidth="2"
                />
              );
            })}
          </svg>

          {/* 8 Radial Meme Buttons — counter-rotated so every label stays upright & easy to read! */}
          {items.map((meme, idx) => {
            const angleDeg = idx * STEP_DEG + rotationDeg;
            const rad = ((angleDeg - 90) * Math.PI) / 180;
            const radiusPct = 36.5;
            const leftPct = 50 + Math.cos(rad) * radiusPct;
            const topPct = 50 + Math.sin(rad) * radiusPct;
            const isHovered = hoveredSlot === idx;

            return (
              <button
                key={meme.id}
                type="button"
                disabled={onCooldown}
                onMouseEnter={() => setHoveredSlot(idx)}
                onMouseLeave={() => setHoveredSlot((cur) => (cur === idx ? null : cur))}
                onClick={(e) => handleSlotClick(e, meme)}
                aria-label={`Play meme ${meme.label}`}
                style={{
                  left: `${leftPct}%`,
                  top: `${topPct}%`,
                  transform: 'translate(-50%, -50%)',
                  backgroundColor: isHovered ? '#F7C753' : meme.accent,
                  transition: isDragging
                    ? 'background-color 120ms'
                    : 'left 260ms cubic-bezier(0.22,1,0.36,1), top 260ms cubic-bezier(0.22,1,0.36,1), background-color 120ms',
                }}
                className={`absolute flex h-[23%] w-[23%] min-h-[56px] min-w-[56px] cursor-pointer flex-col items-center justify-center rounded-full border-2 border-[#2A0B00] px-1 text-center shadow-[0_3px_0_#2A0B00] active:scale-95 ${
                  onCooldown ? 'opacity-55' : 'hover:scale-105'
                }`}
              >
                <span className="pointer-events-none text-base leading-none sm:text-lg">
                  {meme.emoji}
                </span>
                <span
                  className={`pointer-events-none mt-0.5 line-clamp-2 max-w-full text-[8px] font-black leading-[1.05] tracking-tight sm:text-[9px] ${
                    isHovered ? 'text-[#2A0B00]' : 'text-[#FFF7DF]'
                  }`}
                >
                  {meme.label}
                </span>
              </button>
            );
          })}

          {/* Center Close / Status Hub */}
          <button
            type="button"
            aria-label="Close meme wheel"
            onClick={onClose}
            className="relative z-10 flex h-[29%] w-[29%] min-h-[72px] min-w-[72px] cursor-pointer flex-col items-center justify-center rounded-full border-[3px] border-[#2A0B00] bg-[#F7A924] text-[#2A0B00] shadow-[0_3px_0_#2A0B00] hover:bg-[#F7C753] active:scale-95"
          >
            {onCooldown ? (
              <>
                <span className="text-[11px] font-black tabular-nums">{cooldownSec}s</span>
                <span className="text-[8px] font-black tracking-wide">WAIT</span>
              </>
            ) : previewMeme ? (
              <>
                <span className="text-lg leading-none">{previewMeme.emoji}</span>
                <span className="mt-0.5 max-w-[90%] truncate text-[8px] font-black uppercase">
                  {previewMeme.label}
                </span>
              </>
            ) : (
              <>
                <span className="text-base font-black leading-none">×</span>
                <span className="mt-0.5 text-[8px] font-black tracking-wider">
                  {isMultiplayer ? 'ROOM' : 'SOLO'}
                </span>
              </>
            )}
          </button>
        </div>

        <button
          type="button"
          aria-label="Spin wheel right"
          onClick={() => spinWheel(1)}
          className="ml-2 hidden h-9 w-9 cursor-pointer items-center justify-center rounded-full border-2 border-[#2A0B00] bg-[#661400]/95 text-base font-black text-[#F7C753] shadow-[2px_2px_0_#2A0B00] hover:bg-[#8A2206] sm:flex"
        >
          ↻
        </button>
      </div>

      {/* Subtle footer tip */}
      <div
        className="mt-2 flex items-center gap-2 border-2 border-[#2A0B00] bg-[#661400]/95 px-3 py-1 text-[9px] font-black tracking-wider text-[#F7C753] sm:mt-2.5 sm:text-[10px]"
        onClick={(e) => e.stopPropagation()}
      >
        <span>
          {lastPlayedLabel
            ? `🔊 ${lastPlayedLabel}`
            : isMultiplayer
            ? 'DRAG TO SPIN · PLAYS FOR ALL FRIENDS'
            : 'DRAG TO SPIN · TAP TO PLAY MEME'}
        </span>
      </div>
    </div>
  );
};
