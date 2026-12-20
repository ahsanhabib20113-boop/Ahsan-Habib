import { soundEngine } from './audio';
import { aabbOverlap, approach, lerp, shrinkRect } from './physics';
import { spawnCrumbleParticles } from './player';
import type { DoorEntity, Particle, PlayerEntity, TrapEntity, TrapType } from './types';

export const ALL_TRAP_TYPES: TrapType[] = [
  'pit_open', 'pit_slide_left', 'pit_slide_right', 'pit_drop_block', 'pit_widen',
  'vanish_tile', 'blink_tile', 'crumble_dot', 'crumble_delay', 'crumble_cascade',
  'floor_rise_wall', 'ceil_drop_slab', 'ceil_crusher', 'spike_popup', 'spike_wave',
  'spike_ceiling', 'spike_wall_left', 'spike_wall_right', 'spike_on_jump', 'saw_horizontal',
  'saw_vertical', 'saw_chase', 'saw_pendulum', 'wall_push_left', 'wall_push_right',
  'wall_trap_back', 'fake_safe_floor', 'fake_platform_ghost', 'fake_exit_door', 'door_run_away',
  'door_jump_up', 'door_swap_side', 'moving_platform_h', 'moving_platform_v', 'moving_platform_diag',
  'moving_platform_drop', 'conveyor_left', 'conveyor_right', 'bounce_pad', 'super_bounce_trap',
  'low_gravity_zone', 'reverse_controls', 'falling_dropper', 'meteor_block', 'sliding_spike_bar',
  'raising_platform', 'shrinking_platform', 'growing_gap_door', 'phantom_stair', 'delayed_bridge',
  'laser_pulse', 'falling_door_trap', 'twin_crusher', 'gravity_flip_pad',
  'illusion_bridge', 'safe_decoy_spike', 'retreat_trap_spike', 'phase_shift_platform',
  'door_sink_trap',
];

export function makeTrap(
  id: string,
  type: TrapType,
  x: number,
  y: number,
  w: number,
  h: number,
  opts: Partial<TrapEntity> = {}
): TrapEntity {
  const isFloorLike = [
    'pit_open', 'pit_slide_left', 'pit_slide_right', 'pit_drop_block', 'pit_widen',
    'vanish_tile', 'blink_tile', 'crumble_dot', 'crumble_delay', 'crumble_cascade',
    'fake_safe_floor', 'moving_platform_h', 'moving_platform_v', 'moving_platform_diag',
    'moving_platform_drop', 'conveyor_left', 'conveyor_right', 'raising_platform',
    'shrinking_platform', 'growing_gap_door', 'phantom_stair', 'delayed_bridge',
    'floor_rise_wall', 'wall_push_left', 'wall_push_right', 'wall_trap_back',
    'twin_crusher', 'ceil_drop_slab', 'ceil_crusher', 'meteor_block',
    'phase_shift_platform',
  ].includes(type);

  const isLethalBase = [
    'spike_ceiling', 'spike_wall_left', 'spike_wall_right', 'saw_horizontal',
    'saw_vertical', 'saw_chase', 'saw_pendulum', 'sliding_spike_bar',
    'falling_dropper', 'meteor_block',
  ].includes(type);

  return {
    id,
    type,
    x,
    y,
    w,
    h,
    baseX: x,
    baseY: y,
    baseW: w,
    baseH: h,
    triggered: false,
    triggerTimer: 0,
    elapsed: opts.phase ?? 0,
    solid: opts.solid ?? (type === 'delayed_bridge' || type === 'illusion_bridge' ? false : isFloorLike),
    lethal: opts.lethal ?? isLethalBase,
    visible: opts.visible ?? (type === 'delayed_bridge' || type === 'illusion_bridge' ? false : true),
    alpha: opts.alpha ?? 1,
    vx: 0,
    vy: 0,
    angle: 0,
    ...opts,
  };
}

export interface TrapUpdateContext {
  dt: number;
  time: number;
  player: PlayerEntity;
  doors: DoorEntity[];
  justJumped: boolean;
  onSpawnParticles: (p: Particle[]) => void;
  onShake: (mag: number) => void;
  onKillPlayer: () => void;
}

export function updateTraps(traps: TrapEntity[], ctx: TrapUpdateContext) {
  const { dt, player, doors, justJumped, onSpawnParticles, onShake, onKillPlayer } = ctx;
  const px = player.x + player.w * 0.5;
  const py = player.y + player.h * 0.5;

  // Reset per-frame player zone flags
  player.lowGravity = false;
  player.reverseControls = false;

  for (const t of traps) {
    t.elapsed += dt;
    const prevX = t.x;
    const prevY = t.y;

    const inTriggerX =
      t.triggerX === undefined ||
      (px >= t.triggerX && (t.triggerXMax === undefined || px <= t.triggerXMax));
    const inTriggerY = t.triggerY === undefined || Math.abs(py - t.triggerY) < 90;
    const inRadius =
      t.triggerRadius === undefined ||
      Math.hypot(px - (t.baseX + t.baseW * 0.5), py - (t.baseY + t.baseH * 0.5)) <= t.triggerRadius;

    const playerStandingOn =
      player.standingTrapId === t.id && player.onGround && player.state !== 'dead';

    switch (t.type) {
      case 'pit_open':
      case 'vanish_tile': {
        if (!t.triggered && inTriggerX && inTriggerY) {
          t.triggered = true;
          soundEngine.trap();
          onSpawnParticles(spawnCrumbleParticles(t.x, t.y, t.w, '#C85E06'));
        }
        if (t.triggered) {
          t.triggerTimer += dt;
          t.solid = false;
          t.visible = false;
        }
        break;
      }

      case 'pit_slide_left': {
        if (!t.triggered && inTriggerX && inTriggerY) {
          t.triggered = true;
          soundEngine.trap();
          onShake(2.5);
        }
        if (t.triggered) {
          const targetX = t.targetX ?? t.baseX - (t.range ?? t.baseW + 18);
          t.x = approach(t.x, targetX, (t.speed ?? 420) * dt);
        }
        break;
      }

      case 'pit_slide_right': {
        if (!t.triggered && inTriggerX && inTriggerY) {
          t.triggered = true;
          soundEngine.trap();
          onShake(2.5);
        }
        if (t.triggered) {
          const targetX = t.targetX ?? t.baseX + (t.range ?? t.baseW + 18);
          t.x = approach(t.x, targetX, (t.speed ?? 420) * dt);
        }
        break;
      }

      case 'pit_widen': {
        if (!t.triggered && inTriggerX && inTriggerY) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const shrink = (t.speed ?? 190) * dt;
          const minW = 10;
          if (t.w > minW) {
            t.w = Math.max(minW, t.w - shrink);
            if ((t.dir ?? 1) < 0) {
              t.x = t.baseX + (t.baseW - t.w);
            }
          }
        }
        break;
      }

      case 'pit_drop_block':
      case 'fake_safe_floor':
      case 'phantom_stair':
      case 'moving_platform_drop': {
        const shouldTrigger =
          (playerStandingOn || (t.triggerX !== undefined && inTriggerX && inTriggerY && t.type !== 'moving_platform_drop'));
        if (!t.triggered && shouldTrigger) {
          t.triggered = true;
          t.triggerTimer = 0;
          soundEngine.trap();
        }
        if (t.triggered) {
          t.triggerTimer += dt;
          const delay = t.delay ?? (t.type === 'fake_safe_floor' ? 0.08 : 0.14);
          if (t.triggerTimer >= delay) {
            t.vy += 1280 * dt;
            t.y += t.vy * dt;
            if (t.y > 520) {
              t.solid = false;
              t.visible = false;
            }
          }
        }
        break;
      }

      case 'blink_tile': {
        const period = t.duration ?? 2.2;
        const phase = (t.elapsed % period) / period;
        t.visible = phase < 0.62;
        t.solid = phase < 0.62;
        t.alpha = phase > 0.48 && phase < 0.62 ? (Math.sin(t.elapsed * 38) > 0 ? 1 : 0.35) : 1;
        break;
      }

      case 'crumble_dot': {
        // Exact iconic reference video stepping square: crumbles right after touching!
        if (!t.triggered) {
          const touchBox = { x: player.x - 1, y: player.y + player.h - 4, w: player.w + 2, h: 10 };
          if (playerStandingOn || aabbOverlap(touchBox, t)) {
            t.triggered = true;
            t.triggerTimer = 0;
            soundEngine.crumble();
          }
        }
        if (t.triggered) {
          t.triggerTimer += dt;
          const delay = t.delay ?? 0.18;
          if (t.triggerTimer >= delay) {
            t.solid = false;
            t.visible = false;
            if (t.triggerTimer < delay + dt * 1.5) {
              onSpawnParticles(spawnCrumbleParticles(t.x, t.y, t.w, '#D46608'));
            }
          }
        }
        break;
      }

      case 'crumble_delay':
      case 'crumble_cascade': {
        if (!t.triggered && (playerStandingOn || (t.triggerX !== undefined && inTriggerX))) {
          t.triggered = true;
          t.triggerTimer = 0;
          soundEngine.crumble();
        }
        if (t.triggered) {
          t.triggerTimer += dt;
          const delay = t.delay ?? (t.type === 'crumble_cascade' ? 0.25 : 0.32);
          if (t.triggerTimer >= delay) {
            t.vy += 900 * dt;
            t.y += t.vy * dt;
            if (t.y > 490) {
              t.solid = false;
              t.visible = false;
            }
          }
        }
        break;
      }

      case 'floor_rise_wall': {
        if (!t.triggered && inTriggerX && inTriggerY) {
          t.triggered = true;
          soundEngine.trap();
          onShake(3);
        }
        if (t.triggered) {
          const targetY = t.targetY ?? t.baseY - (t.range ?? 88);
          t.y = approach(t.y, targetY, (t.speed ?? 480) * dt);
        }
        break;
      }

      case 'ceil_drop_slab': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const targetY = t.targetY ?? 240;
          const prevBottom = t.y + t.h;
          t.y = approach(t.y, targetY, (t.speed ?? 520) * dt);
          if (t.y >= targetY && prevBottom < targetY + t.h) {
            onShake(4);
          }
          // Crush check if player is beneath falling slab
          if (t.y < targetY && aabbOverlap(shrinkRect(player, 2, 2), t)) {
            onKillPlayer();
          }
        }
        break;
      }

      case 'ceil_crusher': {
        const speed = t.speed ?? 1.8;
        const range = t.range ?? 150;
        const cycle = (Math.sin(t.elapsed * speed) + 1) * 0.5;
        // Fast slam down, slower lift up
        const shaped = Math.pow(cycle, 2.2);
        t.y = t.baseY + shaped * range;
        if (aabbOverlap(shrinkRect(player, 3, 2), { x: t.x, y: t.y + t.h - 10, w: t.w, h: 12 })) {
          onKillPlayer();
        }
        break;
      }

      case 'spike_popup':
      case 'spike_wave': {
        if (!t.triggered && inTriggerX && inTriggerY) {
          t.triggered = true;
          t.triggerTimer = 0;
          soundEngine.trap();
        }
        if (t.triggered) {
          t.triggerTimer += dt;
          if (t.triggerTimer >= (t.delay ?? 0)) {
            const targetY = t.targetY ?? t.baseY - t.h;
            t.y = approach(t.y, targetY, (t.speed ?? 420) * dt);
            t.lethal = t.y < t.baseY - 4;
          }
        }
        break;
      }

      case 'spike_on_jump': {
        if (!t.triggered && justJumped && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const targetY = t.targetY ?? t.baseY - t.h;
          t.y = approach(t.y, targetY, (t.speed ?? 540) * dt);
          t.lethal = t.y < t.baseY - 4;
        }
        break;
      }

      case 'spike_ceiling': {
        if (!t.triggered && t.triggerX !== undefined && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered && t.targetY !== undefined) {
          t.y = approach(t.y, t.targetY, (t.speed ?? 480) * dt);
        }
        break;
      }

      case 'spike_wall_left':
      case 'spike_wall_right': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const targetX =
            t.targetX ?? (t.type === 'spike_wall_left' ? t.baseX + (t.range ?? 30) : t.baseX - (t.range ?? 30));
          t.x = approach(t.x, targetX, (t.speed ?? 360) * dt);
          t.lethal = true;
        }
        break;
      }

      case 'saw_horizontal': {
        const range = t.range ?? 90;
        const spd = t.speed ?? 2.2;
        t.x = t.baseX + Math.sin(t.elapsed * spd) * range;
        t.angle += dt * 10;
        break;
      }

      case 'saw_vertical': {
        const range = t.range ?? 70;
        const spd = t.speed ?? 2.3;
        t.y = t.baseY + Math.sin(t.elapsed * spd) * range;
        t.angle += dt * 10;
        break;
      }

      case 'saw_chase': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const dir = px >= t.x ? 1 : -1;
          t.x += dir * (t.speed ?? 120) * dt;
        }
        t.angle += dt * 12;
        break;
      }

      case 'saw_pendulum': {
        const r = t.range ?? 90;
        const spd = t.speed ?? 2.1;
        const swing = Math.sin(t.elapsed * spd) * 1.05;
        t.x = t.baseX + Math.sin(swing) * r;
        t.y = t.baseY + Math.cos(swing) * r;
        t.angle += dt * 12;
        break;
      }

      case 'wall_push_left':
      case 'wall_push_right':
      case 'wall_trap_back': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
          onShake(3);
        }
        if (t.triggered) {
          const targetX =
            t.targetX ?? (t.type === 'wall_push_left' ? t.baseX - (t.range ?? 110) : t.baseX + (t.range ?? 100));
          t.x = approach(t.x, targetX, (t.speed ?? 280) * dt);
          if (t.targetY !== undefined) {
            t.y = approach(t.y, t.targetY, (t.speed ?? 380) * dt);
          }
        }
        break;
      }

      case 'twin_crusher': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const dir = t.dir ?? 1;
          const targetX = t.baseX + dir * (t.range ?? 65);
          t.x = approach(t.x, targetX, (t.speed ?? 190) * dt);
          if (aabbOverlap(shrinkRect(player, 2, 2), t)) {
            onKillPlayer();
          }
        }
        break;
      }

      case 'fake_platform_ghost': {
        t.solid = false;
        if (aabbOverlap(player, t)) {
          t.alpha = lerp(t.alpha, 0.25, dt * 8);
        }
        break;
      }

      case 'fake_exit_door': {
        // Rendered like an exit door, turns deadly/drops when approached
        t.solid = false;
        if (!t.triggered && inRadius) {
          t.triggered = true;
          t.lethal = true;
          soundEngine.trap();
          onShake(4);
        }
        if (t.triggered) {
          t.triggerTimer += dt;
          t.y = approach(t.y, t.baseY + 12, 180 * dt);
        }
        break;
      }

      case 'door_run_away': {
        const door = doors[t.linkedDoorIndex ?? 0];
        if (door && !t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.doorOpen();
        }
        if (door && t.triggered) {
          const targetX = t.targetX ?? door.baseX + (t.range ?? 95);
          door.x = approach(door.x, targetX, (t.speed ?? 360) * dt);
        }
        break;
      }

      case 'door_jump_up': {
        const door = doors[t.linkedDoorIndex ?? 0];
        if (door && !t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.doorOpen();
        }
        if (door && t.triggered) {
          const targetY = t.targetY ?? door.baseY - (t.range ?? 56);
          door.y = approach(door.y, targetY, (t.speed ?? 360) * dt);
        }
        break;
      }

      case 'door_swap_side': {
        const door = doors[t.linkedDoorIndex ?? 0];
        if (door && !t.triggered && inTriggerX) {
          t.triggered = true;
          door.x = t.targetX ?? 75;
          door.y = t.targetY ?? door.baseY;
          soundEngine.trap();
          onShake(3);
          onSpawnParticles(spawnCrumbleParticles(door.baseX, door.baseY, door.w, '#745A73'));
        }
        break;
      }

      case 'moving_platform_h': {
        const range = t.range ?? 85;
        const spd = t.speed ?? 1.65;
        t.x = t.baseX + Math.sin(t.elapsed * spd) * range;
        break;
      }

      case 'moving_platform_v': {
        const range = t.range ?? 65;
        const spd = t.speed ?? 1.65;
        t.y = t.baseY + Math.sin(t.elapsed * spd) * range;
        break;
      }

      case 'moving_platform_diag': {
        const range = t.range ?? 60;
        const spd = t.speed ?? 1.65;
        t.x = t.baseX + Math.sin(t.elapsed * spd) * range;
        t.y = t.baseY + Math.sin(t.elapsed * spd) * (range * 0.65);
        break;
      }

      case 'conveyor_left':
      case 'conveyor_right': {
        if (playerStandingOn) {
          const dir = t.type === 'conveyor_right' ? 1 : -1;
          player.x += dir * (t.speed ?? 115) * dt;
        }
        break;
      }

      case 'bounce_pad':
      case 'super_bounce_trap': {
        t.solid = true;
        if (
          aabbOverlap(
            { x: player.x + 2, y: player.y + player.h - 4, w: player.w - 4, h: 10 },
            t
          ) &&
          player.vy >= -40
        ) {
          player.vy = (t.type === 'super_bounce_trap' ? -670 : -590) * player.gravityDir;
          player.onGround = false;
          player.squashX = 0.72;
          player.squashY = 1.32;
          t.triggerTimer = 0.2;
          soundEngine.bounce();
        }
        if (t.triggerTimer > 0) t.triggerTimer = Math.max(0, t.triggerTimer - dt);
        break;
      }

      case 'low_gravity_zone': {
        if (aabbOverlap(player, t)) {
          player.lowGravity = true;
        }
        break;
      }

      case 'reverse_controls': {
        if (aabbOverlap(player, t)) {
          player.reverseControls = true;
        }
        break;
      }

      case 'falling_dropper': {
        // Exact iconic staircase dropper column from frame 1:29 of the reference video!
        if (!t.subItems) {
          t.subItems = [];
          const count = 4;
          for (let i = 0; i < count; i++) {
            t.subItems.push({
              x: t.baseX,
              y: t.baseY - i * 16,
              baseY: t.baseY - i * 16,
              vy: 0,
              triggered: false,
              visible: true,
              timer: i * 0.14,
              w: 8,
              h: 8,
            });
          }
        }
        const cycle = (t.elapsed % (t.duration ?? 2.0));
        if (cycle < dt * 1.5 && t.triggerX === undefined) {
          t.subItems.forEach((s, i) => {
            s.y = s.baseY;
            s.vy = 0;
            s.triggered = false;
            s.visible = true;
            s.timer = i * 0.14;
          });
        }
        const activeTrigger = t.triggerX === undefined || inTriggerX;
        if (activeTrigger) {
          for (const s of t.subItems) {
            s.timer -= dt;
            if (s.timer <= 0) {
              s.vy += 680 * dt;
              s.y += s.vy * dt;
              if (s.y > 320) s.visible = false;
              if (s.visible && aabbOverlap(shrinkRect(player, 2, 2), s)) {
                onKillPlayer();
              }
            }
          }
        }
        t.lethal = false; // Handled by subItems
        break;
      }

      case 'meteor_block': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          t.vy += 980 * dt;
          t.x += (t.dir ?? -1) * (t.speed ?? 95) * dt;
          t.y += t.vy * dt;
          if (t.y > 460) t.visible = false;
        }
        break;
      }

      case 'sliding_spike_bar': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const targetX = t.targetX ?? t.baseX - (t.range ?? 280);
          t.x = approach(t.x, targetX, (t.speed ?? 260) * dt);
        }
        break;
      }

      case 'raising_platform': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          const targetY = t.targetY ?? t.baseY - (t.range ?? 65);
          t.y = approach(t.y, targetY, (t.speed ?? 210) * dt);
        }
        break;
      }

      case 'shrinking_platform': {
        if (playerStandingOn) {
          t.triggered = true;
          const shrink = (t.speed ?? 62) * dt;
          t.w = Math.max(0, t.w - shrink);
          t.x += shrink * 0.5;
          if (t.w < 4) {
            t.solid = false;
            t.visible = false;
          }
        }
        break;
      }

      case 'growing_gap_door': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.trap();
        }
        if (t.triggered) {
          t.x = approach(t.x, t.baseX + (t.range ?? 70), (t.speed ?? 260) * dt);
        }
        break;
      }

      case 'delayed_bridge': {
        if (!t.triggered && inTriggerX) {
          t.triggered = true;
          t.visible = true;
          t.solid = true;
          soundEngine.crumble();
          onSpawnParticles(spawnCrumbleParticles(t.x, t.y, t.w, '#D46608'));
        }
        break;
      }

      case 'laser_pulse': {
        const period = t.duration ?? 2.0;
        const phase = (t.elapsed % period) / period;
        t.lethal = phase > 0.56;
        t.visible = true;
        t.alpha = phase > 0.56 ? 1 : phase > 0.36 ? 0.35 : 0.12;
        break;
      }

      case 'falling_door_trap': {
        const door = doors[t.linkedDoorIndex ?? 0];
        if (door && !t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.doorOpen();
        }
        if (door && t.triggered) {
          const targetY = t.targetY ?? door.baseY + (t.range ?? 65);
          door.y = approach(door.y, targetY, (t.speed ?? 320) * dt);
        }
        break;
      }

      case 'gravity_flip_pad': {
        if (aabbOverlap(player, t) && t.triggerTimer <= 0) {
          player.gravityDir = player.gravityDir === 1 ? -1 : 1;
          player.vy = -120 * player.gravityDir;
          t.triggerTimer = 0.45;
          soundEngine.bounce();
        }
        if (t.triggerTimer > 0) t.triggerTimer = Math.max(0, t.triggerTimer - dt);
        break;
      }

      case 'illusion_bridge': {
        // Mind trick: looks like an open pit, becomes solid road when player approaches!
        if (!t.triggered && inRadius) {
          t.triggered = true;
          t.visible = true;
          t.solid = true;
          soundEngine.crumble();
          onSpawnParticles(spawnCrumbleParticles(t.x, t.y, t.w, '#D46608'));
        }
        if (!t.triggered && t.triggerX !== undefined && px >= t.triggerX) {
          t.triggered = true;
          t.visible = true;
          t.solid = true;
          soundEngine.crumble();
          onSpawnParticles(spawnCrumbleParticles(t.x, t.y, t.w, '#D46608'));
        }
        break;
      }

      case 'safe_decoy_spike': {
        // Mind trick: scary-looking spikes retract harmlessly right before you step on them!
        t.lethal = false;
        if (!t.triggered && Math.abs(px - (t.baseX + t.baseW * 0.5)) < (t.triggerRadius ?? 72)) {
          t.triggered = true;
          soundEngine.crumble();
        }
        if (t.triggered) {
          t.y = approach(t.y, t.baseY + t.h + 2, 260 * dt);
        }
        break;
      }

      case 'retreat_trap_spike': {
        // Mind trick: harmless while running forward; springs up if player retreats back left!
        if (!t.triggered && t.triggerX !== undefined && px >= t.triggerX) {
          t.triggered = true;
          t.triggerTimer = 0;
        }
        if (t.triggered && player.vx < -20 && px <= (t.triggerXMax ?? t.baseX + 85)) {
          t.triggerTimer = 1;
        }
        if (t.triggerTimer >= 1) {
          const targetY = t.targetY ?? t.baseY - t.h;
          if (t.y > targetY + 1) {
            if (t.y === t.baseY) soundEngine.trap();
            t.y = approach(t.y, targetY, (t.speed ?? 480) * dt);
          }
          t.lethal = t.y < t.baseY - 4;
        }
        break;
      }

      case 'phase_shift_platform': {
        // Mind trick: solid on first visit, shifts sideways/away after the player jumps off!
        if (!t.triggered && playerStandingOn) {
          t.triggered = true;
          t.triggerTimer = 0;
        }
        if (t.triggered && !playerStandingOn) {
          t.triggerTimer += dt;
          if (t.triggerTimer > 0.14) {
            const targetX = t.targetX ?? t.baseX + (t.range ?? 85);
            t.x = approach(t.x, targetX, (t.speed ?? 320) * dt);
          }
        }
        break;
      }

      case 'door_sink_trap': {
        const door = doors[t.linkedDoorIndex ?? 0];
        if (door && !t.triggered && inTriggerX) {
          t.triggered = true;
          soundEngine.doorOpen();
        }
        if (door && t.triggered) {
          const targetY = t.targetY ?? door.baseY + (t.range ?? 52);
          door.y = approach(door.y, targetY, (t.speed ?? 290) * dt);
        }
        break;
      }
    }

    t.vx = dt > 0 ? (t.x - prevX) / dt : 0;
    t.vy = dt > 0 ? (t.y - prevY) / dt : t.vy;

    // Carry player riding on moving solid trap platforms
    if (playerStandingOn && t.solid && Math.abs(t.vx) > 0.1) {
      player.x += t.vx * dt;
    }

    // Lethal collision check
    if (t.lethal && t.visible) {
      let hitBox = { x: t.x, y: t.y, w: t.w, h: t.h };
      if (t.type.startsWith('spike') || t.type === 'sliding_spike_bar') {
        hitBox = shrinkRect(hitBox, 3, 4);
      } else if (t.type.startsWith('saw')) {
        const r = Math.min(t.w, t.h) * 0.38;
        const scx = t.x + t.w * 0.5;
        const scy = t.y + t.h * 0.5;
        const dist = Math.hypot(px - scx, py - scy);
        if (dist < r + 6) {
          onKillPlayer();
        }
        continue;
      } else if (t.type === 'laser_pulse') {
        hitBox = shrinkRect(hitBox, 2, 1);
      } else {
        hitBox = shrinkRect(hitBox, 2, 2);
      }

      if (aabbOverlap(shrinkRect(player, 2, 2), hitBox)) {
        onKillPlayer();
      }
    }
  }
}

function drawSpikeStrip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  direction: 'up' | 'down' | 'left' | 'right',
  color: string
) {
  ctx.fillStyle = color;
  if (direction === 'up' || direction === 'down') {
    const spikeW = Math.max(8, Math.min(14, w / Math.max(1, Math.floor(w / 10))));
    const count = Math.max(1, Math.floor(w / spikeW));
    const sw = w / count;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      if (direction === 'up') {
        ctx.moveTo(x + i * sw, y + h);
        ctx.lineTo(x + i * sw + sw * 0.5, y);
        ctx.lineTo(x + (i + 1) * sw, y + h);
      } else {
        ctx.moveTo(x + i * sw, y);
        ctx.lineTo(x + i * sw + sw * 0.5, y + h);
        ctx.lineTo(x + (i + 1) * sw, y);
      }
      ctx.closePath();
      ctx.fill();
    }
  } else {
    const spikeH = Math.max(8, Math.min(14, h / Math.max(1, Math.floor(h / 10))));
    const count = Math.max(1, Math.floor(h / spikeH));
    const sh = h / count;
    for (let i = 0; i < count; i++) {
      ctx.beginPath();
      if (direction === 'right') {
        ctx.moveTo(x, y + i * sh);
        ctx.lineTo(x + w, y + i * sh + sh * 0.5);
        ctx.lineTo(x, y + (i + 1) * sh);
      } else {
        ctx.moveTo(x + w, y + i * sh);
        ctx.lineTo(x, y + i * sh + sh * 0.5);
        ctx.lineTo(x + w, y + (i + 1) * sh);
      }
      ctx.closePath();
      ctx.fill();
    }
  }
}

function drawSawBlade(ctx: CanvasRenderingContext2D, t: TrapEntity) {
  const cx = t.x + t.w * 0.5;
  const cy = t.y + t.h * 0.5;
  const r = Math.min(t.w, t.h) * 0.5;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(t.angle);

  ctx.fillStyle = '#8B1E0A';
  ctx.beginPath();
  const teeth = 8;
  for (let i = 0; i < teeth * 2; i++) {
    const a = (i * Math.PI) / teeth;
    const rad = i % 2 === 0 ? r : r * 0.68;
    if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
    else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#4A0C00';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#F7C753';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawTraps(ctx: CanvasRenderingContext2D, traps: TrapEntity[]) {
  for (const t of traps) {
    if (!t.visible) continue;
    ctx.save();
    ctx.globalAlpha = t.alpha;

    switch (t.type) {
      case 'crumble_dot': {
        ctx.fillStyle = t.triggered ? '#963A06' : '#D46608';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.fillStyle = '#F29A2E';
        ctx.fillRect(t.x + 1, t.y + 1, Math.max(1, t.w - 3), 2);
        break;
      }

      case 'spike_popup':
      case 'spike_wave':
      case 'spike_on_jump': {
        if (t.y < t.baseY + 2) {
          drawSpikeStrip(ctx, t.x, t.y, t.w, t.h, 'up', '#8C1D09');
        }
        break;
      }

      case 'spike_ceiling': {
        drawSpikeStrip(ctx, t.x, t.y, t.w, t.h, 'down', '#8C1D09');
        break;
      }

      case 'spike_wall_left': {
        drawSpikeStrip(ctx, t.x, t.y, t.w, t.h, 'right', '#8C1D09');
        break;
      }

      case 'spike_wall_right': {
        drawSpikeStrip(ctx, t.x, t.y, t.w, t.h, 'left', '#8C1D09');
        break;
      }

      case 'sliding_spike_bar': {
        ctx.fillStyle = '#6E1606';
        ctx.fillRect(t.x, t.y + 4, t.w, t.h - 8);
        drawSpikeStrip(ctx, t.x, t.y, t.w, 6, 'up', '#A6220D');
        drawSpikeStrip(ctx, t.x, t.y + t.h - 6, t.w, 6, 'down', '#A6220D');
        break;
      }

      case 'saw_horizontal':
      case 'saw_vertical':
      case 'saw_chase': {
        drawSawBlade(ctx, t);
        break;
      }

      case 'saw_pendulum': {
        ctx.strokeStyle = '#5B1A05';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(t.baseX + t.w * 0.5, t.baseY + t.h * 0.5);
        ctx.lineTo(t.x + t.w * 0.5, t.y + t.h * 0.5);
        ctx.stroke();
        drawSawBlade(ctx, t);
        break;
      }

      case 'fake_exit_door': {
        ctx.fillStyle = t.triggered ? '#7A1E08' : '#6B536A';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.fillStyle = t.triggered ? '#B8240E' : '#C8C6CC';
        ctx.fillRect(t.x + 3, t.y + 3, t.w - 6, t.h - 3);
        if (t.triggered) {
          drawSpikeStrip(ctx, t.x, t.y - 8, t.w, 10, 'up', '#6B1304');
        }
        break;
      }

      case 'bounce_pad':
      case 'super_bounce_trap': {
        const compress = t.triggerTimer > 0 ? 4 : 0;
        ctx.fillStyle = '#5A1E04';
        ctx.fillRect(t.x, t.y + t.h - 5, t.w, 5);
        ctx.fillStyle = t.type === 'super_bounce_trap' ? '#A8210A' : '#8A3B08';
        ctx.fillRect(t.x + 2, t.y + compress, t.w - 4, 6);
        break;
      }

      case 'conveyor_left':
      case 'conveyor_right': {
        ctx.fillStyle = '#9D4305';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        const dir = t.type === 'conveyor_right' ? 1 : -1;
        const offset = ((t.elapsed * 42 * dir) % 16 + 16) % 16;
        ctx.fillStyle = '#F7C753';
        for (let cx = t.x + offset; cx < t.x + t.w - 6; cx += 16) {
          ctx.beginPath();
          if (dir > 0) {
            ctx.moveTo(cx, t.y + 3);
            ctx.lineTo(cx + 5, t.y + 7);
            ctx.lineTo(cx, t.y + 11);
          } else {
            ctx.moveTo(cx + 5, t.y + 3);
            ctx.lineTo(cx, t.y + 7);
            ctx.lineTo(cx + 5, t.y + 11);
          }
          ctx.fill();
        }
        break;
      }

      case 'low_gravity_zone': {
        ctx.fillStyle = 'rgba(116, 90, 115, 0.14)';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.strokeStyle = 'rgba(116, 90, 115, 0.55)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(t.x, t.y, t.w, t.h);
        ctx.setLineDash([]);
        break;
      }

      case 'reverse_controls': {
        ctx.fillStyle = 'rgba(155, 34, 14, 0.12)';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.strokeStyle = '#8B1E0A';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.strokeRect(t.x, t.y, t.w, t.h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#7A1E08';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⇄', t.x + t.w * 0.5, t.y + 18);
        break;
      }

      case 'gravity_flip_pad': {
        ctx.fillStyle = '#5E425D';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.fillStyle = '#F7C753';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('⇅', t.x + t.w * 0.5, t.y + t.h - 2);
        break;
      }

      case 'falling_dropper': {
        if (t.subItems) {
          ctx.fillStyle = '#D46608';
          for (const s of t.subItems) {
            if (!s.visible) continue;
            ctx.fillRect(s.x, s.y, s.w, s.h);
            ctx.fillStyle = '#8B1E0A';
            ctx.fillRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4);
            ctx.fillStyle = '#D46608';
          }
        }
        break;
      }

      case 'laser_pulse': {
        ctx.fillStyle = t.lethal ? '#A81C08' : '#7A3015';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        if (t.lethal) {
          ctx.fillStyle = '#FFCE5C';
          ctx.fillRect(t.x, t.y + Math.floor(t.h * 0.35), t.w, Math.max(2, Math.floor(t.h * 0.3)));
        }
        break;
      }

      case 'door_run_away':
      case 'door_jump_up':
      case 'door_swap_side':
      case 'falling_door_trap':
      case 'door_sink_trap': {
        // Invisible trigger controller
        break;
      }

      case 'safe_decoy_spike': {
        if (t.y < t.baseY + t.h) {
          drawSpikeStrip(ctx, t.x, t.y, t.w, t.h, 'up', '#8C1D09');
          // Subtle tiny dot marker near base so observant players can learn the rule
          ctx.fillStyle = '#F7C753';
          ctx.fillRect(t.x + t.w * 0.5 - 1.5, t.baseY - 3, 3, 2);
        }
        break;
      }

      case 'retreat_trap_spike': {
        if (t.y < t.baseY + 2) {
          drawSpikeStrip(ctx, t.x, t.y, t.w, t.h, 'up', '#7A1606');
        }
        break;
      }

      case 'illusion_bridge': {
        ctx.fillStyle = '#D46608';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        break;
      }

      case 'phase_shift_platform': {
        ctx.fillStyle = t.triggered ? '#B24B08' : '#D46608';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        break;
      }

      case 'fake_safe_floor': {
        ctx.fillStyle = t.triggered ? '#7A2908' : '#CC5F06';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        break;
      }

      case 'fake_platform_ghost': {
        ctx.fillStyle = '#C96309';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        break;
      }

      case 'ceil_crusher':
      case 'ceil_drop_slab':
      case 'twin_crusher':
      case 'meteor_block': {
        ctx.fillStyle = '#7A1E08';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        ctx.fillStyle = '#A83210';
        ctx.fillRect(t.x + 3, t.y + 3, Math.max(0, t.w - 6), Math.max(0, t.h - 6));
        break;
      }

      case 'shrinking_platform': {
        ctx.fillStyle = '#B84B06';
        ctx.fillRect(t.x, t.y, t.w, t.h);
        break;
      }

      default: {
        // Standard burnt orange or dark brown platform trap block
        ctx.fillStyle =
          t.color ??
          (t.type === 'floor_rise_wall' || t.type === 'wall_trap_back'
            ? '#9A3806'
            : '#D46608');
        ctx.fillRect(t.x, t.y, t.w, t.h);
        break;
      }
    }

    ctx.restore();
  }
}
