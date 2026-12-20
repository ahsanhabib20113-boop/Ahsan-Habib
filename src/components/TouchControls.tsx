import React, { useCallback, useEffect, useRef, useState } from 'react';

type ControlKey = 'left' | 'right' | 'jump';

interface TouchControlsProps {
  onControlChange: (key: ControlKey, pressed: boolean) => void;
  large?: boolean;
  showHints?: boolean;
}

/**
 * Classic reference-style outlined geometric buttons:
 * hexagonal LEFT, hexagonal RIGHT, pentagon JUMP.
 * Built without setPointerCapture so Android WebViews, iOS Safari, and
 * sandboxed iframes never drop or immediately cancel button presses.
 * Supports simultaneous multi-touch (e.g. holding RIGHT while tapping JUMP).
 */
export const TouchControls: React.FC<TouchControlsProps> = ({
  onControlChange,
  large = false,
  showHints = true,
}) => {
  const [pressed, setPressed] = useState<Record<ControlKey, boolean>>({
    left: false,
    right: false,
    jump: false,
  });

  // Track active pointer IDs & touch IDs mapped to each control key
  const pointerMapRef = useRef<Map<number, ControlKey>>(new Map());
  const touchMapRef = useRef<Map<number, ControlKey>>(new Map());
  const mouseKeyRef = useRef<ControlKey | null>(null);
  const onChangeRef = useRef(onControlChange);

  useEffect(() => {
    onChangeRef.current = onControlChange;
  }, [onControlChange]);

  const syncKeys = useCallback(() => {
    const active: Record<ControlKey, boolean> = {
      left: false,
      right: false,
      jump: false,
    };
    pointerMapRef.current.forEach((k) => {
      active[k] = true;
    });
    touchMapRef.current.forEach((k) => {
      active[k] = true;
    });
    if (mouseKeyRef.current) {
      active[mouseKeyRef.current] = true;
    }

    setPressed((prev) => {
      if (
        prev.left === active.left &&
        prev.right === active.right &&
        prev.jump === active.jump
      ) {
        return prev;
      }
      return active;
    });

    onChangeRef.current('left', active.left);
    onChangeRef.current('right', active.right);
    onChangeRef.current('jump', active.jump);
  }, []);

  // Global release safety listeners so releasing anywhere cleanly stops movement
  useEffect(() => {
    const clearPointer = (e: PointerEvent) => {
      if (pointerMapRef.current.delete(e.pointerId)) {
        syncKeys();
      }
    };
    const clearTouch = (e: TouchEvent) => {
      let changed = false;
      for (let i = 0; i < e.changedTouches.length; i++) {
        if (touchMapRef.current.delete(e.changedTouches[i].identifier)) {
          changed = true;
        }
      }
      if (changed) syncKeys();
    };
    const clearMouse = () => {
      if (mouseKeyRef.current !== null) {
        mouseKeyRef.current = null;
        syncKeys();
      }
    };
    const clearAll = () => {
      pointerMapRef.current.clear();
      touchMapRef.current.clear();
      mouseKeyRef.current = null;
      syncKeys();
    };

    window.addEventListener('pointerup', clearPointer, true);
    window.addEventListener('pointercancel', clearPointer, true);
    window.addEventListener('touchend', clearTouch, true);
    window.addEventListener('touchcancel', clearTouch, true);
    window.addEventListener('mouseup', clearMouse, true);
    window.addEventListener('blur', clearAll);

    return () => {
      window.removeEventListener('pointerup', clearPointer, true);
      window.removeEventListener('pointercancel', clearPointer, true);
      window.removeEventListener('touchend', clearTouch, true);
      window.removeEventListener('touchcancel', clearTouch, true);
      window.removeEventListener('mouseup', clearMouse, true);
      window.removeEventListener('blur', clearAll);
    };
  }, [syncKeys]);

  const supportsPointer = typeof window !== 'undefined' && 'PointerEvent' in window;

  const makeHandlers = (key: ControlKey) => {
    if (supportsPointer) {
      return {
        onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          e.stopPropagation();
          pointerMapRef.current.set(e.pointerId, key);
          syncKeys();
        },
        onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
          e.preventDefault();
          e.stopPropagation();
          pointerMapRef.current.delete(e.pointerId);
          syncKeys();
        },
        onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
          pointerMapRef.current.delete(e.pointerId);
          syncKeys();
        },
        onPointerLeave: (e: React.PointerEvent<HTMLButtonElement>) => {
          // Only clear mouse hover-leave while dragging; keep touch locked until touchend/pointerup
          if (e.pointerType === 'mouse' && pointerMapRef.current.delete(e.pointerId)) {
            syncKeys();
          }
        },
        onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
      };
    }

    return {
      onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
        e.preventDefault();
        e.stopPropagation();
        for (let i = 0; i < e.changedTouches.length; i++) {
          touchMapRef.current.set(e.changedTouches[i].identifier, key);
        }
        syncKeys();
      },
      onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
        e.preventDefault();
        for (let i = 0; i < e.changedTouches.length; i++) {
          touchMapRef.current.delete(e.changedTouches[i].identifier);
        }
        syncKeys();
      },
      onTouchCancel: (e: React.TouchEvent<HTMLButtonElement>) => {
        for (let i = 0; i < e.changedTouches.length; i++) {
          touchMapRef.current.delete(e.changedTouches[i].identifier);
        }
        syncKeys();
      },
      onMouseDown: (e: React.MouseEvent<HTMLButtonElement>) => {
        e.preventDefault();
        mouseKeyRef.current = key;
        syncKeys();
      },
      onMouseUp: () => {
        mouseKeyRef.current = null;
        syncKeys();
      },
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    };
  };

  const btnW = large ? 'w-[96px] sm:w-[106px]' : 'w-[86px] sm:w-[90px]';
  const btnH = large ? 'h-[60px] sm:h-[62px]' : 'h-[54px] sm:h-[50px]';
  const jumpW = large ? 'w-[96px] sm:w-[104px]' : 'w-[88px] sm:w-[86px]';
  const jumpH = large ? 'h-[66px] sm:h-[68px]' : 'h-[60px] sm:h-[56px]';

  return (
    <div
      className="relative z-30 flex w-full items-center justify-between px-4 py-5 select-none sm:pointer-events-none sm:absolute sm:inset-x-0 sm:bottom-0 sm:items-end sm:px-6 sm:py-0 sm:pb-4"
      style={{ touchAction: 'none' }}
      aria-label="Game controls"
    >
      {/* Left + Right chamfered hex arrow buttons */}
      <div className="pointer-events-auto flex items-center gap-3 sm:gap-5">
        <button
          type="button"
          aria-label="Move Left"
          className={`relative flex ${btnW} ${btnH} cursor-pointer touch-none items-center justify-center focus:outline-none`}
          style={{ touchAction: 'none' }}
          {...makeHandlers('left')}
        >
          <svg viewBox="0 0 100 56" className="pointer-events-none h-full w-full overflow-visible">
            <polygon
              points="18,4 94,4 94,52 18,52 4,28"
              fill={pressed.left ? '#6D1800' : 'rgba(247, 199, 83, 0.35)'}
              stroke="#6D1800"
              strokeWidth="4.5"
              strokeLinejoin="miter"
            />
            <polygon
              points="40,28 58,16 58,40"
              fill={pressed.left ? '#F7C753' : '#6D1800'}
            />
          </svg>
        </button>

        <button
          type="button"
          aria-label="Move Right"
          className={`relative flex ${btnW} ${btnH} cursor-pointer touch-none items-center justify-center focus:outline-none`}
          style={{ touchAction: 'none' }}
          {...makeHandlers('right')}
        >
          <svg viewBox="0 0 100 56" className="pointer-events-none h-full w-full overflow-visible">
            <polygon
              points="6,4 82,4 96,28 82,52 6,52"
              fill={pressed.right ? '#6D1800' : 'rgba(247, 199, 83, 0.35)'}
              stroke="#6D1800"
              strokeWidth="4.5"
              strokeLinejoin="miter"
            />
            <polygon
              points="60,28 42,16 42,40"
              fill={pressed.right ? '#F7C753' : '#6D1800'}
            />
          </svg>
        </button>
      </div>

      {/* Subtle desktop key hint */}
      {showHints && (
        <div className="pointer-events-none hidden md:flex items-center gap-3 pb-1 text-[11px] font-bold tracking-wide text-[#4A1800]/85">
          <span>A/D Move</span>
          <span aria-hidden="true">·</span>
          <span>Space Jump</span>
          <span aria-hidden="true">·</span>
          <span>R Restart</span>
        </div>
      )}

      {/* Jump pentagon arrow-up button */}
      <div className="pointer-events-auto">
        <button
          type="button"
          aria-label="Jump"
          className={`relative flex ${jumpW} ${jumpH} cursor-pointer touch-none items-center justify-center focus:outline-none`}
          style={{ touchAction: 'none' }}
          {...makeHandlers('jump')}
        >
          <svg viewBox="0 0 96 64" className="pointer-events-none h-full w-full overflow-visible">
            <polygon
              points="48,4 90,26 90,60 6,60 6,26"
              fill={pressed.jump ? '#6D1800' : 'rgba(247, 199, 83, 0.35)'}
              stroke="#6D1800"
              strokeWidth="4.5"
              strokeLinejoin="miter"
            />
            <polygon
              points="48,22 64,42 32,42"
              fill={pressed.jump ? '#F7C753' : '#6D1800'}
            />
          </svg>
        </button>
      </div>
    </div>
  );
};
