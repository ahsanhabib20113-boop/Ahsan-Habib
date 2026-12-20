export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// World logical resolution: exact 20:9 aspect ratio matching reference 1600x720
export const WORLD_W = 1000;
export const WORLD_H = 450;
export const GROUND_Y = 304;
export const PLAYER_W = 14;
export const PLAYER_H = 26;

// Snappy, responsive classic platformer physics constants (preserved identically)
export const MOVE_SPEED = 236;
export const GROUND_ACCEL = 2250;
export const GROUND_DECEL = 2650;
export const AIR_ACCEL = 1800;
export const AIR_DECEL = 1120;
export const GRAVITY = 1520;
export const LOW_GRAVITY = 780;
export const JUMP_VELOCITY = -498;
export const MAX_FALL_SPEED = 780;
export const COYOTE_TIME = 0.095;
export const JUMP_BUFFER_TIME = 0.11;

export function aabbOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function shrinkRect(r: Rect, padX: number, padY = padX): Rect {
  const nx = r.x + padX;
  const ny = r.y + padY;
  const nw = Math.max(0, r.w - padX * 2);
  const nh = Math.max(0, r.h - padY * 2);
  return { x: nx, y: ny, w: nw, h: nh };
}

export function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function approach(current: number, target: number, maxDelta: number): number {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}
