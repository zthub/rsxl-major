export const LANE_CENTERS = [-2.5, 0, 2.5] as const;
export const ROAD_WIDTH = 8.6;
export const PLAYER_X_LIMIT = 3.1;
export const ROAD_SEGMENTS = 64;
export const ROAD_VISIBLE_AHEAD = 170;
export const ROAD_BEHIND = 14;

export type TrafficKind = 'sedan' | 'suv' | 'truck' | 'barrier';
export type PickupKind = 'coin' | 'nitro' | 'shield';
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
export type RaceMode = 'time_trial' | 'endless';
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
}

export interface MapRecord {
  bestTimeSec: number | null;
  bestScore: number;
  bestStars: number;
  clears: number;
  flawlessClears: number;
  endlessBestDistM: number;
  endlessBestScore: number;
}

export interface CareerStats {
  totalDistanceM: number;
  totalCoinsEarned: number;
  totalNearMisses: number;
  totalRaces: number;
  bestCombo: number;
  topSpeedKmh: number;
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
  version: 2;
  coins: number;
  selectedCarId: CarId;
  selectedMapId: MapId;
  selectedMode: RaceMode;
  unlockedCars: CarId[];
  carSelectedPaints: Record<CarId, PaintId>;
  carUnlockedPaints: Record<CarId, PaintId[]>;
  unlockedMapIds: MapId[];
  carUpgrades: Record<CarId, CarUpgradeLevels>;
  mapRecords: Record<MapId, MapRecord>;
  stats: CareerStats;
  dailyDate: string;
  dailyMissions: DailyMissionItem[];
}

export interface RaceLoadoutConfig {
  carId: CarId;
  paintId: PaintId;
  mapId: MapId;
  raceMode: RaceMode;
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
}

export interface TrafficEntity<TMesh = unknown> {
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
  mesh: TMesh;
}

export interface PickupEntity<TMesh = unknown> {
  id: number;
  kind: PickupKind;
  laneIndex: number;
  x: number;
  z: number;
  spinOffset: number;
  collected: boolean;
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
}
