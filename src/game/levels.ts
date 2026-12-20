import { GROUND_Y, PLAYER_H, WORLD_H, WORLD_W } from './physics';
import { makeTrap } from './traps';
import type { DifficultyTier, DoorEntity, LevelData, PlatformEntity, TrapEntity } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTierForLevel(level: number): DifficultyTier {
  if (level <= 10) return 'Easy';
  if (level <= 25) return 'Medium Hard';
  if (level <= 50) return 'Hard';
  if (level <= 100) return 'Very Hard';
  if (level <= 200) return 'Extreme';
  if (level <= 500) return 'Legendary';
  if (level <= 1000) return 'Devil Mode';
  return 'Endless Insane';
}

// Subtle warm golden palette variations so every level feels visually fresh
// while strictly preserving the classic reference golden-yellow identity.
const PLAYFIELD_SHADES = [
  '#F7C753',
  '#F8CA5A',
  '#F5C148',
  '#F9CF63',
  '#F6C44E',
  '#F3BD42',
  '#F9CC5B',
  '#F4BE46',
];

function solid(id: string, x: number, y: number, w: number, h = WORLD_H - y, color?: string): PlatformEntity {
  return {
    id,
    x, y, w, h,
    baseX: x, baseY: y, baseW: w, baseH: h,
    kind: 'solid',
    visible: true,
    collidable: true,
    color,
  };
}

function makeDoor(x: number, y: number, isFake = false): DoorEntity {
  return {
    x, y, w: 30, h: 42,
    baseX: x, baseY: y,
    isFake,
    triggered: false,
    active: true,
    openProgress: 0,
  };
}

function crumbleRow(prefix: string, startX: number, y: number, count: number, gap = 26, delay = 0.16): TrapEntity[] {
  const out: TrapEntity[] = [];
  for (let i = 0; i < count; i++) {
    out.push(
      makeTrap(`${prefix}_${i}`, 'crumble_dot', startX + i * gap, y, 10, 10, {
        delay,
      })
    );
  }
  return out;
}

/**
 * Handcrafted signature Levels 1–25 tailored to the wider 1000×450 (20:9) viewport.
 * Every single level features a completely unique silhouette, pacing, and mind trick.
 */
function buildLevel1to25(n: number): LevelData | null {
  const doorY = GROUND_Y - 42;
  const platforms: PlatformEntity[] = [];
  const traps: TrapEntity[] = [];
  const doors: DoorEntity[] = [];
  let spawnX = 72;
  let spawnY = GROUND_Y - PLAYER_H;
  const themeAccent = PLAYFIELD_SHADES[(n - 1) % PLAYFIELD_SHADES.length];

  switch (n) {
    case 1: {
      // Classic intro: wide golden run, single sudden sliding pit near the door
      platforms.push(solid('l', 0, GROUND_Y, 560));
      platforms.push(solid('r', 630, GROUND_Y, WORLD_W - 630));
      traps.push(makeTrap('pit1', 'pit_slide_right', 560, GROUND_Y, 70, 150, {
        triggerX: 490,
        range: 105,
        speed: 440,
        color: '#A53C08',
      }));
      doors.push(makeDoor(890, doorY));
      break;
    }

    case 2: {
      // Crumbling dot bridge over a huge valley + door on slight raised plateau
      platforms.push(solid('l', 0, GROUND_Y, 195));
      platforms.push(solid('r', 725, GROUND_Y - 18, WORLD_W - 725));
      traps.push(...crumbleRow('c', 228, GROUND_Y - 6, 17, 29, 0.2));
      doors.push(makeDoor(885, GROUND_Y - 18 - 42));
      break;
    }

    case 3: {
      // Mind trick: looks like a scary pit + moving island, PLUS safe decoy spikes!
      platforms.push(solid('l', 0, GROUND_Y, 270));
      platforms.push(solid('m', 430, GROUND_Y, 220));
      platforms.push(solid('r', 730, GROUND_Y, WORLD_W - 730));
      traps.push(makeTrap('mp', 'moving_platform_h', 340, GROUND_Y - 10, 72, 16, { range: 52, speed: 1.55 }));
      // Looks lethal, actually retracts safely right before you touch it!
      traps.push(makeTrap('ds', 'safe_decoy_spike', 510, GROUND_Y - 22, 46, 22, { triggerRadius: 72 }));
      traps.push(makeTrap('sp', 'spike_popup', 790, GROUND_Y, 32, 22, { triggerX: 745 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 4: {
      // Illusion bridge: appears to be a deadly wide pit, materializes solid on step!
      platforms.push(solid('l', 0, GROUND_Y, 260));
      platforms.push(solid('m', 480, GROUND_Y - 30, 145, WORLD_H - (GROUND_Y - 30)));
      platforms.push(solid('r', 735, GROUND_Y, WORLD_W - 735));
      traps.push(makeTrap('il1', 'illusion_bridge', 260, GROUND_Y, 220, 18, { triggerX: 225 }));
      traps.push(makeTrap('pit', 'pit_drop_block', 625, GROUND_Y, 110, 150, { triggerX: 590, delay: 0.1 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 5: {
      // Staircase dropper gauntlet matching reference vibe across wider stage
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      for (let i = 0; i < 5; i++) {
        const bx = 185 + i * 130;
        platforms.push(solid(`st${i}a`, bx, GROUND_Y - 22, 26, 22));
        platforms.push(solid(`st${i}b`, bx + 26, GROUND_Y - 46, 26, 46));
        traps.push(makeTrap(`drop${i}`, 'falling_dropper', bx + 8, GROUND_Y - 135, 8, 8, {
          duration: 2.25,
          phase: i * 0.42,
        }));
      }
      doors.push(makeDoor(900, doorY));
      break;
    }

    case 6: {
      // Elevated stepping pillars + leaping exit door prank!
      platforms.push(solid('l', 0, GROUND_Y, 210));
      platforms.push(solid('p1', 275, GROUND_Y - 36, 95, 22));
      platforms.push(solid('p2', 435, GROUND_Y - 62, 110, 22));
      platforms.push(solid('p3', 610, GROUND_Y - 28, 120, 22));
      platforms.push(solid('r', 785, GROUND_Y, WORLD_W - 785));
      platforms.push(solid('ledge', 825, GROUND_Y - 58, 130, 18));
      traps.push(makeTrap('dh', 'door_jump_up', 0, 0, 1, 1, {
        triggerX: 790,
        targetY: GROUND_Y - 58 - 42,
        speed: 420,
        linkedDoorIndex: 0,
      }));
      doors.push(makeDoor(885, doorY));
      break;
    }

    case 7: {
      // Bounce canyon + ceiling surprise + retreat ambush
      platforms.push(solid('l', 0, GROUND_Y, 230));
      platforms.push(solid('w1', 355, GROUND_Y - 96, 48, 250));
      platforms.push(solid('m', 465, GROUND_Y - 20, 220, 180));
      platforms.push(solid('r', 760, GROUND_Y, WORLD_W - 760));
      traps.push(makeTrap('bp', 'bounce_pad', 165, GROUND_Y - 12, 46, 12));
      traps.push(makeTrap('rt', 'retreat_trap_spike', 495, GROUND_Y - 20, 32, 22, { triggerX: 590, triggerXMax: 560 }));
      traps.push(makeTrap('sp', 'spike_on_jump', 615, GROUND_Y - 20, 32, 22, { triggerX: 540 }));
      doors.push(makeDoor(900, doorY));
      break;
    }

    case 8: {
      // High-to-low descending canyon with phase-shifting platforms
      spawnY = 180 - PLAYER_H;
      platforms.push(solid('start', 0, 180, 175, 270));
      traps.push(makeTrap('ph1', 'phase_shift_platform', 235, 208, 86, 18, { range: 95, speed: 320 }));
      traps.push(makeTrap('ph2', 'phase_shift_platform', 405, 240, 86, 18, { range: -95, speed: 320 }));
      platforms.push(solid('m', 565, 272, 140, 178));
      traps.push(makeTrap('bl', 'blink_tile', 755, 294, 82, 18, { duration: 2.3 }));
      platforms.push(solid('end', 875, GROUND_Y, WORLD_W - 875));
      doors.push(makeDoor(920, doorY));
      break;
    }

    case 9: {
      // Vanishing highway: looks completely flat and safe until you run!
      platforms.push(solid('l', 0, GROUND_Y, 170));
      platforms.push(solid('r', 820, GROUND_Y, WORLD_W - 820));
      for (let i = 0; i < 6; i++) {
        traps.push(makeTrap(`fs${i}`, i % 2 === 0 ? 'fake_safe_floor' : 'crumble_delay', 180 + i * 106, GROUND_Y, 94, 150, {
          delay: 0.16,
        }));
      }
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 10: {
      // BOSS 1: Mini Mind-Trick Gauntlet
      platforms.push(solid('l', 0, GROUND_Y, 190));
      platforms.push(solid('m1', 260, GROUND_Y, 165));
      platforms.push(solid('m2', 520, GROUND_Y - 26, 180, 180));
      platforms.push(solid('r', 785, GROUND_Y, WORLD_W - 785));
      traps.push(makeTrap('s1', 'saw_horizontal', 325, GROUND_Y - 30, 28, 28, { range: 58, speed: 2.1 }));
      traps.push(makeTrap('il', 'illusion_bridge', 425, GROUND_Y - 26, 95, 18, { triggerX: 390 }));
      traps.push(makeTrap('sp', 'spike_popup', 585, GROUND_Y - 26, 36, 22, { triggerX: 540 }));
      traps.push(makeTrap('dr', 'pit_slide_right', 700, GROUND_Y, 85, 150, { triggerX: 650, range: 110 }));
      traps.push(makeTrap('run', 'door_run_away', 0, 0, 1, 1, { triggerX: 830, targetX: 938, speed: 340, linkedDoorIndex: 0 }));
      doors.push(makeDoor(855, doorY));
      break;
    }

    case 11: {
      // Fake door decoy on right, real door hidden on left upper ledge after bounce!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      platforms.push(solid('hi1', 350, GROUND_Y - 62, 120, 18));
      platforms.push(solid('hi2', 110, GROUND_Y - 114, 155, 18));
      traps.push(makeTrap('fk', 'fake_exit_door', 885, doorY, 30, 42, { triggerRadius: 72 }));
      traps.push(makeTrap('bp', 'bounce_pad', 540, GROUND_Y - 12, 42, 12));
      traps.push(makeTrap('saw', 'saw_horizontal', 700, GROUND_Y - 32, 28, 28, { range: 85, speed: 2.1 }));
      doors.push(makeDoor(160, GROUND_Y - 114 - 42));
      break;
    }

    case 12: {
      // Conveyor belt corridor + dropping ceiling slabs
      platforms.push(solid('l', 0, GROUND_Y, 170));
      platforms.push(solid('under', 170, GROUND_Y + 18, 630, 132));
      platforms.push(solid('r', 800, GROUND_Y, WORLD_W - 800));
      traps.push(makeTrap('cv1', 'conveyor_right', 170, GROUND_Y, 310, 18, { speed: 120 }));
      traps.push(makeTrap('cv2', 'conveyor_left', 480, GROUND_Y, 320, 18, { speed: 110 }));
      traps.push(makeTrap('cd1', 'ceil_drop_slab', 290, -100, 90, 110, { triggerX: 225, targetY: 192, speed: 490 }));
      traps.push(makeTrap('cd2', 'ceil_drop_slab', 560, -100, 90, 110, { triggerX: 495, targetY: 192, speed: 520 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 13: {
      // Saw pendulum cathedral
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('p1', 'saw_pendulum', 260, 92, 28, 28, { range: 168, speed: 2.1, phase: 0 }));
      traps.push(makeTrap('p2', 'saw_pendulum', 440, 92, 28, 28, { range: 168, speed: 2.2, phase: 1.5 }));
      traps.push(makeTrap('p3', 'saw_pendulum', 620, 92, 28, 28, { range: 168, speed: 2.3, phase: 3.0 }));
      traps.push(makeTrap('p4', 'saw_pendulum', 785, 92, 28, 28, { range: 168, speed: 2.4, phase: 4.5 }));
      doors.push(makeDoor(915, doorY));
      break;
    }

    case 14: {
      // Sudden wall ambush in front + wall closing from behind!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('back', 'wall_trap_back', -45, 0, 42, GROUND_Y, {
        triggerX: 145,
        targetX: 775,
        speed: 195,
        color: '#6E1806',
      }));
      traps.push(makeTrap('rw1', 'floor_rise_wall', 390, GROUND_Y + 4, 24, 62, { triggerX: 315, targetY: GROUND_Y - 50, speed: 440 }));
      traps.push(makeTrap('sp1', 'spike_popup', 540, GROUND_Y, 34, 22, { triggerX: 465 }));
      traps.push(makeTrap('rw2', 'floor_rise_wall', 690, GROUND_Y + 4, 24, 62, { triggerX: 615, targetY: GROUND_Y - 50, speed: 440 }));
      doors.push(makeDoor(910, doorY));
      break;
    }

    case 15: {
      // Low gravity moon arches + ceiling spikes
      platforms.push(solid('l', 0, GROUND_Y, 170));
      platforms.push(solid('m1', 295, GROUND_Y - 62, 110, 18));
      platforms.push(solid('m2', 520, GROUND_Y - 82, 115, 18));
      platforms.push(solid('r', 780, GROUND_Y, WORLD_W - 780));
      traps.push(makeTrap('lg', 'low_gravity_zone', 175, 45, 620, 290));
      traps.push(makeTrap('cs1', 'spike_ceiling', 295, 36, 120, 22));
      traps.push(makeTrap('cs2', 'spike_ceiling', 520, 36, 120, 22));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 16: {
      // Ghost decoy platforms vs real blinking platforms
      platforms.push(solid('l', 0, GROUND_Y, 165));
      platforms.push(solid('r', 825, GROUND_Y, WORLD_W - 825));
      traps.push(makeTrap('gh1', 'fake_platform_ghost', 225, GROUND_Y - 38, 72, 16));
      traps.push(makeTrap('ok1', 'illusion_bridge', 215, GROUND_Y + 12, 92, 16, { triggerX: 165 }));
      traps.push(makeTrap('ok2', 'blink_tile', 385, GROUND_Y - 12, 92, 18, { duration: 2.3 }));
      traps.push(makeTrap('gh2', 'fake_platform_ghost', 540, GROUND_Y - 46, 75, 16));
      traps.push(makeTrap('ok3', 'moving_platform_v', 555, GROUND_Y - 12, 74, 16, { range: 44, speed: 1.9 }));
      traps.push(makeTrap('ok4', 'crumble_delay', 695, GROUND_Y - 10, 78, 18, { delay: 0.3 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 17: {
      // Laser grid hall
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      for (let i = 0; i < 5; i++) {
        traps.push(makeTrap(`ls${i}`, 'laser_pulse', 235 + i * 130, GROUND_Y - 96, 12, 96, {
          duration: 1.85,
          phase: i * 0.42,
        }));
      }
      traps.push(makeTrap('sh', 'saw_horizontal', 560, GROUND_Y - 26, 26, 26, { range: 95, speed: 2.1 }));
      doors.push(makeDoor(915, doorY));
      break;
    }

    case 18: {
      // Reverse control zone mind trick + spike wave
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('rev', 'reverse_controls', 240, 100, 480, 204));
      traps.push(makeTrap('s1', 'spike_popup', 360, GROUND_Y, 32, 22, { triggerX: 200 }));
      traps.push(makeTrap('s2', 'spike_popup', 510, GROUND_Y, 32, 22, { triggerX: 200 }));
      traps.push(makeTrap('s3', 'spike_popup', 640, GROUND_Y, 32, 22, { triggerX: 200 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 19: {
      // Twin crushers + shrinking safe ledges
      platforms.push(solid('l', 0, GROUND_Y, 175));
      platforms.push(solid('m', 425, GROUND_Y, 160));
      platforms.push(solid('r', 820, GROUND_Y, WORLD_W - 820));
      traps.push(makeTrap('sh1', 'shrinking_platform', 235, GROUND_Y - 8, 92, 18, { speed: 62 }));
      traps.push(makeTrap('tc1', 'twin_crusher', 415, GROUND_Y - 72, 24, 72, { triggerX: 380, dir: 1, range: 52, speed: 170 }));
      traps.push(makeTrap('tc2', 'twin_crusher', 575, GROUND_Y - 72, 24, 72, { triggerX: 380, dir: -1, range: 52, speed: 170 }));
      traps.push(makeTrap('sh2', 'shrinking_platform', 655, GROUND_Y - 8, 92, 18, { speed: 68 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 20: {
      // BOSS 2: Great Door Swap across crumble highway!
      platforms.push(solid('l', 0, GROUND_Y, 165));
      platforms.push(solid('r', 820, GROUND_Y, WORLD_W - 820));
      traps.push(...crumbleRow('cr', 195, GROUND_Y - 8, 21, 29, 0.22));
      traps.push(makeTrap('sw', 'door_swap_side', 0, 0, 1, 1, {
        triggerX: 795,
        targetX: 52,
        targetY: doorY,
        linkedDoorIndex: 0,
      }));
      traps.push(makeTrap('br', 'delayed_bridge', 190, GROUND_Y + 34, 610, 18, { triggerX: 795 }));
      traps.push(makeTrap('sp', 'spike_popup', 475, GROUND_Y + 34, 34, 22, { triggerX: 810 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 21: {
      // Gravity flip tunnel
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      platforms.push(solid('ceil', 195, 76, 610, 28));
      traps.push(makeTrap('gf1', 'gravity_flip_pad', 230, GROUND_Y - 14, 44, 14));
      traps.push(makeTrap('sp', 'spike_popup', 310, GROUND_Y, 370, 22, { triggerX: 200 }));
      traps.push(makeTrap('gf2', 'gravity_flip_pad', 725, 104, 44, 14));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 22: {
      // Diagonal elevator & ceiling crushers
      platforms.push(solid('l', 0, GROUND_Y, 175));
      platforms.push(solid('m', 430, GROUND_Y - 40, 130, 190));
      platforms.push(solid('r', 825, GROUND_Y, WORLD_W - 825));
      traps.push(makeTrap('md1', 'moving_platform_diag', 275, GROUND_Y - 22, 68, 18, { range: 48, speed: 1.9 }));
      traps.push(makeTrap('cc', 'ceil_crusher', 465, 38, 56, 70, { range: 155, speed: 2.15 }));
      traps.push(makeTrap('md2', 'moving_platform_diag', 655, GROUND_Y - 22, 68, 18, { range: 48, speed: 2.0, phase: 1.6 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 23: {
      // Door sink prank + super bounce recovery
      platforms.push(solid('l', 0, GROUND_Y, 310));
      platforms.push(solid('m', 410, GROUND_Y, 220));
      platforms.push(solid('r', 725, GROUND_Y, WORLD_W - 725));
      traps.push(makeTrap('sn', 'door_sink_trap', 0, 0, 1, 1, { triggerX: 830, targetY: GROUND_Y + 26, speed: 300, linkedDoorIndex: 0 }));
      traps.push(makeTrap('bp', 'bounce_pad', 745, GROUND_Y - 12, 42, 12));
      traps.push(makeTrap('il', 'illusion_bridge', 630, GROUND_Y, 95, 18, { triggerX: 590 }));
      traps.push(makeTrap('s1', 'saw_chase', 460, GROUND_Y - 28, 28, 28, { triggerX: 350, speed: 125 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 24: {
      // Double dropper & decoy spike corridor
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      for (let i = 0; i < 4; i++) {
        const bx = 210 + i * 160;
        traps.push(makeTrap(`dr${i}`, 'falling_dropper', bx, GROUND_Y - 150, 8, 8, {
          duration: 1.75,
          phase: i * 0.35,
        }));
        traps.push(makeTrap(`sp${i}`, i % 2 === 0 ? 'safe_decoy_spike' : 'spike_popup', bx + 55, i % 2 === 0 ? GROUND_Y - 22 : GROUND_Y, 36, 22, {
          triggerX: bx - 10,
          triggerRadius: 72,
        }));
      }
      doors.push(makeDoor(915, doorY));
      break;
    }

    case 25: {
      // MEDIUM HARD FINALE: Multi-stage Mind Trick Showcase
      platforms.push(solid('l', 0, GROUND_Y, 165));
      platforms.push(solid('m', 430, GROUND_Y, 160));
      platforms.push(solid('r', 820, GROUND_Y, WORLD_W - 820));
      platforms.push(solid('dl', 845, GROUND_Y - 56, 125, 16));
      traps.push(makeTrap('sh', 'shrinking_platform', 210, GROUND_Y - 6, 86, 18, { speed: 70 }));
      traps.push(makeTrap('il', 'illusion_bridge', 315, GROUND_Y, 115, 18, { triggerX: 280 }));
      traps.push(makeTrap('cr', 'ceil_crusher', 485, 38, 56, 70, { range: 196, speed: 2.2 }));
      traps.push(makeTrap('mp', 'moving_platform_diag', 670, GROUND_Y - 20, 68, 18, { range: 48, speed: 2.0 }));
      traps.push(makeTrap('dh', 'door_jump_up', 0, 0, 1, 1, { triggerX: 805, targetY: GROUND_Y - 56 - 42, speed: 440, linkedDoorIndex: 0 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    default:
      return null;
  }

  return {
    levelNumber: n,
    tier: getTierForLevel(n),
    width: WORLD_W,
    height: WORLD_H,
    spawnX,
    spawnY,
    platforms,
    doors,
    traps,
    isBoss: n % 10 === 0,
    themeAccent,
  };
}

/**
 * Deterministic, uniquely shaped, escalating procedural generator for Levels 26 -> Infinity.
 * Uses the full 1000×450 (20:9) stage with 5–7 chained challenge zones, mind tricks,
 * varied elevation silhouettes, and steep difficulty scaling through Devil & Endless Insane tiers.
 */
function buildProceduralLevel(n: number): LevelData {
  const rng = mulberry32(n * 2654435761 + 1013904223);
  const tier = getTierForLevel(n);
  const isBoss = n % 10 === 0;
  // Continuous unbounded difficulty scaling curve that keeps getting harder past Level 1000+
  const difficulty = Math.min(1.6, Math.log10(Math.max(10, n)) * 0.42 - 0.35 + (n > 200 ? 0.15 : 0));
  const clampedDiff = Math.max(0.15, difficulty);
  const spdScale = 1 + Math.min(1.2, clampedDiff * 0.72);

  const platforms: PlatformEntity[] = [];
  const traps: TrapEntity[] = [];
  const doors: DoorEntity[] = [];
  const themeAccent = PLAYFIELD_SHADES[(n * 3) % PLAYFIELD_SHADES.length];

  // Vary starting elevation per level for distinct visual silhouette
  const startElevOffset = Math.floor(rng() * 3) * -20; // 0, -20, -40
  const startY = GROUND_Y + startElevOffset;
  const spawnX = 62;
  const spawnY = startY - PLAYER_H;

  platforms.push(solid('start', 0, startY, 145));

  let cursorX = 145;
  const endSafeX = 835;
  let chunkIdx = 0;
  let curY = startY;

  // Higher levels pack tighter, more complex multi-trap segments
  const minChunk = Math.max(96, Math.floor(138 - clampedDiff * 24));
  const maxChunkSpan = Math.max(36, Math.floor(72 - clampedDiff * 16));

  while (cursorX < endSafeX - 75) {
    chunkIdx++;
    const remaining = endSafeX - cursorX;
    const chunkW = Math.min(remaining, Math.floor(minChunk + rng() * maxChunkSpan));
    const archetype = Math.floor(rng() * 19);
    const idPrefix = `p${chunkIdx}`;

    // Shift terrain height slightly across segments while keeping jumps strictly reachable (<= 56px)
    const nextShift = rng() > 0.65 ? (rng() > 0.5 ? -22 : 22) : 0;
    const nextY = Math.max(GROUND_Y - 68, Math.min(GROUND_Y + 24, curY + nextShift));

    switch (archetype) {
      case 0: {
        // Crumble dot bridge across chasm
        const dotCount = Math.max(3, Math.floor((chunkW - 14) / 28));
        traps.push(...crumbleRow(idPrefix, cursorX + 10, curY - 4, dotCount, 28, Math.max(0.085, 0.21 - clampedDiff * 0.085)));
        break;
      }

      case 1: {
        // Solid chunk with popup or jump-triggered spikes + optional retreat spike
        platforms.push(solid(idPrefix, cursorX + 36, nextY, Math.max(58, chunkW - 36)));
        const spikeType = rng() > 0.45 ? 'spike_popup' : 'spike_on_jump';
        traps.push(makeTrap(`${idPrefix}_sp`, spikeType, cursorX + Math.floor(chunkW * 0.5), nextY, 34, 22, {
          triggerX: cursorX + 14,
          triggerXMax: cursorX + chunkW + 10,
          speed: 440 * spdScale,
        }));
        if (clampedDiff > 0.55) {
          traps.push(makeTrap(`${idPrefix}_rt`, 'retreat_trap_spike', cursorX + 40, nextY, 26, 22, {
            triggerX: cursorX + chunkW - 10,
            triggerXMax: cursorX + 85,
          }));
        }
        curY = nextY;
        break;
      }

      case 2: {
        // Sliding trap pit floor
        traps.push(makeTrap(`${idPrefix}_sl`, rng() > 0.5 ? 'pit_slide_right' : 'pit_slide_left', cursorX, curY, Math.min(82, chunkW), 160, {
          triggerX: cursorX - 38,
          range: 98,
          speed: 370 * spdScale,
          color: '#A53C08',
        }));
        if (chunkW > 82) {
          platforms.push(solid(`${idPrefix}_ext`, cursorX + 82, nextY, chunkW - 82));
          curY = nextY;
        }
        break;
      }

      case 3: {
        // Horizontal or vertical moving platform
        const isV = rng() > 0.5;
        if (isV) {
          traps.push(makeTrap(`${idPrefix}_mv`, 'moving_platform_v', cursorX + Math.floor(chunkW * 0.24), curY - 22, 64, 18, {
            range: 38,
            speed: (1.75 + rng() * 0.7) * spdScale,
          }));
        } else {
          traps.push(makeTrap(`${idPrefix}_mh`, 'moving_platform_h', cursorX + Math.floor(chunkW * 0.34), curY - 6, 66, 18, {
            range: Math.max(24, chunkW * 0.22),
            speed: (1.65 + rng() * 0.75) * spdScale,
          }));
        }
        break;
      }

      case 4: {
        // Saw blade patrol + high difficulty popup spike combo
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(makeTrap(`${idPrefix}_saw`, rng() > 0.4 ? 'saw_horizontal' : 'saw_vertical', cursorX + chunkW * 0.5 - 13, nextY - 32, 26, 26, {
          range: Math.min(54, chunkW * 0.32),
          speed: (1.95 + rng() * 0.9) * spdScale,
        }));
        curY = nextY;
        break;
      }

      case 5: {
        // Falling dropper staircase
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        platforms.push(solid(`${idPrefix}_st`, cursorX + chunkW * 0.38, nextY - 28, 28, 28));
        traps.push(makeTrap(`${idPrefix}_dr`, 'falling_dropper', cursorX + chunkW * 0.45, nextY - 145, 8, 8, {
          duration: Math.max(1.1, 2.2 - clampedDiff * 0.72),
          phase: rng() * 1.4,
        }));
        curY = nextY;
        break;
      }

      case 6: {
        // Shrinking safe pad
        traps.push(makeTrap(`${idPrefix}_sh`, 'shrinking_platform', cursorX + 18, curY - 4, Math.min(82, chunkW - 28), 18, {
          speed: 58 * spdScale,
        }));
        break;
      }

      case 7: {
        // Conveyor belt with laser pulse
        platforms.push(solid(`${idPrefix}_base`, cursorX, curY + 18, chunkW, 160));
        traps.push(makeTrap(`${idPrefix}_cv`, rng() > 0.5 ? 'conveyor_left' : 'conveyor_right', cursorX, curY, chunkW, 18, {
          speed: 112 * spdScale,
        }));
        traps.push(makeTrap(`${idPrefix}_ls`, 'laser_pulse', cursorX + chunkW * 0.5, curY - 88, 12, 88, {
          duration: Math.max(1.05, 1.95 - clampedDiff * 0.52),
          phase: rng(),
        }));
        break;
      }

      case 8: {
        // Blink tile lane
        traps.push(makeTrap(`${idPrefix}_bl`, 'blink_tile', cursorX + 18, curY - 8, Math.min(76, chunkW - 24), 18, {
          duration: Math.max(1.25, 2.35 - clampedDiff * 0.6),
          phase: rng(),
        }));
        break;
      }

      case 9: {
        // Ceiling crusher over solid floor
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(makeTrap(`${idPrefix}_cr`, 'ceil_crusher', cursorX + chunkW * 0.5 - 26, 36, 52, 68, {
          range: Math.max(140, nextY - 104),
          speed: (1.8 + rng() * 0.8) * spdScale,
        }));
        curY = nextY;
        break;
      }

      case 10: {
        // Bounce pad over wall hazard
        platforms.push(solid(idPrefix, cursorX, curY, chunkW));
        traps.push(makeTrap(`${idPrefix}_bp`, 'bounce_pad', cursorX + 16, curY - 12, 42, 12));
        platforms.push(solid(`${idPrefix}_wl`, cursorX + Math.min(chunkW - 28, 76), curY - 84, 24, 84));
        break;
      }

      case 11: {
        // Fake safe falling floor
        traps.push(makeTrap(`${idPrefix}_ff`, 'fake_safe_floor', cursorX + 24, curY, Math.min(70, chunkW - 30), 160, {
          delay: Math.max(0.06, 0.19 - clampedDiff * 0.08),
        }));
        break;
      }

      case 12: {
        // Surprise floor rise wall
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(makeTrap(`${idPrefix}_rw`, 'floor_rise_wall', cursorX + chunkW * 0.55, nextY + 4, 22, 64, {
          triggerX: cursorX + 14,
          targetY: nextY - 52,
          speed: 390 * spdScale,
        }));
        curY = nextY;
        break;
      }

      case 13: {
        // Pendulum blade over narrow gap
        platforms.push(solid(idPrefix, cursorX + 24, nextY, Math.max(58, chunkW - 24)));
        traps.push(makeTrap(`${idPrefix}_pn`, 'saw_pendulum', cursorX + chunkW * 0.5, 86, 26, 26, {
          range: Math.max(150, nextY - 108),
          speed: (1.95 + rng() * 0.72) * spdScale,
          phase: rng() * Math.PI,
        }));
        curY = nextY;
        break;
      }

      case 14: {
        // MIND TRICK: Illusion safe bridge disguised as empty pit!
        traps.push(makeTrap(`${idPrefix}_il`, 'illusion_bridge', cursorX + 10, curY, Math.max(68, chunkW - 18), 18, {
          triggerX: cursorX - 24,
        }));
        if (clampedDiff > 0.45) {
          traps.push(makeTrap(`${idPrefix}_sp`, 'spike_on_jump', cursorX + chunkW * 0.5, curY, 30, 22, {
            triggerX: cursorX,
            triggerXMax: cursorX + chunkW,
          }));
        }
        break;
      }

      case 15: {
        // MIND TRICK: Scary safe decoy spikes + real surprise spike right after!
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(makeTrap(`${idPrefix}_ds`, 'safe_decoy_spike', cursorX + 22, nextY - 22, 42, 22, {
          triggerRadius: 68,
        }));
        if (chunkW > 95) {
          traps.push(makeTrap(`${idPrefix}_rs`, 'spike_popup', cursorX + chunkW - 38, nextY, 30, 22, {
            triggerX: cursorX + 42,
            speed: 480 * spdScale,
          }));
        }
        curY = nextY;
        break;
      }

      case 16: {
        // MIND TRICK: Phase-shift platform that slides out after you jump off
        traps.push(makeTrap(`${idPrefix}_ps`, 'phase_shift_platform', cursorX + 22, curY - 6, Math.min(76, chunkW - 34), 18, {
          range: rng() > 0.5 ? 90 : -90,
          speed: 340 * spdScale,
        }));
        break;
      }

      case 17: {
        // Twin crushers pinching player inside floor lane
        platforms.push(solid(idPrefix, cursorX, curY, chunkW));
        traps.push(makeTrap(`${idPrefix}_t1`, 'twin_crusher', cursorX, curY - 70, 22, 70, {
          triggerX: cursorX - 18,
          dir: 1,
          range: Math.max(24, chunkW * 0.25),
          speed: 155 * spdScale,
        }));
        traps.push(makeTrap(`${idPrefix}_t2`, 'twin_crusher', cursorX + chunkW - 22, curY - 70, 22, 70, {
          triggerX: cursorX - 18,
          dir: -1,
          range: Math.max(24, chunkW * 0.25),
          speed: 155 * spdScale,
        }));
        break;
      }

      default: {
        // Dropping ceiling slab over solid lane with chase saw
        platforms.push(solid(idPrefix, cursorX, curY, chunkW));
        traps.push(makeTrap(`${idPrefix}_cd`, 'ceil_drop_slab', cursorX + chunkW * 0.35, -95, Math.min(76, chunkW * 0.5), 100, {
          triggerX: cursorX - 24,
          targetY: curY - 110,
          speed: 460 * spdScale,
        }));
        break;
      }
    }

    cursorX += chunkW;
  }

  // Safe final pad leading to exit door (varied height per level!)
  const endY = Math.max(GROUND_Y - 40, Math.min(GROUND_Y + 20, curY));
  platforms.push(solid('end', endSafeX, endY, WORLD_W - endSafeX));

  const doorBaseX = 895;
  const doorBaseY = endY - 42;
  doors.push(makeDoor(doorBaseX, doorBaseY));

  // Mind-trick exit door pranks escalate dramatically on higher tiers
  const prankRoll = rng();
  if (isBoss || prankRoll > 0.52) {
    if (prankRoll > 0.8) {
      platforms.push(solid('end_ledge', 855, endY - 56, 118, 16));
      traps.push(makeTrap('door_prank', 'door_jump_up', 0, 0, 1, 1, {
        triggerX: 830,
        targetY: endY - 56 - 42,
        speed: 430,
        linkedDoorIndex: 0,
      }));
    } else if (prankRoll > 0.65) {
      traps.push(makeTrap('door_prank', 'door_sink_trap', 0, 0, 1, 1, {
        triggerX: 835,
        targetY: endY + 22,
        speed: 300,
        linkedDoorIndex: 0,
      }));
      traps.push(makeTrap('end_bp', 'bounce_pad', 850, endY - 12, 34, 12));
    } else {
      traps.push(makeTrap('door_prank', 'door_run_away', 0, 0, 1, 1, {
        triggerX: 825,
        targetX: 942,
        speed: 340,
        linkedDoorIndex: 0,
      }));
    }
  }

  // Add reverse-control or low-gravity modifier on Hard/Very Hard+
  if (n >= 35 && rng() > 0.68) {
    traps.push(makeTrap('mod_zone', rng() > 0.5 ? 'low_gravity_zone' : 'reverse_controls', 280 + Math.floor(rng() * 140), 90, 260, 214));
  }

  // Add chasing rear wall on Boss & Devil/Endless Insane levels!
  if ((n >= 51 && isBoss) || (n >= 201 && rng() > 0.62)) {
    traps.push(makeTrap('boss_wall', 'wall_trap_back', -42, 0, 40, GROUND_Y + 40, {
      triggerX: 155,
      targetX: 780,
      speed: 140 + Math.min(110, clampedDiff * 85),
      color: '#6B1304',
    }));
  }

  return {
    levelNumber: n,
    tier,
    width: WORLD_W,
    height: WORLD_H,
    spawnX,
    spawnY,
    platforms,
    doors,
    traps,
    isBoss,
    themeAccent,
  };
}

export function generateLevel(levelNumber: number): LevelData {
  const n = Math.max(1, Math.floor(levelNumber));
  const crafted = buildLevel1to25(n);
  if (crafted) return crafted;
  return buildProceduralLevel(n);
}
