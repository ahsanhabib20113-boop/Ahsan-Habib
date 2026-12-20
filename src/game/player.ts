import { PLAYER_H, PLAYER_W } from './physics';
import type { Particle, PlayerEntity, RemotePlayerState } from './types';

export function createPlayer(x: number, y: number): PlayerEntity {
  return {
    x,
    y,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    facing: 1,
    onGround: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    gravityDir: 1,
    reverseControls: false,
    lowGravity: false,
    animTime: 0,
    state: 'idle',
    deadTimer: 0,
    winTimer: 0,
    squashX: 1,
    squashY: 1,
    standingTrapId: null,
  };
}

export function spawnDeathBurst(x: number, y: number): Particle[] {
  const particles: Particle[] = [];
  const count = 18;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const speed = 75 + Math.random() * 210;
    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 90 - Math.random() * 80,
      size: 3 + Math.floor(Math.random() * 4),
      life: 0.45 + Math.random() * 0.35,
      maxLife: 0.8,
      color: i % 5 === 0 ? '#7A1E08' : '#120A05',
      gravity: 680,
    });
  }
  return particles;
}

export function spawnJumpDust(x: number, y: number, color = '#E38A1F'): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < 5; i++) {
    particles.push({
      x: x + (Math.random() - 0.5) * 10,
      y,
      vx: (Math.random() - 0.5) * 65,
      vy: -20 - Math.random() * 35,
      size: 2 + Math.floor(Math.random() * 3),
      life: 0.18 + Math.random() * 0.14,
      maxLife: 0.32,
      color,
      gravity: 110,
    });
  }
  return particles;
}

export function spawnCrumbleParticles(x: number, y: number, w: number, color = '#D46608'): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < 6; i++) {
    particles.push({
      x: x + Math.random() * w,
      y: y + Math.random() * 6,
      vx: (Math.random() - 0.5) * 70,
      vy: -25 + Math.random() * 30,
      size: 3 + Math.floor(Math.random() * 3),
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
      color,
      gravity: 620,
    });
  }
  return particles;
}

/**
 * Draws the classic black minimalist silhouette character with crisp walk, run,
 * jump, fall, idle breathing, and flipped-gravity poses.
 */
export function drawPlayer(
  ctx: CanvasRenderingContext2D,
  p: PlayerEntity,
  color = '#0E0704'
) {
  if (p.state === 'dead') return;

  ctx.save();
  const cx = p.x + p.w * 0.5;

  // Apply win scale shrink into door
  let winScale = 1;
  if (p.state === 'win') {
    winScale = Math.max(0.05, 1 - p.winTimer / 0.26);
  }

  ctx.translate(cx, p.gravityDir === 1 ? p.y + p.h : p.y);
  ctx.scale(p.facing * p.squashX * winScale, p.gravityDir * p.squashY * winScale);

  ctx.fillStyle = color;

  const speed = Math.abs(p.vx);
  const runCycle = p.animTime * (speed > 170 ? 18 : 13);
  const isMoving = speed > 16;

  // Subtle vertical bob while running
  const bob =
    p.state === 'run' || p.state === 'walk'
      ? Math.abs(Math.sin(runCycle)) * -2
      : p.state === 'idle'
      ? Math.sin(p.animTime * 4) * 0.5
      : 0;

  // Coordinates relative to feet (0, 0) pointing up into negative Y
  const headY = -24 + bob;
  const torsoY = -17 + bob;

  // Legs
  if (p.state === 'jump') {
    ctx.fillRect(-5, -8, 4, 7);
    ctx.fillRect(1, -10, 4, 6);
  } else if (p.state === 'fall') {
    ctx.fillRect(-6, -8, 4, 8);
    ctx.fillRect(2, -7, 4, 7);
  } else if (isMoving) {
    const stride = Math.sin(runCycle) * 5;
    ctx.fillRect(-2 + stride, -9, 3.5, 9);
    ctx.fillRect(-2 - stride, -9, 3.5, 9);
  } else {
    ctx.fillRect(-4, -9, 3.5, 9);
    ctx.fillRect(0.5, -9, 3.5, 9);
  }

  // Torso (slim crisp classic block)
  ctx.fillRect(-4.5, torsoY, 9, 10);

  // Arms
  if (p.state === 'jump' || p.state === 'fall') {
    ctx.fillRect(-7.5, torsoY - 3, 3, 7);
    ctx.fillRect(4.5, torsoY - 2, 3, 7);
  } else if (isMoving) {
    const armSwing = Math.sin(runCycle + Math.PI) * 4;
    ctx.fillRect(-7, torsoY + 1 + armSwing * 0.3, 2.5, 7);
    ctx.fillRect(4.5, torsoY + 1 - armSwing * 0.3, 2.5, 7);
  } else {
    ctx.fillRect(-6.8, torsoY + 1, 2.2, 7.5);
    ctx.fillRect(4.6, torsoY + 1, 2.2, 7.5);
  }

  // Head
  ctx.fillRect(-3.8, headY, 7.6, 6.8);

  // Subtle classic tiny bright glint pixel on eye side for crisp facing readability
  ctx.fillStyle = '#F7C753';
  ctx.fillRect(1.5, headY + 2, 1.5, 1.5);

  ctx.restore();
}

/**
 * Draws a crisp floating name tag above any player silhouette in multiplayer.
 */
export function drawPlayerNameBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  name: string,
  gravityDir: 1 | -1,
  opts?: { finished?: boolean; dead?: boolean; accentColor?: string }
) {
  const cleanName = name.trim();
  if (!cleanName) return;

  ctx.save();
  const cx = x + PLAYER_W * 0.5;
  const tagY = gravityDir === 1 ? y - 8 : y + PLAYER_H + 14;
  ctx.font = 'bold 10px "Courier New", monospace';
  ctx.textAlign = 'center';
  const label = opts?.finished
    ? `✓ ${cleanName}`
    : opts?.dead
    ? `× ${cleanName}`
    : cleanName;
  const tw = ctx.measureText(label).width + 8;
  ctx.globalAlpha = 0.9;
  ctx.fillStyle = opts?.finished ? '#047857' : '#2A0B00';
  ctx.fillRect(cx - tw * 0.5, tagY - 10, tw, 12);
  if (opts?.accentColor) {
    ctx.fillStyle = opts.accentColor;
    ctx.fillRect(cx - tw * 0.5, tagY + 1, tw, 1.5);
  }
  ctx.fillStyle = '#FFF5D6';
  ctx.fillText(label, cx, tagY - 1);
  ctx.restore();
}

/**
 * Draws a connected friend's interpolated ghost silhouette and compact name tag.
 */
export function drawRemoteFriend(
  ctx: CanvasRenderingContext2D,
  rp: RemotePlayerState & { renderX: number; renderY: number },
  animTime: number
) {
  ctx.save();
  drawPlayerNameBadge(ctx, rp.renderX, rp.renderY, rp.displayName, rp.gravityDir, {
    finished: rp.finished,
    dead: rp.state === 'dead',
    accentColor: rp.color,
  });

  if (rp.state === 'dead') {
    ctx.restore();
    return;
  }

  ctx.globalAlpha = rp.finished ? 0.4 : 0.85;
  const dummy: PlayerEntity = {
    x: rp.renderX,
    y: rp.renderY,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: rp.vx,
    vy: rp.vy,
    facing: rp.facing,
    onGround: rp.state !== 'jump' && rp.state !== 'fall',
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    gravityDir: rp.gravityDir,
    reverseControls: false,
    lowGravity: false,
    animTime,
    state: rp.state,
    deadTimer: 0,
    winTimer: rp.finished ? 0.12 : 0,
    squashX: 1,
    squashY: 1,
    standingTrapId: null,
  };
  drawPlayer(ctx, dummy, rp.color);
  ctx.restore();
}

