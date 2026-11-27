export const LANE_CENTERS = [-2.5, 0, 2.5] as const;
export const ROAD_WIDTH = 8.6;
export const PLAYER_X_LIMIT = 3.1;
export const ROAD_SEGMENTS = 64;
export const ROAD_VISIBLE_AHEAD = 170;
export const ROAD_BEHIND = 14;

export type TrafficKind = 'sedan' | 'suv' | 'truck' | 'barrier';
export type PickupKind = 'coin' | 'star_coin' | 'nitro' | 'shield' | 'magnet' | 'ram' | 'time';
export type ChoiceBuffKind =
  | 'double_coins'
  | 'nitro_refill'
  | 'magnet'
  | 'ram'
  | 'shield'
  | 'bonus_time'
  | 'coin_pack';
export type BannerKind = 'info' | 'bonus' | 'warn';

export type CarId = 'gt' | 'magnet' | 'mammoth' | 'f1';
export type PaintId =
  | 'ice_white'
  | 'flame_red'
  | 'aurora_purple'
  | 'solar_gold'
  | 'sakura_pink'
  | 'neon_lime';
export type MapId = 'neon_highway' | 'arctic_ice' | 'magma_bridge' | 'rainbow_sky';
export type RaceMode = 'time_trial' | 'endless' | 'battle';
export type BattleDifficulty = 'easy' | 'normal' | 'hard';
export type BattleItemKind = 'missile' | 'water_fly' | 'banana' | 'angel' | 'turbo' | 'lightning';
export type UpgradeStatKey = 'engine' | 'handling' | 'nitro' | 'armor';
export type GamePhase = 'lobby' | 'racing' | 'result';
export type RaceOutcome = 'victory' | 'timeout' | 'crashed';

export type CarUpgradeLevels = Record<UpgradeStatKey, number>;

export interface CarSpec {
  id: CarId;
  name: string;
  tagline: string;
  passiveLabel: string;
  price: number;
  defaultPaintId: PaintId;
  paintPriceMult: number;
  baseSpeed: number;
  steerSpeed: number;
  maxHp: number;
  nitroChargeMult: number;
  nitroDrainMult: number;
  magnetRadius: number;
  coinBonusMult: number;
  startShield: boolean;
  crashSlowFactor: number;
}

export interface CarPerformance {
  baseSpeed: number;
  steerSpeed: number;
  maxHp: number;
  nitroChargeMult: number;
  nitroDrainMult: number;
  magnetRadius: number;
  coinBonusMult: number;
  startShield: boolean;
  crashSlowFactor: number;
}

export interface PaintSpec {
  id: PaintId;
  name: string;
  price: number;
  bodyHex: number;
  accentHex: number;
  bodyCss: string;
  accentCss: string;
}

export interface MapThemeSpec {
  id: MapId;
  title: string;
  subtitle: string;
  difficultyLabel: string;
  unlockStars: number;
  unlockCoins: number;
  targetDistanceM: number;
  initialTimeSec: number;
  checkpointIntervalM: number;
  checkpointBonusSec: number;
  star2RemainSec: number;
  star3RemainSec: number;
  asphaltCss: string;
  shoulderCss: string;
  curbACss: string;
  curbBCss: string;
  railGlowHex: number;
  railGlowCss: string;
  rimLightHex: number;
  roadSurfaceStyle: 'neon' | 'ice' | 'magma' | 'rainbow';
  curveScale: number;
  hillScale: number;
  trafficDensity: number;
  driftGrip: number;
  boostPadFreqMult: number;
  laneChangeChance: number;
}

export interface MapRecord {
  bestTimeSec: number | null;
  bestScore: number;
  bestStars: number;
  clears: number;
  flawlessClears: number;
  endlessBestDistM: number;
  endlessBestScore: number;
  battleBestRank: number | null;
  battleWins: number;
}

export interface CareerStats {
  totalDistanceM: number;
  totalCoinsEarned: number;
  totalNearMisses: number;
  totalRaces: number;
  bestCombo: number;
  topSpeedKmh: number;
  totalRampJumps: number;
  totalRamSmashes: number;
  totalChoiceGates: number;
  totalGhostBeats: number;
  totalBattleWins: number;
  totalItemsUsed: number;
}

export interface BattleDifficultySpec {
  id: BattleDifficulty;
  label: string;
  desc: string;
  speedFactor: number;
  mistakeIntervalSec: [number, number];
  trafficDodgeChance: number;
  bananaAvoidChance: number;
  itemUseIntervalSec: [number, number];
  attackPlayerChance: number;
  rubberBandAheadBrake: number;
  rubberBandBehindBoost: number;
  winBonusCoins: number;
}

export interface BattleItemSpec {
  id: BattleItemKind;
  label: string;
  shortDesc: string;
  primaryCss: string;
  glowHex: number;
  rankWeights: [number, number, number, number];
}

export interface AiRivalProfile {
  id: string;
  name: string;
  carId: CarId;
  paintId: PaintId;
  badgeCss: string;
  aggression: number;
}

export interface BattleStandingEntry {
  id: string;
  name: string;
  carId: CarId;
  paintCss: string;
  isPlayer: boolean;
  rank: number;
  finishTimeSec: number;
  distanceM: number;
  mistakeCount: number;
}

export interface BattleRacerHudDot {
  id: string;
  name: string;
  progress: number;
  colorCss: string;
  isPlayer: boolean;
  stunned: boolean;
}

export interface GhostSample {
  t: number;
  x: number;
  y: number;
  d: number;
}

export interface MapGhostReplay {
  carId: CarId;
  elapsedSec: number;
  samples: GhostSample[];
}

export type AchievementId =
  | 'first_clear'
  | 'flawless_win'
  | 'speed_260'
  | 'near_miss_10'
  | 'ramp_jumper'
  | 'ram_crusher'
  | 'gate_master'
  | 'ghost_beater'
  | 'star_collector'
  | 'garage_collector';

export interface AchievementSpec {
  id: AchievementId;
  title: string;
  desc: string;
  target: number;
  rewardCoins: number;
}

export interface AchievementProgress {
  unlocked: boolean;
  claimed: boolean;
}

export type DailyMissionType =
  | 'collect_coins'
  | 'finish_timed'
  | 'near_miss'
  | 'single_distance'
  | 'nitro_bursts'
  | 'reach_combo';

export interface DailyMissionItem {
  id: string;
  title: string;
  type: DailyMissionType;
  target: number;
  progress: number;
  rewardCoins: number;
  claimed: boolean;
}

export interface RacingSaveData {
  version: 3;
  coins: number;
  selectedCarId: CarId;
  selectedMapId: MapId;
  selectedMode: RaceMode;
  selectedBattleDifficulty: BattleDifficulty;
  unlockedCars: CarId[];
  carSelectedPaints: Record<CarId, PaintId>;
  carUnlockedPaints: Record<CarId, PaintId[]>;
  unlockedMapIds: MapId[];
  carUpgrades: Record<CarId, CarUpgradeLevels>;
  mapRecords: Record<MapId, MapRecord>;
  stats: CareerStats;
  dailyDate: string;
  dailyMissions: DailyMissionItem[];
  achievements: Record<AchievementId, AchievementProgress>;
}

export interface RaceLoadoutConfig {
  carId: CarId;
  paintId: PaintId;
  mapId: MapId;
  raceMode: RaceMode;
  battleDifficulty: BattleDifficulty;
  upgrades: CarUpgradeLevels;
}

export interface RaceFinishSummary {
  mapId: MapId;
  carId: CarId;
  raceMode: RaceMode;
  outcome: RaceOutcome;
  stars: number;
  elapsedSec: number;
  timeLeftSec: number;
  distanceM: number;
  score: number;
  coinsCollected: number;
  bonusCoins: number;
  nearMissCount: number;
  nitroBurstCount: number;
  maxCombo: number;
  topSpeedKmh: number;
  hpRemaining: number;
  maxHp: number;
  rampJumpCount: number;
  ramSmashCount: number;
  choiceGateCount: number;
  ghostSamples?: GhostSample[];
  battleRank?: number;
  battleDifficulty?: BattleDifficulty;
  battleStandings?: BattleStandingEntry[];
  itemsUsedCount?: number;
  itemsHitCount?: number;
}

export interface TrafficEntity<TMesh = unknown, TSignal = TMesh> {
  id: number;
  kind: TrafficKind;
  laneIndex: number;
  x: number;
  z: number;
  speed: number;
  halfW: number;
  halfL: number;
  nearMissAwarded: boolean;
  hitHandled: boolean;
  canChangeLane: boolean;
  laneChangeState: 'none' | 'signaling' | 'moving' | 'done';
  targetLaneIndex: number;
  signalTimer: number;
  laneChangeDir: -1 | 0 | 1;
  signalLeftMesh?: TSignal;
  signalRightMesh?: TSignal;
  knockedOut?: boolean;
  knockVx?: number;
  knockVy?: number;
  knockVz?: number;
  knockY?: number;
  mesh: TMesh;
}

export interface PickupEntity<TMesh = unknown> {
  id: number;
  kind: PickupKind;
  laneIndex: number;
  x: number;
  y: number;
  z: number;
  spinOffset: number;
  collected: boolean;
  mesh: TMesh;
}

export interface JumpRampEntity<TMesh = unknown> {
  id: number;
  laneIndex: number;
  x: number;
  z: number;
  triggered: boolean;
  mesh: TMesh;
}

export interface DualGateEntity<TMesh = unknown> {
  id: number;
  z: number;
  leftBuff: ChoiceBuffKind;
  rightBuff: ChoiceBuffKind;
  triggered: boolean;
  mesh: TMesh;
}

export interface BoostPadEntity<TMesh = unknown> {
  id: number;
  laneIndex: number;
  x: number;
  z: number;
  triggered: boolean;
  mesh: TMesh;
}

export interface GateEntity<TMesh = unknown> {
  id: number;
  stageNumber: number;
  z: number;
  passed: boolean;
  isFinishLine?: boolean;
  bonusSec?: number;
  mesh: TMesh;
}

export interface ParticleEntity<TMesh = unknown> {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  mesh: TMesh;
}

export interface ControlInput {
  left: boolean;
  right: boolean;
  accelerate: boolean;
  brake: boolean;
  nitroPressed: boolean;
  dragTargetX: number | null;
}

export interface AiRacerEntity<TRig = unknown> {
  id: string;
  profileIdx: number;
  name: string;
  carId: CarId;
  paintId: PaintId;
  badgeCss: string;
  aggression: number;
  laneIndex: number;
  x: number;
  targetX: number;
  y: number;
  z: number;
  distanceM: number;
  speed: number;
  cruiseMult: number;
  spinTimer: number;
  spinAngle: number;
  waterTrapTimer: number;
  angelTimer: number;
  turboTimer: number;
  mistakeTimer: number;
  mistakeCount: number;
  heldItem: BattleItemKind | null;
  itemCooldown: number;
  finished: boolean;
  finishTimeSec: number | null;
  rig: TRig;
}

export interface BattleItemBoxEntity<TMesh = unknown> {
  id: number;
  laneIndex: number;
  x: number;
  z: number;
  collected: boolean;
  spinOffset: number;
  mesh: TMesh;
}

export interface BattleHazardEntity<TMesh = unknown> {
  id: number;
  kind: 'banana';
  ownerId: string;
  x: number;
  z: number;
  distanceM: number;
  active: boolean;
  mesh: TMesh;
}

export interface BattleProjectileEntity<TMesh = unknown> {
  id: number;
  kind: 'missile' | 'water_fly';
  attackerId: string;
  targetId: string;
  x: number;
  y: number;
  z: number;
  distanceM: number;
  speed: number;
  lifeSec: number;
  active: boolean;
  mesh: TMesh;
}

export interface LightningVfxEntity<TMesh = unknown> {
  targetId: string;
  life: number;
  maxLife: number;
  mesh: TMesh;
}

export interface HudSnapshot {
  phase: GamePhase;
  raceMode: RaceMode;
  mapTitle: string;
  carTitle: string;
  speedKmh: number;
  hp: number;
  maxHp: number;
  shield: boolean;
  nitro: number;
  isBoosting: boolean;
  stage: number;
  distanceM: number;
  targetDistanceM: number | null;
  timeLeftSec: number | null;
  elapsedSec: number;
  coinsCollected: number;
  combo: number;
  score: number;
  bannerText: string | null;
  bannerKind: BannerKind | null;
  hitFlash: number;
  magnetSec: number;
  ramSec: number;
  doubleCoinSec: number;
  isAirborne: boolean;
  ghostDeltaM: number | null;
  battleDifficulty: BattleDifficulty;
  battleRank: number | null;
  battleTotalRacers: number;
  itemSlots: [BattleItemKind | null, BattleItemKind | null];
  itemRouletteActive: boolean;
  angelSec: number;
  turboSec: number;
  stunnedSec: number;
  incomingAlert: string | null;
  lockedTargetName: string | null;
  battleRacers: BattleRacerHudDot[];
  battleCountdownValue: number | null;
}
