import { AiFriendBot, type AiMemeReaction } from './aiFriend';
import { soundEngine } from './audio';
import { generateLevel } from './levels';
import {
  AIR_ACCEL,
  AIR_DECEL,
  approach,
  COYOTE_TIME,
  GRAVITY,
  GROUND_ACCEL,
  GROUND_DECEL,
  JUMP_BUFFER_TIME,
  JUMP_VELOCITY,
  LOW_GRAVITY,
  MAX_FALL_SPEED,
  MOVE_SPEED,
  WORLD_H,
  WORLD_W,
  aabbOverlap,
  shrinkRect,
} from './physics';
import {
  createPlayer,
  drawPlayer,
  drawPlayerNameBadge,
  drawRemoteFriend,
  spawnDeathBurst,
  spawnJumpDust,
} from './player';
import { drawTraps, updateTraps } from './traps';
import type {
  DoorEntity,
  EngineSnapshot,
  InputState,
  LevelData,
  Particle,
  PlayerEntity,
  RemotePlayerState,
  TrapEntity,
} from './types';

export interface EngineCallbacks {
  onAttemptStart: (level: number, attempt: number, deathsThisLevel: number) => void;
  onPlayerDie: (level: number, deathsThisLevel: number) => void;
  onLevelComplete: (level: number, timeMs: number) => void;
  onSnapshot: (snap: EngineSnapshot) => void;
  onAiMeme?: (reaction: AiMemeReaction) => void;
  onAiRoundResult?: (winner: 'player' | 'ai', aiName: string) => void;
}

type TransitionPhase = 'none' | 'closing' | 'hold' | 'opening';

export class TrapGameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: EngineCallbacks;

  private rafId: number | null = null;
  private lastTime = 0;
  private accumulator = 0;
  private readonly fixedDt = 1 / 60;
  private elapsedTime = 0;
  private levelElapsedMs = 0;

  private level!: LevelData;
  private player!: PlayerEntity;
  private particles: Particle[] = [];

  private input: InputState = { left: false, right: false, jump: false, jumpJustPressed: false };
  private paused = false;
  private destroyed = false;

  private attempt = 1;
  private deathsThisLevel = 0;
  private shakeMag = 0;
  private fastTransition = false;
  private hapticsEnabled = true;

  // Optional multiplayer ghost friend overlay (does not affect single-player physics)
  private multiplayerMode = false;
  private localColor = '#0E0704';
  private localName = '';
  private remotePlayers = new Map<
    string,
    RemotePlayerState & { renderX: number; renderY: number }
  >();

  // Optional local AI Friend bot (no room code or internet required!)
  private aiFriendMode = false;
  private aiBot: AiFriendBot | null = null;
  private aiBubble: { text: string; timer: number } | null = null;

  // Signature devil teeth/eyes transition wipe matching the reference video
  private transPhase: TransitionPhase = 'none';
  private transProgress = 0;
  private transAction: 'respawn' | 'next' | 'load' | null = null;
  private transPendingLevel = 1;

  constructor(canvas: HTMLCanvasElement, initialLevel: number, callbacks: EngineCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;

    this.canvas.width = WORLD_W;
    this.canvas.height = WORLD_H;

    this.loadLevelImmediate(Math.max(1, initialLevel), false, 1, 0);
  }

  public setOptions(opts: { fastTransition: boolean; hapticsEnabled: boolean }) {
    this.fastTransition = opts.fastTransition;
    this.hapticsEnabled = opts.hapticsEnabled;
  }

  public setMultiplayerMode(enabled: boolean) {
    this.multiplayerMode = enabled;
    if (!enabled) {
      this.remotePlayers.clear();
      this.localColor = '#0E0704';
      this.localName = '';
    } else {
      this.aiFriendMode = false;
      this.aiBot = null;
      this.aiBubble = null;
    }
  }

  public setAiFriendMode(enabled: boolean) {
    this.aiFriendMode = enabled;
    if (enabled) {
      this.multiplayerMode = false;
      this.remotePlayers.clear();
      this.localColor = '#0E0704';
      if (!this.localName) this.localName = 'YOU';
      if (!this.aiBot) {
        this.aiBot = new AiFriendBot();
      }
      this.aiBot.resetForLevel(this.level.spawnX, this.level.spawnY);
      this.aiBubble = null;
    } else {
      this.aiBot = null;
      this.aiBubble = null;
    }
  }

  public getAiFriendName(): string {
    return this.aiBot?.displayName ?? 'RAFI (AI)';
  }

  public notifyPlayerSentMeme(memeId?: string) {
    if (this.aiFriendMode && this.aiBot) {
      this.aiBot.scheduleReply(memeId);
    }
  }

  public setAiBubble(text: string) {
    if (this.aiFriendMode) {
      this.aiBubble = { text, timer: 2.2 };
    }
  }

  public setPlayerColor(color: string) {
    this.localColor = color || '#0E0704';
  }

  public setPlayerName(name: string) {
    this.localName = name.trim();
  }

  public setRemotePlayers(players: RemotePlayerState[]) {
    const seen = new Set<string>();
    for (const rp of players) {
      seen.add(rp.uid);
      const prev = this.remotePlayers.get(rp.uid);
      if (prev) {
        const jumpDist = Math.hypot(rp.x - prev.renderX, rp.y - prev.renderY);
        this.remotePlayers.set(rp.uid, {
          ...rp,
          renderX: jumpDist > 180 ? rp.x : prev.renderX,
          renderY: jumpDist > 180 ? rp.y : prev.renderY,
        });
      } else {
        this.remotePlayers.set(rp.uid, {
          ...rp,
          renderX: rp.x,
          renderY: rp.y,
        });
      }
    }
    for (const uid of Array.from(this.remotePlayers.keys())) {
      if (!seen.has(uid)) {
        this.remotePlayers.delete(uid);
      }
    }
  }

  public getPlayerTelemetry() {
    return {
      x: this.player.x,
      y: this.player.y,
      vx: this.player.vx,
      vy: this.player.vy,
      facing: this.player.facing,
      state: this.player.state,
      gravityDir: this.player.gravityDir,
      deaths: this.deathsThisLevel,
      finished: this.player.state === 'win',
    };
  }

  public setPaused(paused: boolean) {
    this.paused = paused;
    if (paused) {
      this.clearInputs();
    } else {
      this.lastTime = performance.now();
    }
  }

  public clearInputs() {
    this.input.left = false;
    this.input.right = false;
    this.input.jump = false;
    this.input.jumpJustPressed = false;
  }

  public setInput(key: 'left' | 'right' | 'jump', pressed: boolean) {
    if (key === 'jump') {
      if (pressed && !this.input.jump) {
        this.input.jumpJustPressed = true;
      }
      this.input.jump = pressed;
    } else {
      this.input[key] = pressed;
    }
  }

  public start() {
    if (this.rafId !== null) return;
    this.lastTime = performance.now();
    const tick = (now: number) => {
      if (this.destroyed) return;
      const rawDt = Math.min(0.05, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;

      if (!this.paused) {
        this.accumulator += rawDt;
        while (this.accumulator >= this.fixedDt) {
          this.update(this.fixedDt);
          this.accumulator -= this.fixedDt;
        }
      }

      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy() {
    this.destroyed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  public loadLevel(levelNumber: number, withTransition = true, existingAttempts = 0, existingDeaths = 0) {
    const target = Math.max(1, Math.floor(levelNumber));
    if (!withTransition) {
      this.loadLevelImmediate(target, false, Math.max(1, existingAttempts + 1), existingDeaths);
      return;
    }
    this.transPendingLevel = target;
    this.transAction = 'load';
    this.transPhase = 'closing';
    this.transProgress = 0;
  }

  public restartLevel(countAsAttempt = true) {
    if (this.transPhase !== 'none') return;
    if (countAsAttempt) {
      this.attempt += 1;
      this.callbacks.onAttemptStart(this.level.levelNumber, this.attempt, this.deathsThisLevel);
    }
    this.loadLevelImmediate(this.level.levelNumber, true, this.attempt, this.deathsThisLevel);
    this.transPhase = 'opening';
    this.transProgress = 0;
  }

  /**
   * Used in multiplayer co-op when a teammate dies: restarts the current level
   * immediately (even if the local player was already waiting at the exit door)
   * while preserving the local death counter for monotonic death tracking.
   */
  public forceTeamRestart() {
    this.clearInputs();
    this.loadLevelImmediate(this.level.levelNumber, true, this.attempt, this.deathsThisLevel);
    this.transAction = null;
    this.transPhase = 'opening';
    this.transProgress = 0;
  }

  private loadLevelImmediate(levelNumber: number, isRespawn: boolean, attempt: number, deaths: number) {
    this.level = generateLevel(levelNumber);
    this.player = createPlayer(this.level.spawnX, this.level.spawnY);
    this.particles = [];
    this.levelElapsedMs = 0;
    this.shakeMag = 0;
    this.attempt = attempt;
    this.deathsThisLevel = deaths;
    if (this.aiFriendMode && this.aiBot) {
      // Keep AI alive & racing if only the human respawned, reset fully on new level
      if (!isRespawn) {
        this.aiBot.resetForLevel(this.level.spawnX, this.level.spawnY);
        this.aiBubble = null;
      }
    }
    if (!isRespawn) {
      this.callbacks.onAttemptStart(this.level.levelNumber, this.attempt, this.deathsThisLevel);
    }
    this.emitSnapshot();
  }

  private vibrate(ms: number) {
    if (!this.hapticsEnabled) return;
    try {
      if (typeof navigator !== 'undefined' && navigator.vibrate) {
        navigator.vibrate(ms);
      }
    } catch {
      // Ignore on unsupported devices
    }
  }

  private emitSnapshot() {
    this.callbacks.onSnapshot({
      levelNumber: this.level.levelNumber,
      tier: this.level.tier,
      attempt: this.attempt,
      deathsThisLevel: this.deathsThisLevel,
      canSkip: this.deathsThisLevel >= 15,
      reversed: this.player.reverseControls,
      lowGravity: this.player.lowGravity,
      gravityFlipped: this.player.gravityDir === -1,
      elapsedMs: this.levelElapsedMs,
    });
  }

  private killPlayer() {
    if (this.player.state === 'dead' || this.player.state === 'win') return;
    this.player.state = 'dead';
    this.player.deadTimer = 0;
    this.deathsThisLevel += 1;
    this.shakeMag = 7;
    this.particles.push(
      ...spawnDeathBurst(this.player.x + this.player.w * 0.5, this.player.y + this.player.h * 0.5)
    );
    soundEngine.death();
    this.vibrate(45);
    this.callbacks.onPlayerDie(this.level.levelNumber, this.deathsThisLevel);
    this.emitSnapshot();
  }

  private winLevel() {
    if (this.player.state === 'win' || this.player.state === 'dead') return;
    this.player.state = 'win';
    this.player.winTimer = 0;
    this.player.vx = 0;
    this.player.vy = 0;
    soundEngine.levelComplete();
    this.vibrate(30);
    if (this.aiFriendMode && this.aiBot && !this.aiBot.didFinishFirst()) {
      this.callbacks.onAiRoundResult?.('player', this.aiBot.displayName);
    }
    this.callbacks.onLevelComplete(this.level.levelNumber, Math.round(this.levelElapsedMs));
  }

  private getSolidRects(): Array<{ id: string; x: number; y: number; w: number; h: number; isTrap: boolean }> {
    const out: Array<{ id: string; x: number; y: number; w: number; h: number; isTrap: boolean }> = [];
    for (const p of this.level.platforms) {
      if (p.visible && p.collidable) {
        out.push({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h, isTrap: false });
      }
    }
    for (const t of this.level.traps) {
      if (t.solid && t.visible && t.w > 0 && t.h > 0) {
        out.push({ id: t.id, x: t.x, y: t.y, w: t.w, h: t.h, isTrap: true });
      }
    }
    return out;
  }

  private update(dt: number) {
    this.elapsedTime += dt;

    // Handle devil wipe transition animation
    if (this.transPhase !== 'none') {
      const speed = this.fastTransition ? 5.6 : 3.2;
      this.transProgress += dt * speed;
      if (this.transPhase === 'closing' && this.transProgress >= 1) {
        this.transProgress = 0;
        this.transPhase = 'hold';
        if (this.transAction === 'respawn') {
          this.attempt += 1;
          this.callbacks.onAttemptStart(this.level.levelNumber, this.attempt, this.deathsThisLevel);
          this.loadLevelImmediate(this.level.levelNumber, true, this.attempt, this.deathsThisLevel);
        } else if (this.transAction === 'next') {
          this.loadLevelImmediate(this.level.levelNumber + 1, false, 1, 0);
        } else if (this.transAction === 'load') {
          this.loadLevelImmediate(this.transPendingLevel, false, 1, 0);
        }
      } else if (this.transPhase === 'hold' && this.transProgress >= (this.fastTransition ? 0.35 : 0.72)) {
        this.transProgress = 0;
        this.transPhase = 'opening';
      } else if (this.transPhase === 'opening' && this.transProgress >= 1) {
        this.transProgress = 0;
        this.transPhase = 'none';
        this.transAction = null;
      }
      this.updateParticles(dt);
      return;
    }

    // Decay screen shake
    if (this.shakeMag > 0) {
      this.shakeMag = Math.max(0, this.shakeMag - dt * 24);
    }

    this.updateParticles(dt);

    const p = this.player;
    p.animTime += dt;

    // Squash & stretch recovery
    p.squashX = approach(p.squashX, 1, dt * 3.8);
    p.squashY = approach(p.squashY, 1, dt * 3.8);

    if (p.state === 'dead') {
      p.deadTimer += dt;
      if (p.deadTimer >= 0.42) {
        this.transAction = 'respawn';
        this.transPhase = 'closing';
        this.transProgress = 0;
      }
      return;
    }

    // Smoothly interpolate connected friends between network snapshots
    if (this.multiplayerMode && this.remotePlayers.size > 0) {
      const alpha = Math.min(1, dt * 8.5);
      for (const rp of this.remotePlayers.values()) {
        rp.renderX += (rp.x - rp.renderX) * alpha;
        rp.renderY += (rp.y - rp.renderY) * alpha;
      }
    }

    // Tick AI Friend bubble timer
    if (this.aiBubble) {
      this.aiBubble.timer -= dt;
      if (this.aiBubble.timer <= 0) this.aiBubble = null;
    }

    // Keep AI bot playing live using real physics alongside the human!
    if (this.aiFriendMode && this.aiBot) {
      const aiSolids = this.getSolidRects();
      this.aiBot.update(
        dt,
        this.level,
        aiSolids,
        p,
        (arr) => this.particles.push(...arr),
        (reaction) => this.callbacks.onAiMeme?.(reaction),
        () => this.callbacks.onAiRoundResult?.('ai', this.aiBot!.displayName)
      );
    }

    if (p.state === 'win') {
      p.winTimer += dt;
      // Animate door opening glow
      for (const d of this.level.doors) {
        d.openProgress = Math.min(1, d.openProgress + dt * 4);
      }
      // In single-player & AI Friend mode, auto-advance smoothly; in real multiplayer, wait for room!
      const waitDelay = this.aiFriendMode ? 1.1 : 0.34;
      if (!this.multiplayerMode && p.winTimer >= waitDelay) {
        this.transAction = 'next';
        this.transPhase = 'closing';
        this.transProgress = 0;
      }
      return;
    }

    this.levelElapsedMs += dt * 1000;

    // Track jump press buffer
    if (this.input.jumpJustPressed) {
      p.jumpBufferTimer = JUMP_BUFFER_TIME;
      this.input.jumpJustPressed = false;
    } else if (p.jumpBufferTimer > 0) {
      p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
    }

    // Track coyote time
    if (p.onGround) {
      p.coyoteTimer = COYOTE_TIME;
    } else if (p.coyoteTimer > 0) {
      p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
    }

    // Update traps BEFORE final collision check so triggers fire immediately
    let justJumped = false;
    const prevReverse = p.reverseControls;
    const prevLowG = p.lowGravity;

    // Horizontal input (honoring reverse_controls zone)
    let moveDir = (this.input.right ? 1 : 0) - (this.input.left ? 1 : 0);
    if (p.reverseControls) moveDir = -moveDir;

    if (moveDir !== 0) {
      p.facing = moveDir > 0 ? 1 : -1;
      const accel = p.onGround ? GROUND_ACCEL : AIR_ACCEL;
      p.vx = approach(p.vx, moveDir * MOVE_SPEED, accel * dt);
    } else {
      const decel = p.onGround ? GROUND_DECEL : AIR_DECEL;
      p.vx = approach(p.vx, 0, decel * dt);
    }

    // Execute jump if buffered and within coyote window
    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VELOCITY * p.gravityDir;
      p.onGround = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.24;
      justJumped = true;
      soundEngine.jump();
      this.particles.push(
        ...spawnJumpDust(p.x + p.w * 0.5, p.gravityDir === 1 ? p.y + p.h : p.y)
      );
    }

    // Variable jump height cut when player releases jump early
    if (!this.input.jump && p.vy * p.gravityDir < -160) {
      p.vy *= 0.88;
    }

    // Apply gravity
    const g = p.lowGravity ? LOW_GRAVITY : GRAVITY;
    p.vy = approach(p.vy, MAX_FALL_SPEED * p.gravityDir, g * dt);

    // Update traps
    updateTraps(this.level.traps, {
      dt,
      time: this.elapsedTime,
      player: p,
      doors: this.level.doors,
      justJumped,
      onSpawnParticles: (arr) => this.particles.push(...arr),
      onShake: (mag) => {
        this.shakeMag = Math.max(this.shakeMag, mag);
      },
      onKillPlayer: () => this.killPlayer(),
    });

    if (prevReverse !== p.reverseControls || prevLowG !== p.lowGravity) {
      this.emitSnapshot();
    }

    // If killed by a trap this frame, stop physics movement
    if (this.player.state !== 'dead') {
      const solids = this.getSolidRects();

      // Horizontal sweep & resolve
      p.x += p.vx * dt;
      // Clamp within arena walls
      if (p.x < 0) {
        p.x = 0;
        p.vx = 0;
      } else if (p.x + p.w > WORLD_W) {
        p.x = WORLD_W - p.w;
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

      // Vertical sweep & resolve
      const wasOnGround = p.onGround;
      p.onGround = false;
      p.standingTrapId = null;
      p.y += p.vy * dt;

      for (const s of solids) {
        if (aabbOverlap(p, s)) {
          if (p.vy > 0) {
            p.y = s.y - p.h;
            if (p.gravityDir === 1) {
              if (!wasOnGround && p.vy > 210) {
                p.squashX = 1.18;
                p.squashY = 0.84;
              }
              p.onGround = true;
              if (s.isTrap) p.standingTrapId = s.id;
            }
            p.vy = 0;
          } else if (p.vy < 0) {
            p.y = s.y + s.h;
            if (p.gravityDir === -1) {
              p.onGround = true;
              if (s.isTrap) p.standingTrapId = s.id;
            }
            p.vy = 0;
          }
        }
      }

      // Pit death / ceiling escape death
      if (p.y > WORLD_H + 22 || p.y + p.h < -55) {
        this.killPlayer();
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
      for (const d of this.level.doors) {
        if (d.active && !d.isFake && aabbOverlap(shrinkRect(p, 2, 2), shrinkRect(d, 4, 2))) {
          this.winLevel();
          break;
        }
      }
    }
  }

  private updateParticles(dt: number) {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  private drawDoor(ctx: CanvasRenderingContext2D, d: DoorEntity) {
    if (!d.active) return;
    ctx.save();

    // Subtle arched purple-gray frame matching the reference video exit door
    ctx.fillStyle = '#6B536A';
    ctx.beginPath();
    ctx.moveTo(d.x, d.y + d.h);
    ctx.lineTo(d.x, d.y + 8);
    ctx.quadraticCurveTo(d.x, d.y, d.x + 8, d.y);
    ctx.lineTo(d.x + d.w - 8, d.y);
    ctx.quadraticCurveTo(d.x + d.w, d.y, d.x + d.w, d.y + 8);
    ctx.lineTo(d.x + d.w, d.y + d.h);
    ctx.closePath();
    ctx.fill();

    // Inner light gray slab
    const pad = 4;
    ctx.fillStyle = d.openProgress > 0.2 ? '#4D1206' : '#CCCAD0';
    ctx.beginPath();
    ctx.moveTo(d.x + pad, d.y + d.h);
    ctx.lineTo(d.x + pad, d.y + 9);
    ctx.quadraticCurveTo(d.x + pad, d.y + pad, d.x + 9, d.y + pad);
    ctx.lineTo(d.x + d.w - 9, d.y + pad);
    ctx.quadraticCurveTo(d.x + d.w - pad, d.y + pad, d.x + d.w - pad, d.y + 9);
    ctx.lineTo(d.x + d.w - pad, d.y + d.h);
    ctx.closePath();
    ctx.fill();

    // Subtle inner vertical door panels
    if (d.openProgress <= 0.2) {
      ctx.fillStyle = '#B5B1BB';
      ctx.fillRect(d.x + d.w * 0.5 - 1, d.y + 8, 2, d.h - 10);
    }

    ctx.restore();
  }

  private drawDevilWipe(ctx: CanvasRenderingContext2D) {
    if (this.transPhase === 'none') return;

    let cover = 1;
    if (this.transPhase === 'closing') cover = Math.min(1, this.transProgress);
    else if (this.transPhase === 'opening') cover = Math.max(0, 1 - this.transProgress);

    const halfH = WORLD_H * 0.54;
    const jawOffset = halfH * cover;
    const teethCount = 16;
    const tw = WORLD_W / teethCount;
    const toothDepth = 26;

    ctx.save();
    ctx.fillStyle = '#5B0900';

    // Top jagged devil jaw
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(WORLD_W, 0);
    ctx.lineTo(WORLD_W, jawOffset);
    for (let i = teethCount - 1; i >= 0; i--) {
      const mx = i * tw + tw * 0.5;
      const tip = jawOffset + toothDepth * (cover < 0.99 ? 1 : 0);
      ctx.lineTo(mx, tip);
      ctx.lineTo(i * tw, jawOffset);
    }
    ctx.closePath();
    ctx.fill();

    // Bottom jagged devil jaw
    ctx.beginPath();
    ctx.moveTo(0, WORLD_H);
    ctx.lineTo(WORLD_W, WORLD_H);
    ctx.lineTo(WORLD_W, WORLD_H - jawOffset);
    for (let i = teethCount - 1; i >= 0; i--) {
      const mx = i * tw + tw * 0.5;
      const tip = WORLD_H - jawOffset - toothDepth * (cover < 0.99 ? 1 : 0);
      ctx.lineTo(mx, tip);
      ctx.lineTo(i * tw, WORLD_H - jawOffset);
    }
    ctx.closePath();
    ctx.fill();

    // Iconic menacing angular orange-red devil eyes when closed/holding
    if (cover > 0.62) {
      const eyeAlpha = Math.min(1, (cover - 0.62) / 0.25);
      ctx.globalAlpha = eyeAlpha;
      ctx.fillStyle = '#BE4019';

      // Left devil eye centered relative to WORLD_W
      const cx = WORLD_W * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx - 180, 128);
      ctx.lineTo(cx - 130, 152);
      ctx.lineTo(cx - 48, 160);
      ctx.lineTo(cx - 65, 194);
      ctx.lineTo(cx - 140, 194);
      ctx.lineTo(cx - 168, 166);
      ctx.closePath();
      ctx.fill();

      // Right devil eye (mirrored)
      ctx.beginPath();
      ctx.moveTo(cx + 180, 128);
      ctx.lineTo(cx + 130, 152);
      ctx.lineTo(cx + 48, 160);
      ctx.lineTo(cx + 65, 194);
      ctx.lineTo(cx + 140, 194);
      ctx.lineTo(cx + 168, 166);
      ctx.closePath();
      ctx.fill();

      // Small level number subtly etched during hold
      if (this.transPhase === 'hold') {
        ctx.fillStyle = '#F7C753';
        ctx.font = 'bold 26px "Courier New", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`LEVEL ${this.level.levelNumber}`, WORLD_W * 0.5, 290);
      }
    }

    ctx.restore();
  }

  private render() {
    const ctx = this.ctx;
    ctx.save();

    // Screen shake offset
    if (this.shakeMag > 0.2) {
      const sx = (Math.random() - 0.5) * this.shakeMag * 2;
      const sy = (Math.random() - 0.5) * this.shakeMag * 2;
      ctx.translate(sx, sy);
    }

    // Classic golden yellow main play area (subtle unique shade per level)
    ctx.fillStyle = this.level.themeAccent ?? (this.level.isBoss ? '#F4BD46' : '#F7C753');
    ctx.fillRect(-16, -16, WORLD_W + 32, WORLD_H + 32);

    // Draw background non-solid zone traps first
    for (const t of this.level.traps) {
      if (t.type === 'low_gravity_zone' || t.type === 'reverse_controls') {
        drawTraps(ctx, [t]);
      }
    }

    // Draw solid ground platforms
    for (const pl of this.level.platforms) {
      if (!pl.visible) continue;
      ctx.fillStyle = pl.color ?? '#D46608';
      ctx.fillRect(pl.x, pl.y, pl.w, pl.h);
    }

    // Draw exit doors
    for (const d of this.level.doors) {
      this.drawDoor(ctx, d);
    }

    // Draw foreground traps
    const fgTraps: TrapEntity[] = this.level.traps.filter(
      (t) => t.type !== 'low_gravity_zone' && t.type !== 'reverse_controls'
    );
    drawTraps(ctx, fgTraps);

    // Draw connected real friends behind local player
    if (this.multiplayerMode && this.remotePlayers.size > 0) {
      for (const rp of this.remotePlayers.values()) {
        drawRemoteFriend(ctx, rp, this.elapsedTime);
      }
    }

    // Draw AI Friend bot behind local player (with floating name + occasional meme reaction emoji)
    if (this.aiFriendMode && this.aiBot) {
      const aiState = this.aiBot.toRemoteState();
      drawRemoteFriend(ctx, aiState, this.elapsedTime);
      if (this.aiBubble && aiState.state !== 'dead') {
        ctx.save();
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        const bx = aiState.renderX + 10;
        const by = aiState.gravityDir === 1 ? aiState.renderY - 26 : aiState.renderY + 56;
        ctx.fillText(this.aiBubble.text, bx, by);
        ctx.restore();
      }
    }

    // Draw local silhouette player on top (with floating name badge in multiplayer or AI mode)
    drawPlayer(ctx, this.player, this.localColor);
    if ((this.multiplayerMode || this.aiFriendMode) && this.localName) {
      drawPlayerNameBadge(
        ctx,
        this.player.x,
        this.player.y,
        this.localName,
        this.player.gravityDir,
        {
          finished: this.player.state === 'win',
          dead: this.player.state === 'dead',
          accentColor: this.localColor,
        }
      );
    }

    // Draw crisp square particles
    for (const pt of this.particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / 0.35));
      ctx.fillStyle = pt.color;
      ctx.fillRect(pt.x, pt.y, pt.size, pt.size);
    }
    ctx.globalAlpha = 1;

    // Devil teeth/eyes transition overlay
    this.drawDevilWipe(ctx);

    ctx.restore();
  }
}
