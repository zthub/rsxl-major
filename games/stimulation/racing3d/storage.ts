import {
  CAR_CATALOG,
  createDefaultUpgrades,
  getCarSpec,
  getMapSpec,
  getPaintPriceForCar,
  MAP_CATALOG,
  PAINT_CATALOG,
  UPGRADE_COSTS,
  UPGRADE_MAX_LEVEL,
} from './catalog';
import {
  CarId,
  DailyMissionItem,
  MapId,
  MapRecord,
  PaintId,
  RaceFinishSummary,
  RaceMode,
  RacingSaveData,
  UpgradeStatKey,
} from './types';

export const RACING_SAVE_KEY = 'rsxl_racing3d_save_v1';

interface MissionTemplate {
  type: DailyMissionItem['type'];
  title: string;
  target: number;
  rewardCoins: number;
}

const MISSION_POOL: MissionTemplate[] = [
  { type: 'collect_coins', title: '累计收集 120 枚赛道金币', target: 120, rewardCoins: 60 },
  { type: 'finish_timed', title: '完成 3 次限时闯关冲线', target: 3, rewardCoins: 75 },
  { type: 'near_miss', title: '完成 12 次极限超车', target: 12, rewardCoins: 65 },
  { type: 'single_distance', title: '单局行驶至少 1800 米', target: 1800, rewardCoins: 65 },
  { type: 'nitro_bursts', title: '触发 8 次氮气爆发加速', target: 8, rewardCoins: 55 },
  { type: 'reach_combo', title: '单局达到 5 连击以上', target: 5, rewardCoins: 60 },
];

const LEGACY_PAID_PAINTS = new Set<PaintId>([
  'aurora_purple',
  'solar_gold',
  'sakura_pink',
  'neon_lime',
]);

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateDailyMissions(dateKey: string): DailyMissionItem[] {
  let hash = 0;
  for (let i = 0; i < dateKey.length; i++) {
    hash = (hash * 31 + dateKey.charCodeAt(i)) >>> 0;
  }

  const indices = MISSION_POOL.map((_, idx) => idx);
  for (let i = indices.length - 1; i > 0; i--) {
    hash = (hash * 1664525 + 1013904223) >>> 0;
    const j = hash % (i + 1);
    [indices[i], indices[j]] = [indices[j], indices[i]];
  }

  return indices.slice(0, 3).map((poolIdx, slot) => {
    const tpl = MISSION_POOL[poolIdx];
    return {
      id: `${dateKey}_${slot}_${tpl.type}`,
      title: tpl.title,
      type: tpl.type,
      target: tpl.target,
      progress: 0,
      rewardCoins: tpl.rewardCoins,
      claimed: false,
    };
  });
}

function createEmptyMapRecord(): MapRecord {
  return {
    bestTimeSec: null,
    bestScore: 0,
    bestStars: 0,
    clears: 0,
    flawlessClears: 0,
    endlessBestDistM: 0,
    endlessBestScore: 0,
  };
}

export function createDefaultSaveData(dateKey = getTodayDateKey()): RacingSaveData {
  return {
    version: 2,
    coins: 0,
    selectedCarId: 'gt',
    selectedMapId: 'neon_highway',
    selectedMode: 'time_trial',
    unlockedCars: ['gt'],
    carSelectedPaints: {
      gt: getCarSpec('gt').defaultPaintId,
      magnet: getCarSpec('magnet').defaultPaintId,
      mammoth: getCarSpec('mammoth').defaultPaintId,
      f1: getCarSpec('f1').defaultPaintId,
    },
    carUnlockedPaints: {
      gt: [getCarSpec('gt').defaultPaintId],
      magnet: [getCarSpec('magnet').defaultPaintId],
      mammoth: [getCarSpec('mammoth').defaultPaintId],
      f1: [getCarSpec('f1').defaultPaintId],
    },
    unlockedMapIds: ['neon_highway'],
    carUpgrades: {
      gt: createDefaultUpgrades(),
      magnet: createDefaultUpgrades(),
      mammoth: createDefaultUpgrades(),
      f1: createDefaultUpgrades(),
    },
    mapRecords: {
      neon_highway: createEmptyMapRecord(),
      arctic_ice: createEmptyMapRecord(),
      magma_bridge: createEmptyMapRecord(),
      rainbow_sky: createEmptyMapRecord(),
    },
    stats: {
      totalDistanceM: 0,
      totalCoinsEarned: 0,
      totalNearMisses: 0,
      totalRaces: 0,
      bestCombo: 0,
      topSpeedKmh: 0,
    },
    dailyDate: dateKey,
    dailyMissions: generateDailyMissions(dateKey),
  };
}

interface LegacySaveShape extends Partial<Omit<RacingSaveData, 'version'>> {
  version?: number;
  unlockedPaints?: PaintId[];
  selectedPaintId?: PaintId;
}

function normalizeSaveData(raw: unknown): RacingSaveData {
  const today = getTodayDateKey();
  const base = createDefaultSaveData(today);
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as LegacySaveShape;

  const validCars = new Set<CarId>(CAR_CATALOG.map((c) => c.id));
  const validPaints = new Set<PaintId>(PAINT_CATALOG.map((p) => p.id));
  const validMaps = new Set<MapId>(MAP_CATALOG.map((m) => m.id));

  const unlockedCars = Array.isArray(obj.unlockedCars)
    ? obj.unlockedCars.filter((c): c is CarId => validCars.has(c))
    : [];
  if (!unlockedCars.includes('gt')) unlockedCars.unshift('gt');
  const dedupedUnlockedCars = Array.from(new Set(unlockedCars));

  const selectedCarId =
    obj.selectedCarId && dedupedUnlockedCars.includes(obj.selectedCarId) ? obj.selectedCarId : 'gt';

  const legacyUnlocked = Array.isArray(obj.unlockedPaints)
    ? obj.unlockedPaints.filter((p): p is PaintId => validPaints.has(p))
    : [];

  const carUnlockedPaints = { ...base.carUnlockedPaints };
  const carSelectedPaints = { ...base.carSelectedPaints };

  for (const c of CAR_CATALOG) {
    const unlockedSet = new Set<PaintId>([c.defaultPaintId]);
    const v2List = obj.carUnlockedPaints?.[c.id];
    if (Array.isArray(v2List)) {
      for (const p of v2List) {
        if (validPaints.has(p)) unlockedSet.add(p);
      }
    } else if (obj.version !== 2 && c.id === selectedCarId) {
      // Migrate v1 purchased paid paints onto the active car without unlocking across all cars
      for (const p of legacyUnlocked) {
        if (LEGACY_PAID_PAINTS.has(p)) unlockedSet.add(p);
      }
    }
    carUnlockedPaints[c.id] = Array.from(unlockedSet);

    const v2Selected = obj.carSelectedPaints?.[c.id];
    if (v2Selected && unlockedSet.has(v2Selected)) {
      carSelectedPaints[c.id] = v2Selected;
    } else if (
      obj.version !== 2 &&
      c.id === selectedCarId &&
      obj.selectedPaintId &&
      unlockedSet.has(obj.selectedPaintId)
    ) {
      carSelectedPaints[c.id] = obj.selectedPaintId;
    } else {
      carSelectedPaints[c.id] = c.defaultPaintId;
    }
  }

  const unlockedMapIds = Array.isArray(obj.unlockedMapIds)
    ? obj.unlockedMapIds.filter((m): m is MapId => validMaps.has(m))
    : [];
  if (!unlockedMapIds.includes('neon_highway')) unlockedMapIds.unshift('neon_highway');

  const carUpgrades = { ...base.carUpgrades };
  for (const c of CAR_CATALOG) {
    const src = obj.carUpgrades?.[c.id];
    if (src) {
      carUpgrades[c.id] = {
        engine: clampLevel(src.engine),
        handling: clampLevel(src.handling),
        nitro: clampLevel(src.nitro),
        armor: clampLevel(src.armor),
      };
    }
  }

  const mapRecords = { ...base.mapRecords };
  for (const m of MAP_CATALOG) {
    const src = obj.mapRecords?.[m.id];
    if (src) {
      mapRecords[m.id] = {
        bestTimeSec: typeof src.bestTimeSec === 'number' && src.bestTimeSec > 0 ? src.bestTimeSec : null,
        bestScore: Number(src.bestScore) || 0,
        bestStars: Math.max(0, Math.min(3, Number(src.bestStars) || 0)),
        clears: Number(src.clears) || 0,
        flawlessClears: Number(src.flawlessClears) || 0,
        endlessBestDistM: Number(src.endlessBestDistM) || 0,
        endlessBestScore: Number(src.endlessBestScore) || 0,
      };
    }
  }

  const sameVersionAndDay =
    obj.version === 2 &&
    obj.dailyDate === today &&
    Array.isArray(obj.dailyMissions) &&
    obj.dailyMissions.length === 3;

  return {
    version: 2,
    coins: Math.max(0, Math.floor(Number(obj.coins) || 0)),
    selectedCarId,
    selectedMapId: obj.selectedMapId && validMaps.has(obj.selectedMapId) ? obj.selectedMapId : 'neon_highway',
    selectedMode: obj.selectedMode === 'endless' ? 'endless' : 'time_trial',
    unlockedCars: dedupedUnlockedCars,
    carSelectedPaints,
    carUnlockedPaints,
    unlockedMapIds: Array.from(new Set(unlockedMapIds)),
    carUpgrades,
    mapRecords,
    stats: {
      totalDistanceM: Number(obj.stats?.totalDistanceM) || 0,
      totalCoinsEarned: Number(obj.stats?.totalCoinsEarned) || 0,
      totalNearMisses: Number(obj.stats?.totalNearMisses) || 0,
      totalRaces: Number(obj.stats?.totalRaces) || 0,
      bestCombo: Number(obj.stats?.bestCombo) || 0,
      topSpeedKmh: Number(obj.stats?.topSpeedKmh) || 0,
    },
    dailyDate: today,
    dailyMissions: sameVersionAndDay
      ? (obj.dailyMissions as DailyMissionItem[])
      : generateDailyMissions(today),
  };
}

function clampLevel(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return 1;
  return Math.max(1, Math.min(UPGRADE_MAX_LEVEL, Math.floor(num)));
}

export function loadSaveData(): RacingSaveData {
  try {
    const raw = localStorage.getItem(RACING_SAVE_KEY);
    if (!raw) return createDefaultSaveData();
    return normalizeSaveData(JSON.parse(raw));
  } catch {
    return createDefaultSaveData();
  }
}

export function saveSaveData(data: RacingSaveData): void {
  try {
    localStorage.setItem(RACING_SAVE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota or storage restriction errors
  }
}

export function getTotalStars(data: RacingSaveData): number {
  return MAP_CATALOG.reduce((sum, m) => sum + (data.mapRecords[m.id]?.bestStars ?? 0), 0);
}

export function isMapUnlocked(data: RacingSaveData, mapId: MapId): boolean {
  const spec = getMapSpec(mapId);
  if (spec.unlockStars === 0) return true;
  if (data.unlockedMapIds.includes(mapId)) return true;
  return getTotalStars(data) >= spec.unlockStars;
}

export function isPaintUnlockedForCar(data: RacingSaveData, carId: CarId, paintId: PaintId): boolean {
  const defaultPaint = getCarSpec(carId).defaultPaintId;
  if (paintId === defaultPaint) return true;
  const list = data.carUnlockedPaints[carId];
  return Array.isArray(list) ? list.includes(paintId) : false;
}

export function getCarSelectedPaint(data: RacingSaveData, carId: CarId): PaintId {
  const candidate = data.carSelectedPaints[carId];
  if (candidate && isPaintUnlockedForCar(data, carId, candidate)) {
    return candidate;
  }
  return getCarSpec(carId).defaultPaintId;
}

export function selectCar(data: RacingSaveData, carId: CarId): RacingSaveData {
  if (!data.unlockedCars.includes(carId)) return data;
  const next = { ...data, selectedCarId: carId };
  saveSaveData(next);
  return next;
}

export function buyCar(data: RacingSaveData, carId: CarId): RacingSaveData {
  if (data.unlockedCars.includes(carId)) return selectCar(data, carId);
  const spec = getCarSpec(carId);
  if (data.coins < spec.price) return data;
  const existingPaints = data.carUnlockedPaints[carId] ?? [];
  const nextCarPaints = existingPaints.includes(spec.defaultPaintId)
    ? existingPaints
    : [spec.defaultPaintId, ...existingPaints];
  const next: RacingSaveData = {
    ...data,
    coins: data.coins - spec.price,
    unlockedCars: [...data.unlockedCars, carId],
    selectedCarId: carId,
    carUnlockedPaints: {
      ...data.carUnlockedPaints,
      [carId]: nextCarPaints,
    },
    carSelectedPaints: {
      ...data.carSelectedPaints,
      [carId]: data.carSelectedPaints[carId] ?? spec.defaultPaintId,
    },
  };
  saveSaveData(next);
  return next;
}

export function selectCarPaint(data: RacingSaveData, carId: CarId, paintId: PaintId): RacingSaveData {
  if (!data.unlockedCars.includes(carId)) return data;
  if (!isPaintUnlockedForCar(data, carId, paintId)) return data;
  const next: RacingSaveData = {
    ...data,
    carSelectedPaints: {
      ...data.carSelectedPaints,
      [carId]: paintId,
    },
  };
  saveSaveData(next);
  return next;
}

export function buyCarPaint(data: RacingSaveData, carId: CarId, paintId: PaintId): RacingSaveData {
  if (!data.unlockedCars.includes(carId)) return data;
  if (isPaintUnlockedForCar(data, carId, paintId)) return selectCarPaint(data, carId, paintId);
  const price = getPaintPriceForCar(carId, paintId);
  if (data.coins < price) return data;
  const currentList = data.carUnlockedPaints[carId] ?? [getCarSpec(carId).defaultPaintId];
  const next: RacingSaveData = {
    ...data,
    coins: data.coins - price,
    carUnlockedPaints: {
      ...data.carUnlockedPaints,
      [carId]: Array.from(new Set([...currentList, paintId])),
    },
    carSelectedPaints: {
      ...data.carSelectedPaints,
      [carId]: paintId,
    },
  };
  saveSaveData(next);
  return next;
}

export function upgradeCarStat(data: RacingSaveData, carId: CarId, stat: UpgradeStatKey): RacingSaveData {
  if (!data.unlockedCars.includes(carId)) return data;
  const currentLevels = data.carUpgrades[carId] ?? createDefaultUpgrades();
  const currentLevel = currentLevels[stat];
  if (currentLevel >= UPGRADE_MAX_LEVEL) return data;
  const cost = UPGRADE_COSTS[currentLevel];
  if (data.coins < cost) return data;

  const next: RacingSaveData = {
    ...data,
    coins: data.coins - cost,
    carUpgrades: {
      ...data.carUpgrades,
      [carId]: {
        ...currentLevels,
        [stat]: currentLevel + 1,
      },
    },
  };
  saveSaveData(next);
  return next;
}

export function selectMap(data: RacingSaveData, mapId: MapId): RacingSaveData {
  if (!isMapUnlocked(data, mapId)) return data;
  const next = { ...data, selectedMapId: mapId };
  saveSaveData(next);
  return next;
}

export function unlockMapWithCoins(data: RacingSaveData, mapId: MapId): RacingSaveData {
  if (isMapUnlocked(data, mapId)) return selectMap(data, mapId);
  const spec = getMapSpec(mapId);
  if (data.coins < spec.unlockCoins) return data;
  const next: RacingSaveData = {
    ...data,
    coins: data.coins - spec.unlockCoins,
    unlockedMapIds: Array.from(new Set([...data.unlockedMapIds, mapId])),
    selectedMapId: mapId,
  };
  saveSaveData(next);
  return next;
}

export function selectMode(data: RacingSaveData, mode: RaceMode): RacingSaveData {
  const next = { ...data, selectedMode: mode };
  saveSaveData(next);
  return next;
}

export function claimDailyMission(data: RacingSaveData, missionId: string): RacingSaveData {
  const idx = data.dailyMissions.findIndex((m) => m.id === missionId);
  if (idx === -1) return data;
  const mission = data.dailyMissions[idx];
  if (mission.claimed || mission.progress < mission.target) return data;

  const nextMissions = data.dailyMissions.map((m, i) => (i === idx ? { ...m, claimed: true } : m));
  const next: RacingSaveData = {
    ...data,
    coins: data.coins + mission.rewardCoins,
    stats: {
      ...data.stats,
      totalCoinsEarned: data.stats.totalCoinsEarned + mission.rewardCoins,
    },
    dailyMissions: nextMissions,
  };
  saveSaveData(next);
  return next;
}

export interface RecordFinishResult {
  save: RacingSaveData;
  earnedTotalCoins: number;
  isNewBestTime: boolean;
  isNewBestScore: boolean;
  newlyUnlockedMaps: MapId[];
}

export function recordRaceFinish(data: RacingSaveData, summary: RaceFinishSummary): RecordFinishResult {
  const previouslyUnlocked = new Set(MAP_CATALOG.filter((m) => isMapUnlocked(data, m.id)).map((m) => m.id));
  const earnedTotalCoins = Math.max(0, summary.coinsCollected + summary.bonusCoins);

  const prevRec = data.mapRecords[summary.mapId] ?? createEmptyMapRecord();
  let isNewBestTime = false;
  let isNewBestScore = false;

  const nextRec: MapRecord = { ...prevRec };
  if (summary.score > nextRec.bestScore) {
    nextRec.bestScore = summary.score;
    isNewBestScore = true;
  }

  if (summary.raceMode === 'time_trial' && summary.outcome === 'victory') {
    nextRec.clears += 1;
    if (summary.hpRemaining >= summary.maxHp) {
      nextRec.flawlessClears += 1;
    }
    if (summary.stars > nextRec.bestStars) {
      nextRec.bestStars = summary.stars;
    }
    if (nextRec.bestTimeSec === null || summary.elapsedSec < nextRec.bestTimeSec) {
      nextRec.bestTimeSec = Number(summary.elapsedSec.toFixed(2));
      isNewBestTime = true;
    }
  } else if (summary.raceMode === 'endless') {
    if (summary.distanceM > nextRec.endlessBestDistM) {
      nextRec.endlessBestDistM = summary.distanceM;
    }
    if (summary.score > nextRec.endlessBestScore) {
      nextRec.endlessBestScore = summary.score;
    }
  }

  const today = getTodayDateKey();
  const baseMissions = data.dailyDate === today ? data.dailyMissions : generateDailyMissions(today);
  const nextMissions = baseMissions.map((m) => {
    if (m.claimed) return m;
    let nextProgress = m.progress;
    switch (m.type) {
      case 'collect_coins':
        nextProgress = Math.min(m.target, m.progress + earnedTotalCoins);
        break;
      case 'finish_timed':
        if (summary.raceMode === 'time_trial' && summary.outcome === 'victory') {
          nextProgress = Math.min(m.target, m.progress + 1);
        }
        break;
      case 'near_miss':
        nextProgress = Math.min(m.target, m.progress + summary.nearMissCount);
        break;
      case 'single_distance':
        nextProgress = Math.min(m.target, Math.max(m.progress, summary.distanceM));
        break;
      case 'nitro_bursts':
        nextProgress = Math.min(m.target, m.progress + summary.nitroBurstCount);
        break;
      case 'reach_combo':
        nextProgress = Math.min(m.target, Math.max(m.progress, summary.maxCombo));
        break;
    }
    return { ...m, progress: nextProgress };
  });

  const nextSave: RacingSaveData = {
    ...data,
    coins: data.coins + earnedTotalCoins,
    mapRecords: {
      ...data.mapRecords,
      [summary.mapId]: nextRec,
    },
    stats: {
      totalDistanceM: data.stats.totalDistanceM + summary.distanceM,
      totalCoinsEarned: data.stats.totalCoinsEarned + earnedTotalCoins,
      totalNearMisses: data.stats.totalNearMisses + summary.nearMissCount,
      totalRaces: data.stats.totalRaces + 1,
      bestCombo: Math.max(data.stats.bestCombo, summary.maxCombo),
      topSpeedKmh: Math.max(data.stats.topSpeedKmh, summary.topSpeedKmh),
    },
    dailyDate: today,
    dailyMissions: nextMissions,
  };

  // Auto-record any newly star-unlocked maps
  const newlyUnlockedMaps: MapId[] = [];
  for (const m of MAP_CATALOG) {
    if (!previouslyUnlocked.has(m.id) && isMapUnlocked(nextSave, m.id)) {
      newlyUnlockedMaps.push(m.id);
      if (!nextSave.unlockedMapIds.includes(m.id)) {
        nextSave.unlockedMapIds = [...nextSave.unlockedMapIds, m.id];
      }
    }
  }

  saveSaveData(nextSave);

  return {
    save: nextSave,
    earnedTotalCoins,
    isNewBestTime,
    isNewBestScore,
    newlyUnlockedMaps,
  };
}
