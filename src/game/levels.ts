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

function crumbleRow(prefix: string, startX: number, y: number, count: number, gap = 26, delay = 0.36): TrapEntity[] {
  const out: TrapEntity[] = [];
  for (let i = 0; i < count; i++) {
    out.push(
      makeTrap(`${prefix}_${i}`, 'crumble_dot', startX + i * gap, y, 12, 10, {
        delay,
      })
    );
  }
  return out;
}

/**
 * Handcrafted signature Levels 1–25 tailored to the 1000×450 (20:9) viewport.
 *
 * Difficulty curve tuned for human enjoyment:
 *   - Levels 1–10 (Easy): 1–3 tries. Welcoming, hilarious opposite-psychology gags.
 *   - Levels 11–25 (Medium): 3–6 tries. Playful reverse-control, fake-door, and illusion puzzles.
 * Every jump, gap, clearance, and timing is mathematically guaranteed passable!
 */
function buildLevel1to25(n: number): LevelData | null {
  const doorY = GROUND_Y - 42;
  const platforms: PlatformEntity[] = [];
  const traps: TrapEntity[] = [];
  const doors: DoorEntity[] = [];
  const spawnX = 72;
  let spawnY = GROUND_Y - PLAYER_H;
  const themeAccent = PLAYFIELD_SHADES[(n - 1) % PLAYFIELD_SHADES.length];

  switch (n) {
    // -------------------- EASY (1–10): 1–3 tries, big laughs --------------------

    case 1: {
      // Classic gentle intro: wide golden run, one slow surprise sliding pit near the door
      platforms.push(solid('l', 0, GROUND_Y, 545));
      platforms.push(solid('r', 605, GROUND_Y, WORLD_W - 605));
      traps.push(makeTrap('pit1', 'pit_slide_right', 545, GROUND_Y, 60, 150, {
        triggerX: 485,
        range: 86,
        speed: 215,
      }));
      doors.push(makeDoor(885, doorY));
      break;
    }

    case 2: {
      // Welcoming crumbling squares with generous delay and big safe rest island
      platforms.push(solid('l', 0, GROUND_Y, 240));
      platforms.push(solid('mid', 455, GROUND_Y - 6, 145, WORLD_H - (GROUND_Y - 6)));
      platforms.push(solid('r', 760, GROUND_Y - 8, WORLD_W - 760));
      traps.push(...crumbleRow('ca', 268, GROUND_Y - 4, 6, 30, 0.56));
      traps.push(...crumbleRow('cb', 622, GROUND_Y - 6, 4, 31, 0.56));
      doors.push(makeDoor(885, GROUND_Y - 8 - 42));
      break;
    }

    case 3: {
      // FUNNY INTRO: Backwards Day! Pressing RIGHT walks LEFT — zero hints, pure laughter!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('rev', 'reverse_controls', 295, 120, 340, GROUND_Y - 120));
      // Looks scary right in front of the door, politely ducks out of the way!
      traps.push(makeTrap('ds', 'safe_decoy_spike', 745, GROUND_Y - 22, 46, 22, { triggerRadius: 88 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 4: {
      // Opposite psychology: the "scary gap" becomes a solid bridge; scary spikes duck away!
      platforms.push(solid('l', 0, GROUND_Y, 255));
      platforms.push(solid('m', 445, GROUND_Y - 12, 235, WORLD_H - (GROUND_Y - 12)));
      platforms.push(solid('r', 740, GROUND_Y, WORLD_W - 740));
      traps.push(makeTrap('il1', 'illusion_bridge', 255, GROUND_Y, 190, 18, { triggerX: 210 }));
      traps.push(makeTrap('ds1', 'safe_decoy_spike', 540, GROUND_Y - 12 - 22, 46, 22, { triggerRadius: 85 }));
      traps.push(makeTrap('pit', 'pit_drop_block', 680, GROUND_Y, 60, 150, { triggerX: 640, delay: 0.34 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 5: {
      // Playful shy exit door: hops onto a low ledge right as you walk up!
      platforms.push(solid('l', 0, GROUND_Y, 260));
      platforms.push(solid('p1', 310, GROUND_Y - 24, 130, 22));
      platforms.push(solid('p2', 480, GROUND_Y - 38, 130, 22));
      platforms.push(solid('p3', 655, GROUND_Y - 20, 110, 22));
      platforms.push(solid('r', 790, GROUND_Y, WORLD_W - 790));
      platforms.push(solid('ledge', 830, GROUND_Y - 46, 130, 18));
      traps.push(makeTrap('dh', 'door_jump_up', 0, 0, 1, 1, {
        triggerX: 790,
        targetY: GROUND_Y - 46 - 42,
        speed: 255,
        linkedDoorIndex: 0,
      }));
      doors.push(makeDoor(885, doorY));
      break;
    }

    case 6: {
      // Relaxed staircase droppers: wide spacing, slow cheerful rhythm
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      for (let i = 0; i < 3; i++) {
        const bx = 240 + i * 195;
        platforms.push(solid(`st${i}a`, bx, GROUND_Y - 18, 30, 18));
        platforms.push(solid(`st${i}b`, bx + 30, GROUND_Y - 34, 30, 34));
        traps.push(makeTrap(`drop${i}`, 'falling_dropper', bx + 12, GROUND_Y - 140, 8, 8, {
          duration: 3.2,
          phase: i * 0.65,
        }));
      }
      doors.push(makeDoor(900, doorY));
      break;
    }

    case 7: {
      // Friendly moving bridge, harmless decoy spike, surprise invisible reverse zone, slow popup spike!
      platforms.push(solid('l', 0, GROUND_Y, 270));
      platforms.push(solid('m', 410, GROUND_Y, 295));
      platforms.push(solid('r', 755, GROUND_Y, WORLD_W - 755));
      traps.push(makeTrap('mp', 'moving_platform_h', 325, GROUND_Y - 6, 92, 16, { range: 36, speed: 0.98 }));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 485, GROUND_Y - 22, 42, 22, { triggerRadius: 82 }));
      traps.push(makeTrap('rev', 'reverse_controls', 545, 130, 165, GROUND_Y - 130));
      traps.push(makeTrap('sp', 'spike_popup', 795, GROUND_Y, 28, 20, { triggerX: 725, speed: 200 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 8: {
      // Fake vs Real! First two scary spikes retreat politely; only the third pops up slowly!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('ds1', 'safe_decoy_spike', 290, GROUND_Y - 22, 42, 22, { triggerRadius: 90 }));
      traps.push(makeTrap('ds2', 'safe_decoy_spike', 490, GROUND_Y - 22, 42, 22, { triggerRadius: 90 }));
      traps.push(makeTrap('rs', 'spike_popup', 690, GROUND_Y, 30, 20, { triggerX: 595, speed: 210 }));
      traps.push(makeTrap('ds3', 'safe_decoy_spike', 810, GROUND_Y - 22, 40, 22, { triggerRadius: 85 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 9: {
      // Friendly bouncy low-gravity hop + playful door slides gently right!
      platforms.push(solid('l', 0, GROUND_Y, 250));
      platforms.push(solid('w1', 355, GROUND_Y - 62, 38, 250));
      platforms.push(solid('m', 455, GROUND_Y - 12, 240, 180));
      platforms.push(solid('r', 740, GROUND_Y, WORLD_W - 740));
      traps.push(makeTrap('lg', 'low_gravity_zone', 175, 55, 565, GROUND_Y - 55));
      traps.push(makeTrap('bp', 'bounce_pad', 185, GROUND_Y - 12, 52, 12));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 555, GROUND_Y - 12 - 22, 42, 22, { triggerRadius: 82 }));
      traps.push(makeTrap('run', 'door_run_away', 0, 0, 1, 1, {
        triggerX: 815,
        targetX: 938,
        speed: 215,
        linkedDoorIndex: 0,
      }));
      doors.push(makeDoor(850, doorY));
      break;
    }

    case 10: {
      // BOSS 1 (Fun Finale): Opposite Showcase — Illusion Bridge, Fake Spikes, Surprise Reverse, Shy Door!
      platforms.push(solid('l', 0, GROUND_Y, 210));
      platforms.push(solid('m1', 310, GROUND_Y, 195));
      platforms.push(solid('m2', 560, GROUND_Y - 16, 185, 180));
      platforms.push(solid('r', 795, GROUND_Y, WORLD_W - 795));
      traps.push(makeTrap('il1', 'illusion_bridge', 210, GROUND_Y, 100, 18, { triggerX: 165 }));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 390, GROUND_Y - 22, 42, 22, { triggerRadius: 85 }));
      traps.push(makeTrap('rev', 'reverse_controls', 475, 130, 175, GROUND_Y - 130));
      traps.push(makeTrap('sp', 'spike_popup', 640, GROUND_Y - 16, 28, 20, { triggerX: 575, speed: 215 }));
      traps.push(makeTrap('il2', 'illusion_bridge', 745, GROUND_Y, 50, 18, { triggerX: 705 }));
      traps.push(makeTrap('run', 'door_run_away', 0, 0, 1, 1, {
        triggerX: 830,
        targetX: 938,
        speed: 225,
        linkedDoorIndex: 0,
      }));
      doors.push(makeDoor(860, doorY));
      break;
    }

    // -------------------- MEDIUM (11–25): 3–6 tries, funny clever puzzles --------------------

    case 11: {
      // Wrong Door Prank! Door on the right is a fake; bounce up to the real door on the left!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      platforms.push(solid('hi1', 360, GROUND_Y - 56, 135, 18));
      platforms.push(solid('hi2', 115, GROUND_Y - 104, 170, 18));
      traps.push(makeTrap('fk', 'fake_exit_door', 885, doorY, 30, 42, { triggerRadius: 68 }));
      traps.push(makeTrap('bp', 'bounce_pad', 540, GROUND_Y - 12, 48, 12));
      traps.push(makeTrap('saw', 'saw_horizontal', 695, GROUND_Y - 30, 26, 26, { range: 65, speed: 1.45 }));
      doors.push(makeDoor(180, GROUND_Y - 104 - 42));
      break;
    }

    case 12: {
      // FIXED & FUN! Conveyor Comedy:
      // - Gentle conveyors (95 forward, 75 backward vs player speed 236!)
      // - Ceiling slabs STOP at targetY=148 (bottom=258), leaving 46px clearance over GROUND_Y=304
      //   so you can ALWAYS walk right underneath — never blocked!
      // - Cheeky reverse_controls strip makes the second conveyor feel hilariously backwards!
      platforms.push(solid('l', 0, GROUND_Y, 175));
      platforms.push(solid('under', 175, GROUND_Y + 18, 635, 132));
      platforms.push(solid('r', 810, GROUND_Y, WORLD_W - 810));
      traps.push(makeTrap('cv1', 'conveyor_right', 175, GROUND_Y, 315, 18, { speed: 95 }));
      traps.push(makeTrap('cv2', 'conveyor_left', 490, GROUND_Y, 320, 18, { speed: 75 }));
      traps.push(makeTrap('cd1', 'ceil_drop_slab', 300, -100, 82, 110, { triggerX: 235, targetY: 148, speed: 320 }));
      traps.push(makeTrap('cd2', 'ceil_drop_slab', 585, -100, 82, 110, { triggerX: 520, targetY: 148, speed: 320 }));
      traps.push(makeTrap('rev', 'reverse_controls', 525, 130, 175, GROUND_Y - 130));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 13: {
      // Smooth rhythmic pendulum hall (3 spaced saws instead of 4 frantic ones)
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('p1', 'saw_pendulum', 295, 92, 26, 26, { range: 168, speed: 1.35, phase: 0 }));
      traps.push(makeTrap('p2', 'saw_pendulum', 515, 92, 26, 26, { range: 168, speed: 1.45, phase: 1.8 }));
      traps.push(makeTrap('p3', 'saw_pendulum', 735, 92, 26, 26, { range: 168, speed: 1.5, phase: 3.4 }));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 620, GROUND_Y - 22, 36, 22, { triggerRadius: 72 }));
      doors.push(makeDoor(910, doorY));
      break;
    }

    case 14: {
      // Slow rear wall motivator + low hops + harmless decoy spike in the middle!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('back', 'wall_trap_back', -45, 0, 42, GROUND_Y, {
        triggerX: 160,
        targetX: 775,
        speed: 118,
        color: '#6E1806',
      }));
      traps.push(makeTrap('rw1', 'floor_rise_wall', 390, GROUND_Y + 4, 22, 46, { triggerX: 300, targetY: GROUND_Y - 40, speed: 290 }));
      traps.push(makeTrap('ds1', 'safe_decoy_spike', 540, GROUND_Y - 22, 42, 22, { triggerRadius: 78 }));
      traps.push(makeTrap('rw2', 'floor_rise_wall', 690, GROUND_Y + 4, 22, 46, { triggerX: 600, targetY: GROUND_Y - 40, speed: 290 }));
      doors.push(makeDoor(910, doorY));
      break;
    }

    case 15: {
      // Moon bounce arches with wide landings + sneaky backwards landing right before the door
      platforms.push(solid('l', 0, GROUND_Y, 185));
      platforms.push(solid('m1', 285, GROUND_Y - 46, 130, 18));
      platforms.push(solid('m2', 510, GROUND_Y - 64, 135, 18));
      platforms.push(solid('r', 745, GROUND_Y, WORLD_W - 745));
      traps.push(makeTrap('lg', 'low_gravity_zone', 175, 45, 580, 290));
      traps.push(makeTrap('cs1', 'spike_ceiling', 295, 36, 110, 20));
      traps.push(makeTrap('cs2', 'spike_ceiling', 520, 36, 110, 20));
      traps.push(makeTrap('rev', 'reverse_controls', 750, 130, 120, GROUND_Y - 130));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 16: {
      // Visual opposite: high "obvious" platforms are ghosts; scary empty bottom hides real roads!
      platforms.push(solid('l', 0, GROUND_Y, 175));
      platforms.push(solid('r', 820, GROUND_Y, WORLD_W - 820));
      traps.push(makeTrap('gh1', 'fake_platform_ghost', 225, GROUND_Y - 42, 78, 16));
      traps.push(makeTrap('ok1', 'illusion_bridge', 195, GROUND_Y + 4, 125, 18, { triggerX: 155 }));
      traps.push(makeTrap('ok2', 'blink_tile', 370, GROUND_Y - 10, 108, 18, { duration: 2.8 }));
      traps.push(makeTrap('gh2', 'fake_platform_ghost', 530, GROUND_Y - 48, 82, 16));
      traps.push(makeTrap('ok3', 'moving_platform_v', 535, GROUND_Y - 8, 86, 16, { range: 34, speed: 1.35 }));
      traps.push(makeTrap('ok4', 'crumble_delay', 680, GROUND_Y - 6, 92, 18, { delay: 0.45 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 17: {
      // Relaxed laser beat hall + slow saw
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      for (let i = 0; i < 4; i++) {
        traps.push(makeTrap(`ls${i}`, 'laser_pulse', 250 + i * 150, GROUND_Y - 92, 12, 92, {
          duration: 2.35,
          phase: i * 0.55,
        }));
      }
      traps.push(makeTrap('sh', 'saw_horizontal', 550, GROUND_Y - 26, 26, 26, { range: 62, speed: 1.4 }));
      doors.push(makeDoor(910, doorY));
      break;
    }

    case 18: {
      // SIGNATURE OPPOSITE WORLD! Press RIGHT to go LEFT, fake scary spikes + one real hop!
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      traps.push(makeTrap('rev', 'reverse_controls', 225, 100, 520, GROUND_Y - 100));
      traps.push(makeTrap('ds1', 'safe_decoy_spike', 350, GROUND_Y - 22, 42, 22, { triggerRadius: 78 }));
      traps.push(makeTrap('s2', 'spike_popup', 505, GROUND_Y, 32, 22, { triggerX: 250, speed: 260 }));
      traps.push(makeTrap('ds2', 'safe_decoy_spike', 645, GROUND_Y - 22, 42, 22, { triggerRadius: 78 }));
      traps.push(makeTrap('run', 'door_run_away', 0, 0, 1, 1, {
        triggerX: 820,
        targetX: 938,
        speed: 250,
        linkedDoorIndex: 0,
      }));
      doors.push(makeDoor(865, doorY));
      break;
    }

    case 19: {
      // Slow shrinking pads + wide twin crushers (60px safe gap!)
      platforms.push(solid('l', 0, GROUND_Y, 175));
      platforms.push(solid('m', 420, GROUND_Y, 170));
      platforms.push(solid('r', 820, GROUND_Y, WORLD_W - 820));
      traps.push(makeTrap('sh1', 'shrinking_platform', 235, GROUND_Y - 6, 112, 18, { speed: 36 }));
      traps.push(makeTrap('tc1', 'twin_crusher', 415, GROUND_Y - 64, 24, 64, { triggerX: 390, dir: 1, range: 36, speed: 112 }));
      traps.push(makeTrap('tc2', 'twin_crusher', 575, GROUND_Y - 64, 24, 64, { triggerX: 390, dir: -1, range: 36, speed: 112 }));
      traps.push(makeTrap('sh2', 'shrinking_platform', 655, GROUND_Y - 6, 112, 18, { speed: 38 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 20: {
      // BOSS 2 (Comedy Gold): Reach the door... POOF it teleports back to the start!
      platforms.push(solid('l', 0, GROUND_Y, 180));
      platforms.push(solid('mid', 460, GROUND_Y - 6, 90, WORLD_H - (GROUND_Y - 6)));
      platforms.push(solid('r', 815, GROUND_Y, WORLD_W - 815));
      traps.push(...crumbleRow('cra', 208, GROUND_Y - 4, 8, 29, 0.42));
      traps.push(...crumbleRow('crb', 578, GROUND_Y - 4, 8, 29, 0.42));
      traps.push(makeTrap('sw', 'door_swap_side', 0, 0, 1, 1, {
        triggerX: 795,
        targetX: 52,
        targetY: doorY,
        linkedDoorIndex: 0,
      }));
      traps.push(makeTrap('br', 'delayed_bridge', 180, GROUND_Y + 24, 635, 18, { triggerX: 795 }));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 475, GROUND_Y + 24 - 22, 42, 22, { triggerRadius: 85 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 21: {
      // Gravity flip tunnel with wide pads & funny decoy ceiling spike
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      platforms.push(solid('ceil', 190, 76, 615, 28));
      traps.push(makeTrap('gf1', 'gravity_flip_pad', 220, GROUND_Y - 14, 56, 14));
      traps.push(makeTrap('sp', 'spike_popup', 325, GROUND_Y, 345, 22, { triggerX: 195, speed: 240 }));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 820, GROUND_Y - 22, 42, 22, { triggerRadius: 78 }));
      traps.push(makeTrap('gf2', 'gravity_flip_pad', 715, 104, 56, 14));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 22: {
      // Smooth diagonal elevators & single rhythmic ceiling crusher
      platforms.push(solid('l', 0, GROUND_Y, 185));
      platforms.push(solid('m', 425, GROUND_Y - 30, 145, 190));
      platforms.push(solid('r', 815, GROUND_Y, WORLD_W - 815));
      traps.push(makeTrap('md1', 'moving_platform_diag', 265, GROUND_Y - 16, 84, 18, { range: 36, speed: 1.35 }));
      traps.push(makeTrap('cc', 'ceil_crusher', 468, 38, 56, 70, { range: 162, speed: 1.55 }));
      traps.push(makeTrap('md2', 'moving_platform_diag', 645, GROUND_Y - 16, 84, 18, { range: 36, speed: 1.35, phase: 1.6 }));
      doors.push(makeDoor(905, doorY));
      break;
    }

    case 23: {
      // Don't step back! Safe while running forward, spikes pop only if you retreat!
      platforms.push(solid('l', 0, GROUND_Y, 310));
      platforms.push(solid('m', 410, GROUND_Y, 225));
      platforms.push(solid('r', 725, GROUND_Y, WORLD_W - 725));
      traps.push(makeTrap('il', 'illusion_bridge', 310, GROUND_Y, 100, 18, { triggerX: 275 }));
      traps.push(makeTrap('rt', 'retreat_trap_spike', 475, GROUND_Y, 34, 22, { triggerX: 575, triggerXMax: 540, speed: 290 }));
      traps.push(makeTrap('il2', 'illusion_bridge', 635, GROUND_Y, 90, 18, { triggerX: 600 }));
      traps.push(makeTrap('sn', 'door_sink_trap', 0, 0, 1, 1, { triggerX: 830, targetY: GROUND_Y - 14, speed: 240, linkedDoorIndex: 0 }));
      traps.push(makeTrap('ds', 'safe_decoy_spike', 765, GROUND_Y - 22, 36, 22, { triggerRadius: 72 }));
      doors.push(makeDoor(895, doorY));
      break;
    }

    case 24: {
      // Opposite reflex corridor: alternating fake/real spikes + relaxed droppers
      platforms.push(solid('g', 0, GROUND_Y, WORLD_W));
      for (let i = 0; i < 3; i++) {
        const bx = 250 + i * 195;
        traps.push(makeTrap(`dr${i}`, 'falling_dropper', bx, GROUND_Y - 145, 8, 8, {
          duration: 2.35,
          phase: i * 0.45,
        }));
        traps.push(makeTrap(`sp${i}`, i % 2 === 0 ? 'safe_decoy_spike' : 'spike_popup', bx + 75, i % 2 === 0 ? GROUND_Y - 22 : GROUND_Y, 36, 22, {
          triggerX: bx - 15,
          triggerRadius: 78,
          speed: 265,
        }));
      }
      doors.push(makeDoor(910, doorY));
      break;
    }

    case 25: {
      // MEDIUM FINALE: The Thinker's Trick (smooth combo + reverse hop + leaping door)
      platforms.push(solid('l', 0, GROUND_Y, 175));
      platforms.push(solid('m', 425, GROUND_Y, 175));
      platforms.push(solid('r', 810, GROUND_Y, WORLD_W - 810));
      platforms.push(solid('dl', 845, GROUND_Y - 52, 125, 16));
      traps.push(makeTrap('sh', 'shrinking_platform', 215, GROUND_Y - 6, 98, 18, { speed: 40 }));
      traps.push(makeTrap('il', 'illusion_bridge', 320, GROUND_Y, 105, 18, { triggerX: 285 }));
      traps.push(makeTrap('cr', 'ceil_crusher', 485, 38, 54, 70, { range: 192, speed: 1.55 }));
      traps.push(makeTrap('rev', 'reverse_controls', 610, 120, 150, GROUND_Y - 120));
      traps.push(makeTrap('mp', 'moving_platform_diag', 665, GROUND_Y - 16, 86, 18, { range: 36, speed: 1.4 }));
      traps.push(makeTrap('dh', 'door_jump_up', 0, 0, 1, 1, { triggerX: 795, targetY: GROUND_Y - 52 - 42, speed: 320, linkedDoorIndex: 0 }));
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
 * Deterministic, uniquely shaped, smoothly capped procedural generator for Levels 26 -> Infinity.
 * Difficulty curve tuned so even late levels feel clever and fair (~7–12 tries max, NEVER impossible):
 *   - All ceiling slabs leave >= 44px clear space under them after slamming down.
 *   - All twin crushers leave >= 52px center gap.
 *   - All conveyors stay <= 110 px/s (less than half player speed 236 px/s).
 *   - Funny opposite/reverse puzzles appear regularly across every tier!
 */
function buildProceduralLevel(n: number): LevelData {
  const rng = mulberry32(n * 2654435761 + 1013904223);
  const tier = getTierForLevel(n);
  const isBoss = n % 10 === 0;

  // Gentle, human-friendly difficulty scaling capped smoothly at 0.85
  const rawDiff = (Math.log10(Math.max(25, n)) - 1.35) * 0.52;
  const clampedDiff = Math.max(0.15, Math.min(0.85, rawDiff + (n > 80 ? 0.1 : 0)));
  const spdScale = 0.92 + clampedDiff * 0.45; // Smooth range: ~0.99x to ~1.30x

  const platforms: PlatformEntity[] = [];
  const traps: TrapEntity[] = [];
  const doors: DoorEntity[] = [];
  const themeAccent = PLAYFIELD_SHADES[(n * 3) % PLAYFIELD_SHADES.length];

  const startElevOffset = Math.floor(rng() * 3) * -16; // 0, -16, -32
  const startY = GROUND_Y + startElevOffset;
  const spawnX = 62;
  const spawnY = startY - PLAYER_H;

  platforms.push(solid('start', 0, startY, 155));

  let cursorX = 155;
  const endSafeX = 830;
  let chunkIdx = 0;
  let curY = startY;

  const minChunk = 115;
  const maxChunkSpan = 48;

  while (cursorX < endSafeX - 75) {
    chunkIdx++;
    const remaining = endSafeX - cursorX;
    const chunkW = Math.min(remaining, Math.floor(minChunk + rng() * maxChunkSpan));
    const archetype = Math.floor(rng() * 19);
    const idPrefix = `p${chunkIdx}`;

    // Keep elevation steps strictly comfortable (<= 22px per chunk)
    const nextShift = rng() > 0.65 ? (rng() > 0.5 ? -20 : 20) : 0;
    const nextY = Math.max(GROUND_Y - 56, Math.min(GROUND_Y + 20, curY + nextShift));

    switch (archetype) {
      case 0: {
        // Forgiving crumble dot bridge
        const dotCount = Math.max(3, Math.floor((chunkW - 20) / 28));
        traps.push(
          ...crumbleRow(
            idPrefix,
            cursorX + 14,
            curY - 4,
            dotCount,
            28,
            Math.max(0.24, 0.42 - clampedDiff * 0.16)
          )
        );
        break;
      }

      case 1: {
        // Solid chunk with fair popup spike (or decoy spike!)
        platforms.push(solid(idPrefix, cursorX + 24, nextY, Math.max(72, chunkW - 24)));
        const spikeType = rng() > 0.5 ? 'spike_popup' : 'spike_on_jump';
        traps.push(
          makeTrap(`${idPrefix}_sp`, spikeType, cursorX + Math.floor(chunkW * 0.52), nextY, 32, 22, {
            triggerX: cursorX + 8,
            triggerXMax: cursorX + chunkW + 10,
            speed: 255 * spdScale,
          })
        );
        curY = nextY;
        break;
      }

      case 2: {
        // Sliding trap pit floor
        const pitW = Math.min(68, chunkW - 24);
        traps.push(
          makeTrap(
            `${idPrefix}_sl`,
            rng() > 0.5 ? 'pit_slide_right' : 'pit_slide_left',
            cursorX,
            curY,
            pitW,
            160,
            {
              triggerX: cursorX - 42,
              range: 88,
              speed: 240 * spdScale,
            }
          )
        );
        if (chunkW > pitW) {
          platforms.push(solid(`${idPrefix}_ext`, cursorX + pitW, nextY, chunkW - pitW));
          curY = nextY;
        }
        break;
      }

      case 3: {
        // Generous moving platform
        const isV = rng() > 0.5;
        if (isV) {
          traps.push(
            makeTrap(`${idPrefix}_mv`, 'moving_platform_v', cursorX + Math.floor(chunkW * 0.2), curY - 16, 78, 18, {
              range: 32,
              speed: (1.25 + rng() * 0.35) * spdScale,
            })
          );
        } else {
          traps.push(
            makeTrap(`${idPrefix}_mh`, 'moving_platform_h', cursorX + Math.floor(chunkW * 0.25), curY - 6, 80, 18, {
              range: Math.max(20, Math.min(34, chunkW * 0.18)),
              speed: (1.2 + rng() * 0.35) * spdScale,
            })
          );
        }
        break;
      }

      case 4: {
        // Readable saw blade patrol
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(
          makeTrap(
            `${idPrefix}_saw`,
            rng() > 0.4 ? 'saw_horizontal' : 'saw_vertical',
            cursorX + chunkW * 0.5 - 13,
            nextY - 30,
            26,
            26,
            {
              range: Math.min(44, chunkW * 0.26),
              speed: (1.35 + rng() * 0.45) * spdScale,
            }
          )
        );
        curY = nextY;
        break;
      }

      case 5: {
        // Staircase dropper with readable rhythm
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        platforms.push(solid(`${idPrefix}_st`, cursorX + chunkW * 0.38, nextY - 24, 28, 24));
        traps.push(
          makeTrap(`${idPrefix}_dr`, 'falling_dropper', cursorX + chunkW * 0.45, nextY - 140, 8, 8, {
            duration: Math.max(1.75, 2.75 - clampedDiff * 0.7),
            phase: rng() * 1.4,
          })
        );
        curY = nextY;
        break;
      }

      case 6: {
        // Wide shrinking safe pad (easy to jump across!)
        const padW = Math.min(chunkW - 24, Math.max(88, Math.floor(chunkW * 0.72)));
        traps.push(
          makeTrap(`${idPrefix}_sh`, 'shrinking_platform', cursorX + Math.floor((chunkW - padW) * 0.5), curY - 4, padW, 18, {
            speed: Math.min(54, 34 * spdScale),
          })
        );
        break;
      }

      case 7: {
        // Gentle conveyor belt + rhythmic laser
        platforms.push(solid(`${idPrefix}_base`, cursorX, curY + 18, chunkW, 160));
        traps.push(
          makeTrap(`${idPrefix}_cv`, rng() > 0.5 ? 'conveyor_left' : 'conveyor_right', cursorX, curY, chunkW, 18, {
            speed: Math.min(108, 76 * spdScale),
          })
        );
        traps.push(
          makeTrap(`${idPrefix}_ls`, 'laser_pulse', cursorX + chunkW * 0.5, curY - 88, 12, 88, {
            duration: Math.max(1.7, 2.45 - clampedDiff * 0.5),
            phase: rng(),
          })
        );
        break;
      }

      case 8: {
        // Blink tile lane with generous solid window
        const tileW = Math.min(chunkW - 24, Math.max(86, Math.floor(chunkW * 0.7)));
        traps.push(
          makeTrap(`${idPrefix}_bl`, 'blink_tile', cursorX + Math.floor((chunkW - tileW) * 0.5), curY - 6, tileW, 18, {
            duration: Math.max(1.95, 2.75 - clampedDiff * 0.5),
            phase: rng(),
          })
        );
        break;
      }

      case 9: {
        // Rhythmic ceiling crusher over solid floor
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(
          makeTrap(`${idPrefix}_cr`, 'ceil_crusher', cursorX + chunkW * 0.5 - 26, 36, 52, 68, {
            range: Math.max(140, nextY - 104),
            speed: Math.min(1.95, (1.35 + rng() * 0.35) * spdScale),
          })
        );
        curY = nextY;
        break;
      }

      case 10: {
        // Bounce pad over comfortably sized wall (66px vs 114px bounce height!)
        platforms.push(solid(idPrefix, cursorX, curY, chunkW));
        traps.push(makeTrap(`${idPrefix}_bp`, 'bounce_pad', cursorX + 16, curY - 12, 46, 12));
        platforms.push(solid(`${idPrefix}_wl`, cursorX + Math.min(chunkW - 28, 76), curY - 66, 24, 66));
        break;
      }

      case 11: {
        // Fake safe falling floor with forgiving delay
        const floorW = Math.max(78, chunkW - 32);
        traps.push(
          makeTrap(`${idPrefix}_ff`, 'fake_safe_floor', cursorX + Math.floor((chunkW - floorW) * 0.5), curY, floorW, 160, {
            delay: Math.max(0.18, 0.32 - clampedDiff * 0.1),
          })
        );
        break;
      }

      case 12: {
        // Surprise floor rise wall (comfortable jump height <= 46px)
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(
          makeTrap(`${idPrefix}_rw`, 'floor_rise_wall', cursorX + chunkW * 0.55, nextY + 4, 22, 54, {
            triggerX: cursorX + 8,
            targetY: nextY - 46,
            speed: 280 * spdScale,
          })
        );
        curY = nextY;
        break;
      }

      case 13: {
        // Readable pendulum blade
        platforms.push(solid(idPrefix, cursorX + 18, nextY, Math.max(72, chunkW - 18)));
        traps.push(
          makeTrap(`${idPrefix}_pn`, 'saw_pendulum', cursorX + chunkW * 0.5, 86, 26, 26, {
            range: Math.max(145, nextY - 110),
            speed: Math.min(1.85, (1.3 + rng() * 0.35) * spdScale),
            phase: rng() * Math.PI,
          })
        );
        curY = nextY;
        break;
      }

      case 14: {
        // MIND TRICK: Illusion safe bridge disguised as empty pit!
        traps.push(
          makeTrap(`${idPrefix}_il`, 'illusion_bridge', cursorX + 6, curY, Math.max(76, chunkW - 12), 18, {
            triggerX: cursorX - 36,
          })
        );
        if (clampedDiff > 0.55) {
          traps.push(
            makeTrap(`${idPrefix}_sp`, 'spike_on_jump', cursorX + chunkW * 0.5, curY, 28, 22, {
              triggerX: cursorX,
              triggerXMax: cursorX + chunkW,
              speed: 265 * spdScale,
            })
          );
        }
        break;
      }

      case 15: {
        // MIND TRICK: Scary safe decoy spikes + cheeky real popup spike after!
        platforms.push(solid(idPrefix, cursorX, nextY, chunkW));
        traps.push(
          makeTrap(`${idPrefix}_ds`, 'safe_decoy_spike', cursorX + 20, nextY - 22, 42, 22, {
            triggerRadius: 76,
          })
        );
        if (chunkW > 110) {
          traps.push(
            makeTrap(`${idPrefix}_rs`, 'spike_popup', cursorX + chunkW - 36, nextY, 28, 22, {
              triggerX: cursorX + 40,
              speed: 280 * spdScale,
            })
          );
        }
        curY = nextY;
        break;
      }

      case 16: {
        // MIND TRICK: Phase-shift platform (wide & forgiving)
        const psW = Math.min(chunkW - 26, Math.max(84, Math.floor(chunkW * 0.68)));
        traps.push(
          makeTrap(`${idPrefix}_ps`, 'phase_shift_platform', cursorX + Math.floor((chunkW - psW) * 0.5), curY - 4, psW, 18, {
            range: rng() > 0.5 ? 72 : -72,
            speed: 260 * spdScale,
          })
        );
        break;
      }

      case 17: {
        // Twin crushers with GUARANTEED >= 56px safe center gap!
        platforms.push(solid(idPrefix, cursorX, curY, chunkW));
        if (chunkW >= 104) {
          const maxCrusherRange = Math.max(0, (chunkW - 44 - 56) * 0.45);
          traps.push(
            makeTrap(`${idPrefix}_t1`, 'twin_crusher', cursorX, curY - 64, 22, 64, {
              triggerX: cursorX - 18,
              dir: 1,
              range: maxCrusherRange,
              speed: Math.min(138, 108 * spdScale),
            })
          );
          traps.push(
            makeTrap(`${idPrefix}_t2`, 'twin_crusher', cursorX + chunkW - 22, curY - 64, 22, 64, {
              triggerX: cursorX - 18,
              dir: -1,
              range: maxCrusherRange,
              speed: Math.min(138, 108 * spdScale),
            })
          );
        }
        break;
      }

      default: {
        // Dropping ceiling slab — ALWAYS leaves 44px clear space above curY so NEVER blocked!
        platforms.push(solid(idPrefix, cursorX, curY, chunkW));
        const slabH = 100;
        traps.push(
          makeTrap(`${idPrefix}_cd`, 'ceil_drop_slab', cursorX + chunkW * 0.25, -95, Math.min(72, chunkW * 0.48), slabH, {
            triggerX: cursorX - 28,
            targetY: curY - slabH - 44,
            speed: Math.min(360, 290 * spdScale),
          })
        );
        break;
      }
    }

    cursorX += chunkW;
  }

  // Safe final pad leading to exit door
  const endY = Math.max(GROUND_Y - 40, Math.min(GROUND_Y + 20, curY));
  platforms.push(solid('end', endSafeX, endY, WORLD_W - endSafeX));

  const doorBaseX = 895;
  const doorBaseY = endY - 42;
  doors.push(makeDoor(doorBaseX, doorBaseY));

  // Playful exit door pranks
  const prankRoll = rng();
  if (isBoss || prankRoll > 0.48) {
    if (prankRoll > 0.78) {
      platforms.push(solid('end_ledge', 855, endY - 52, 118, 16));
      traps.push(
        makeTrap('door_prank', 'door_jump_up', 0, 0, 1, 1, {
          triggerX: 820,
          targetY: endY - 52 - 42,
          speed: 320,
          linkedDoorIndex: 0,
        })
      );
    } else if (prankRoll > 0.63) {
      traps.push(
        makeTrap('door_prank', 'door_sink_trap', 0, 0, 1, 1, {
          triggerX: 825,
          targetY: endY - 14,
          speed: 240,
          linkedDoorIndex: 0,
        })
      );
    } else {
      traps.push(
        makeTrap('door_prank', 'door_run_away', 0, 0, 1, 1, {
          triggerX: 820,
          targetX: 942,
          speed: 270,
          linkedDoorIndex: 0,
        })
      );
    }
  }

  // Funny opposite reverse-control or low-gravity zones appear often on Level 26+!
  if (rng() > 0.5) {
    const isReverse = rng() > 0.38;
    traps.push(
      makeTrap('mod_zone', isReverse ? 'reverse_controls' : 'low_gravity_zone', 270 + Math.floor(rng() * 190), 95, 220, 215)
    );
  }

  // Friendly chasing rear wall on Boss & very late levels (always slower than player 236 px/s!)
  if ((n >= 50 && isBoss) || (n >= 200 && rng() > 0.72)) {
    traps.push(
      makeTrap('boss_wall', 'wall_trap_back', -42, 0, 40, GROUND_Y + 40, {
        triggerX: 165,
        targetX: 770,
        speed: Math.min(162, 118 + clampedDiff * 48),
        color: '#6B1304',
      })
    );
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
