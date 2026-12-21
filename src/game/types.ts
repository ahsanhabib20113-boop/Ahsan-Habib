export type ScreenState =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_SELECT'
  | 'FRIENDS_LOBBY';

export type DifficultyTier =
  | 'Easy'
  | 'Medium Hard'
  | 'Hard'
  | 'Very Hard'
  | 'Extreme'
  | 'Legendary'
  | 'Devil Mode'
  | 'Endless Insane';

export type TrapType =
  | 'pit_open'
  | 'pit_slide_left'
  | 'pit_slide_right'
  | 'pit_drop_block'
  | 'pit_widen'
  | 'vanish_tile'
  | 'blink_tile'
  | 'crumble_dot'
  | 'crumble_delay'
  | 'crumble_cascade'
  | 'floor_rise_wall'
  | 'ceil_drop_slab'
  | 'ceil_crusher'
  | 'spike_popup'
  | 'spike_wave'
  | 'spike_ceiling'
  | 'spike_wall_left'
  | 'spike_wall_right'
  | 'spike_on_jump'
  | 'saw_horizontal'
  | 'saw_vertical'
  | 'saw_chase'
  | 'saw_pendulum'
  | 'wall_push_left'
  | 'wall_push_right'
  | 'wall_trap_back'
  | 'fake_safe_floor'
  | 'fake_platform_ghost'
  | 'fake_exit_door'
  | 'door_run_away'
  | 'door_jump_up'
  | 'door_swap_side'
  | 'moving_platform_h'
  | 'moving_platform_v'
  | 'moving_platform_diag'
  | 'moving_platform_drop'
  | 'conveyor_left'
  | 'conveyor_right'
  | 'bounce_pad'
  | 'super_bounce_trap'
  | 'low_gravity_zone'
  | 'reverse_controls'
  | 'falling_dropper'
  | 'meteor_block'
  | 'sliding_spike_bar'
  | 'raising_platform'
  | 'shrinking_platform'
  | 'growing_gap_door'
  | 'phantom_stair'
  | 'delayed_bridge'
  | 'laser_pulse'
  | 'falling_door_trap'
  | 'twin_crusher'
  | 'gravity_flip_pad'
  | 'illusion_bridge'
  | 'safe_decoy_spike'
  | 'retreat_trap_spike'
  | 'phase_shift_platform'
  | 'door_sink_trap';

export interface PlatformEntity {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  baseW: number;
  baseH: number;
  kind: 'solid' | 'ceil' | 'wall' | 'step' | 'ghost';
  visible: boolean;
  collidable: boolean;
  color?: string;
}

export interface DoorEntity {
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  isFake?: boolean;
  triggered?: boolean;
  active: boolean;
  vx?: number;
  vy?: number;
  openProgress: number;
}

export interface TrapEntity {
  id: string;
  type: TrapType;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  baseW: number;
  baseH: number;
  triggerX?: number;
  triggerXMax?: number;
  triggerY?: number;
  triggerRadius?: number;
  triggerOnJump?: boolean;
  targetX?: number;
  targetY?: number;
  speed?: number;
  range?: number;
  phase?: number;
  delay?: number;
  duration?: number;
  dir?: number;
  color?: string;
  // Runtime state
  triggered: boolean;
  triggerTimer: number;
  elapsed: number;
  solid: boolean;
  lethal: boolean;
  visible: boolean;
  alpha: number;
  vx: number;
  vy: number;
  angle: number;
  groupIndex?: number;
  linkedDoorIndex?: number;
  linkedPlatformId?: string;
  subItems?: Array<{
    x: number;
    y: number;
    baseY: number;
    vy: number;
    triggered: boolean;
    visible: boolean;
    timer: number;
    w: number;
    h: number;
  }>;
}

export interface LevelData {
  levelNumber: number;
  tier: DifficultyTier;
  width: number;
  height: number;
  spawnX: number;
  spawnY: number;
  platforms: PlatformEntity[];
  doors: DoorEntity[];
  traps: TrapEntity[];
  isBoss: boolean;
  themeAccent?: string;
  hintTag?: string;
}

export interface PlayerEntity {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  gravityDir: 1 | -1;
  reverseControls: boolean;
  lowGravity: boolean;
  animTime: number;
  state: 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'dead' | 'win';
  deadTimer: number;
  winTimer: number;
  squashX: number;
  squashY: number;
  standingTrapId: string | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  gravity: number;
}

export interface LevelAttemptRecord {
  level: number;
  attempts: number;
  deaths: number;
  completed: boolean;
  bestTimeMs: number | null;
  lastPlayedAt: number;
}

export interface GameSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  fastTransition: boolean;
  largeButtons: boolean;
  showControlHints: boolean;
}

export interface SaveData {
  highestLevel: number;
  currentLevel: number;
  completedLevels: number[];
  totalAttempts: number;
  totalDeaths: number;
  currentRankIndex: number;
  bestStreak: number;
  currentStreak: number;
  totalPlayTimeMs: number;
  levelRecords: Record<number, LevelAttemptRecord>;
  settings: GameSettings;
}

export interface RankInfo {
  index: number;
  name: string;
  minScore: number;
  minCompleted: number;
  badgeColor: string;
  accentColor: string;
  symbol: string;
}

export interface InputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  jumpJustPressed: boolean;
}

export interface EngineSnapshot {
  levelNumber: number;
  tier: DifficultyTier;
  attempt: number;
  deathsThisLevel: number;
  canSkip: boolean;
  reversed: boolean;
  lowGravity: boolean;
  gravityFlipped: boolean;
  elapsedMs: number;
}

export type MultiplayerMode = 'race' | 'coop';
export type RoomStatus = 'lobby' | 'playing' | 'round_over' | 'closed';
export type PlayerAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'fall' | 'dead' | 'win';

export interface RoomDoc {
  roomCode: string;
  hostUid: string;
  hostName: string;
  levelNumber: number;
  mode: MultiplayerMode;
  status: RoomStatus;
  roundId: number;
  winnerUid: string;
  winnerName: string;
  maxPlayers: number;
  playerCount: number;
  soundEventSeq: number;
  soundKey: string;
  soundSender: string;
}

export interface RoomPlayerDoc {
  uid: string;
  displayName: string;
  color: string;
  isHost: boolean;
  ready: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  state: PlayerAnimState;
  gravityDir: -1 | 1;
  deaths: number;
  finished: boolean;
}

export interface RemotePlayerState {
  uid: string;
  displayName: string;
  color: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: -1 | 1;
  state: PlayerAnimState;
  gravityDir: -1 | 1;
  finished: boolean;
  deaths: number;
}

