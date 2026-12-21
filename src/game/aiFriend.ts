import { soundEngine } from './audio';
import {
  AIR_ACCEL,
  AIR_DECEL,
  approach,
  COYOTE_TIME,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_DECEL,
  JUMP_VELOCITY,
  LOW_GRAVITY,
  MAX_FALL_SPEED,
  MOVE_SPEED,
  WORLD_H,
  aabbOverlap,
  shrinkRect,
} from './physics';
import { createPlayer, spawnDeathBurst, spawnJumpDust } from './player';
import type { DoorEntity, LevelData, Particle, PlayerEntity, RemotePlayerState, TrapEntity } from './types';

export type AiMemeEventReason =
  | 'ai_die'
  | 'ai_win'
  | 'player_die'
  | 'player_win'
  | 'taunt'
  | 'reply';

export interface AiMemeReaction {
  memeId: string;
  senderName: string;
  reason: AiMemeEventReason;
}

const AI_NAMES = ['RAFI (AI)', 'ARIF (AI)', 'SAMI (AI)', 'TANVIR (AI)'];

// Smart counter-meme map: when the player sends a meme, the AI thinks briefly
// and fires back a fitting, DIFFERENT counter-meme (never blindly spamming!).
const SMART_COUNTERS: Record<string, readonly string[]> = {
  ruko_zara:     ['jaldi_bol', 'itna_sukoon', 'samajh_rahe', 'maza_aayega'],
  gajab_bezzati: ['cheating', 'overacting', 'tak_se_wapas', 'ruko_zara'],
  khatam_tata:   ['tak_se_wapas', 'nani', 'ruko_zara', 'maza_aayega'],
  jaldi_bol:     ['ruko_zara', 'itna_sukoon', 'samajh_rahe', 'baat_sahi'],
  cheating:      ['samajh_rahe', 'hehe_boi', 'overacting', 'hasi_attack'],
  na_ho_payega:  ['ruko_zara', 'badhiya_guru', 'aa_gaye_swaad', 'nani'],
  overacting:    ['baat_sahi', 'gajab_bezzati', 'hehe_boi', 'nice'],
  depression:    ['itna_sukoon', 'aa_gaye_swaad', 'wheeze_laugh', 'hehe_boi'],
  badhiya_guru:  ['itna_sukoon', 'baat_sahi', 'nice', 'hehe_boi'],
  samajh_rahe:   ['nani', 'cheating', 'oh_no_laugh', 'overacting'],
  aa_gaye_swaad: ['cheating', 'ye_dukh', 'ruko_zara', 'gajab_bezzati'],
  maza_aayega:   ['ruko_zara', 'na_ho_payega', 'khatam_tata', 'tak_se_wapas'],
  tak_se_wapas:  ['nani', 'khatam_tata', 'gajab_bezzati', 'wheeze_laugh'],
  ye_dukh:       ['itna_sukoon', 'aa_gaye_swaad', 'hasi_attack', 'badhiya_guru'],
  itna_sukoon:   ['maza_aayega', 'ruko_zara', 'jaldi_bol', 'gajab_bezzati'],
  utha_le_deva:  ['aa_gaye_swaad', 'oh_no_laugh', 'khatam_tata', 'itna_sukoon'],
  pagal_hasi:    ['depression', 'overacting', 'ye_dukh', 'baat_sahi'],
  hasi_attack:   ['ye_dukh', 'depression', 'cheating', 'utha_le_deva'],
  wheeze_laugh:  ['gajab_bezzati', 'depression', 'overacting', 'nani'],
  oh_no_laugh:   ['tak_se_wapas', 'ruko_zara', 'utha_le_deva', 'ye_dukh'],
  hehe_boi:      ['nani', 'cheating', 'samajh_rahe', 'gajab_bezzati'],
  nice:          ['badhiya_guru', 'baat_sahi', 'itna_sukoon', 'hehe_boi'],
  nani:          ['samajh_rahe', 'hehe_boi', 'gajab_bezzati', 'maza_aayega'],
  baat_sahi:     ['badhiya_guru', 'nice', 'itna_sukoon', 'ruko_zara'],
};

const FALLBACK_COUNTERS = [
  'ruko_zara',
  'samajh_rahe',
  'baat_sahi',
  'badhiya_guru',
  'nani',
  'itna_sukoon',
  'maza_aayega',
] as const;

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class AiFriendBot {
  public readonly uid = 'ai_friend_local';
  public readonly displayName: string;
  public readonly color = '#1D4ED8';
  public player: PlayerEntity;

  private respawnTimer = 0;
  private jumpCooldown = 0;
  private decisionTimer = 0;
  private stumbleTimer = 0;
  private lastMemeAt = 0;
  private lastReplyId: string | null = null;
  private pendingReplyTimer = -1;
  private pendingReplyToMemeId: string | null = null;
  private skillBias = 0.72; // tuned per level so AI sometimes wins, sometimes fails like a real friend
  private activeMoveDir = 1;
  private deathsThisLevel = 0;
  private finishedFirst = false;

  constructor() {
    this.displayName = pickRandom(AI_NAMES);
    this.player = createPlayer(72, 278);
  }

  public resetForLevel(spawnX: number, spawnY: number) {
    this.player = createPlayer(spawnX - 8, spawnY);
    this.respawnTimer = 0;
    this.jumpCooldown = 0;
    this.decisionTimer = 0.15;
    this.stumbleTimer = 0;
    this.pendingReplyTimer = -1;
    this.pendingReplyToMemeId = null;
    this.activeMoveDir = 1;
    this.deathsThisLevel = 0;
    this.finishedFirst = false;
    // Randomly vary mood each level: sometimes locked-in (~0.88), sometimes goofy (~0.45)!
    this.skillBias = 0.48 + Math.random() * 0.42;
  }

  public getDeaths(): number {
    return this.deathsThisLevel;
  }

  public isFinished(): boolean {
    return this.player.state === 'win';
  }

  public didFinishFirst(): boolean {
    return this.finishedFirst;
  }

  /**
   * Queue a thoughtful counter-meme reply ONLY after the human player sends one.
   * Respects cooldown and waits ~2–3.4s so it feels natural and never spammy.
   */
  public scheduleReply(playerMemeId?: string) {
    const nowMs = Date.now();
    if (nowMs - this.lastMemeAt < 4500) return;
    // Small chance (~15%) the AI just chills silently instead of answering every single time
    if (this.lastReplyId !== null && Math.random() < 0.15) return;
    this.pendingReplyToMemeId = playerMemeId ?? null;
    this.pendingReplyTimer = 2.0 + Math.random() * 1.4;
  }

  private sendSmartReply(
    nowMs: number,
    onMeme: (reaction: AiMemeReaction) => void
  ) {
    if (nowMs - this.lastMemeAt < 5000) return;
    const playerId = this.pendingReplyToMemeId;
    this.pendingReplyToMemeId = null;
    const rawPool = (playerId && SMART_COUNTERS[playerId]) || FALLBACK_COUNTERS;
    const filtered = rawPool.filter((id) => id !== playerId && id !== this.lastReplyId);
    const chosen = pickRandom(filtered.length > 0 ? filtered : rawPool);
    this.lastReplyId = chosen;
    this.lastMemeAt = nowMs;
    onMeme({
      memeId: chosen,
      senderName: this.displayName,
      reason: 'reply',
    });
  }

  public toRemoteState(): RemotePlayerState & { renderX: number; renderY: number } {
    return {
      uid: this.uid,
      displayName: this.displayName,
      color: this.color,
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      facing: this.player.facing,
      state: this.player.state,
      gravityDir: this.player.gravityDir,
      finished: this.player.state === 'win',
      deaths: this.deathsThisLevel,
      renderX: this.player.x,
      renderY: this.player.y,
    };
  }

  public update(
    dt: number,
    level: LevelData,
    solids: Array<{ id: string; x: number; y: number; w: number; h: number; isTrap: boolean }>,
    humanPlayer: PlayerEntity,
    onSpawnParticles: (arr: Particle[]) => void,
    onMeme: (reaction: AiMemeReaction) => void,
    onAiFinishedFirst: () => void
  ) {
    const p = this.player;
    const nowMs = Date.now();
    p.animTime += dt;
    p.squashX = approach(p.squashX, 1, dt * 3.8);
    p.squashY = approach(p.squashY, 1, dt * 3.8);

    // Handle queued thoughtful counter-meme ONLY after the human player sent one
    if (this.pendingReplyTimer >= 0) {
      this.pendingReplyTimer -= dt;
      if (this.pendingReplyTimer <= 0) {
        this.pendingReplyTimer = -1;
        this.sendSmartReply(nowMs, onMeme);
      }
    }

    // Dead state: wait briefly, then respawn at level start without resetting the human!
    if (p.state === 'dead') {
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0) {
        this.player = createPlayer(Math.max(24, level.spawnX - 8), level.spawnY);
        this.jumpCooldown = 0.25;
        this.stumbleTimer = 0;
        this.activeMoveDir = 1;
      }
      return;
    }

    // Waiting happily at exit door
    if (p.state === 'win') {
      p.winTimer += dt;
      return;
    }

    // Check active zone effects (reverse controls / low gravity)
    p.lowGravity = false;
    p.reverseControls = false;
    for (const t of level.traps) {
      if (t.type === 'low_gravity_zone' && aabbOverlap(p, t)) {
        p.lowGravity = true;
      } else if (t.type === 'reverse_controls' && aabbOverlap(p, t)) {
        p.reverseControls = true;
      } else if (t.type === 'bounce_pad' || t.type === 'super_bounce_trap') {
        if (
          aabbOverlap({ x: p.x + 2, y: p.y + p.h - 4, w: p.w - 4, h: 10 }, t) &&
          p.vy >= -40
        ) {
          p.vy = (t.type === 'super_bounce_trap' ? -670 : -590) * p.gravityDir;
          p.onGround = false;
          p.squashX = 0.72;
          p.squashY = 1.32;
        }
      } else if (t.type === 'gravity_flip_pad' && aabbOverlap(p, t) && Math.abs(p.vy) < 400) {
        if (t.triggerTimer <= 0) {
          p.gravityDir = p.gravityDir === 1 ? -1 : 1;
        }
      }
    }

    const activeDoor: DoorEntity | undefined = level.doors.find((d) => d.active && !d.isFake) ?? level.doors[0];
    const targetX = activeDoor ? activeDoor.x + activeDoor.w * 0.5 : level.width - 80;
    const desiredDir = targetX >= p.x + p.w * 0.5 ? 1 : -1;

    // Human-like decision tick
    this.decisionTimer -= dt;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    if (this.stumbleTimer > 0) {
      this.stumbleTimer -= dt;
    }

    let wantsJump = false;

    if (this.decisionTimer <= 0) {
      this.decisionTimer = 0.08 + Math.random() * 0.08;

      // Occasional playful hesitation or wrong step (makes bot feel genuinely human!)
      if (this.stumbleTimer <= 0 && Math.random() > this.skillBias * 0.992 && Math.random() < 0.09) {
        this.stumbleTimer = 0.28 + Math.random() * 0.35;
        this.activeMoveDir = Math.random() < 0.4 ? -desiredDir : 0;
      } else if (this.stumbleTimer <= 0) {
        this.activeMoveDir = desiredDir;
      }
    }

    // Look ahead for gaps, walls, and visible hazards
    const footY = p.y + p.h;
    const probeX = desiredDir > 0 ? p.x + p.w + 14 : p.x - 14;
    const nearProbeX = desiredDir > 0 ? p.x + p.w + 4 : p.x - 4;
    const hasFloorAhead = solids.some(
      (s) => probeX >= s.x && probeX <= s.x + s.w && s.y >= footY - 8 && s.y <= footY + 26
    );
    const hasWallAhead = solids.some(
      (s) => nearProbeX >= s.x && nearProbeX <= s.x + s.w && s.y < footY - 6 && s.y + s.h > p.y + 4
    );

    const hazardAhead = level.traps.some((t: TrapEntity) => {
      if (!t.visible) return false;
      const isDanger =
        t.lethal ||
        t.type === 'spike_popup' ||
        t.type === 'spike_wave' ||
        t.type === 'safe_decoy_spike' ||
        t.type === 'saw_horizontal' ||
        t.type === 'saw_vertical' ||
        t.type === 'saw_pendulum';
      if (!isDanger) return false;
      const tcx = t.x + t.w * 0.5;
      const dx = (tcx - (p.x + p.w * 0.5)) * desiredDir;
      const dy = Math.abs(t.y + t.h * 0.5 - (p.y + p.h * 0.5));
      return dx > 6 && dx < 54 && dy < 44;
    });

    if (p.onGround && this.jumpCooldown <= 0 && this.stumbleTimer <= 0) {
      if (!hasFloorAhead || hasWallAhead || hazardAhead) {
        // Imperfect human reaction: occasionally mistime/skip a jump so AI doesn't always win!
        if (Math.random() < this.skillBias + 0.14) {
          wantsJump = true;
        } else {
          this.stumbleTimer = 0.22;
        }
      } else if (activeDoor && activeDoor.y + activeDoor.h < p.y + 6 && Math.abs(targetX - p.x) < 120) {
        wantsJump = true;
      }
    }

    // Apply slightly slower human-ish pace when stumbling, competitive pace otherwise
    let moveDir = this.activeMoveDir;
    if (p.reverseControls && Math.random() < 0.72) {
      // Gets confused momentarily in reverse zones just like a real friend!
      moveDir = -moveDir;
    }

    const paceFactor = Math.min(1.02, 0.86 + this.skillBias * 0.16);
    if (moveDir !== 0) {
      p.facing = moveDir > 0 ? 1 : -1;
      const accel = p.onGround ? GROUND_ACCEL : AIR_ACCEL;
      p.vx = approach(p.vx, moveDir * MOVE_SPEED * paceFactor, accel * dt);
    } else {
      const decel = p.onGround ? GROUND_DECEL : AIR_DECEL;
      p.vx = approach(p.vx, 0, decel * dt);
    }

    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    if (wantsJump && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY * p.gravityDir;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.24;
      this.jumpCooldown = 0.26;
      onSpawnParticles(spawnJumpDust(p.x + p.w * 0.5, p.gravityDir === 1 ? p.y + p.h : p.y, '#93C5FD'));
    }

    const g = p.lowGravity ? LOW_GRAVITY : GRAVITY;
    p.vy = approach(p.vy, MAX_FALL_SPEED * p.gravityDir, g * dt);

    // Horizontal sweep
    p.x += p.vx * dt;
    if (p.x < 0) {
      p.x = 0;
      p.vx = 0;
    } else if (p.x + p.w > level.width) {
      p.x = level.width - p.w;
      p.vx = 0;
    }
    for (const s of solids) {
      if (aabbOverlap(p, s)) {
        if (p.vx > 0) {
          p.x = s.x - p.w;
          p.vx = 0;
        } else if (p.vx < 0) {
          p.x = s.x + s.w;
          p.vx = 0;
        }
      }
    }

    // Vertical sweep
    p.onGround = false;
    p.y += p.vy * dt;
    for (const s of solids) {
      if (aabbOverlap(p, s)) {
        if (p.vy > 0) {
          p.y = s.y - p.h;
          if (p.gravityDir === 1) p.onGround = true;
          p.vy = 0;
        } else if (p.vy < 0) {
          p.y = s.y + s.h;
          if (p.gravityDir === -1) p.onGround = true;
          p.vy = 0;
        }
      }
    }

    // Conveyors affect AI too!
    for (const t of level.traps) {
      if ((t.type === 'conveyor_left' || t.type === 'conveyor_right') && p.onGround) {
        if (aabbOverlap({ x: p.x + 2, y: p.y + p.h - 2, w: p.w - 4, h: 6 }, t)) {
          const dir = t.type === 'conveyor_right' ? 1 : -1;
          p.x += dir * (t.speed ?? 95) * dt;
        }
      }
    }

    // Hazard collision check for AI
    const px = p.x + p.w * 0.5;
    const py = p.y + p.h * 0.5;
    for (const t of level.traps) {
      if (!t.lethal || !t.visible) continue;
      if (t.type.startsWith('saw')) {
        const r = Math.min(t.w, t.h) * 0.38;
        if (Math.hypot(px - (t.x + t.w * 0.5), py - (t.y + t.h * 0.5)) < r + 5) {
          this.killAi(nowMs, onSpawnParticles, onMeme);
          return;
        }
      } else if (aabbOverlap(shrinkRect(p, 2, 2), shrinkRect(t, 3, 3))) {
        this.killAi(nowMs, onSpawnParticles, onMeme);
        return;
      }
    }

    // Pit / ceiling death
    if (p.y > WORLD_H + 22 || p.y + p.h < -55) {
      this.killAi(nowMs, onSpawnParticles, onMeme);
      return;
    }

    // Animation state
    if (!p.onGround) {
      p.state = p.vy * p.gravityDir < 0 ? 'jump' : 'fall';
    } else if (Math.abs(p.vx) > 155) {
      p.state = 'run';
    } else if (Math.abs(p.vx) > 14) {
      p.state = 'walk';
    } else {
      p.state = 'idle';
    }

    // Exit door check
    for (const d of level.doors) {
      if (d.active && !d.isFake && aabbOverlap(shrinkRect(p, 2, 2), shrinkRect(d, 4, 2))) {
        p.state = 'win';
        p.winTimer = 0;
        p.vx = 0;
        p.vy = 0;
        if (humanPlayer.state !== 'win') {
          this.finishedFirst = true;
          soundEngine.doorOpen();
          onAiFinishedFirst();
        }
        break;
      }
    }
  }

  private killAi(
    _nowMs: number,
    onSpawnParticles: (arr: Particle[]) => void,
    _onMeme: (reaction: AiMemeReaction) => void
  ) {
    if (this.player.state === 'dead' || this.player.state === 'win') return;
    this.player.state = 'dead';
    this.deathsThisLevel += 1;
    this.respawnTimer = 1.15;
    onSpawnParticles(
      spawnDeathBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5)
    );
  }
}
