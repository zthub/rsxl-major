import {
  AchievementSpec,
  AiRivalProfile,
  BattleDifficulty,
  BattleDifficultySpec,
  BattleItemKind,
  BattleItemSpec,
  CarId,
  CarPerformance,
  CarSpec,
  CarUpgradeLevels,
  ChoiceBuffKind,
  MapId,
  MapThemeSpec,
  PaintId,
  PaintSpec,
  UpgradeStatKey,
} from './types';

export const UPGRADE_MAX_LEVEL = 5;
export const UPGRADE_COSTS = [0, 150, 320, 560, 900] as const;

export const UPGRADE_STAT_META: Array<{ key: UpgradeStatKey; label: string; desc: string }> = [
  { key: 'engine', label: '引擎极速', desc: '提升巡航与冲刺速度' },
  { key: 'handling', label: '操控转向', desc: '提升变道响应敏捷度' },
  { key: 'nitro', label: '氮气系统', desc: '充能更快且爆发更持久' },
  { key: 'armor', label: '护甲磁力', desc: '3/5级加血量，全级增吸金' },
];

export const CAR_CATALOG: CarSpec[] = [
  {
    id: 'gt',
    name: '疾风 GT',
    tagline: '均衡超跑',
    passiveLabel: '均衡稳健，操控顺手',
    price: 0,
    defaultPaintId: 'flame_red',
    paintPriceMult: 1.0,
    baseSpeed: 44,
    steerSpeed: 12.5,
    maxHp: 3,
    nitroChargeMult: 1.0,
    nitroDrainMult: 1.0,
    magnetRadius: 1.4,
    coinBonusMult: 1.0,
    startShield: false,
    crashSlowFactor: 0.65,
  },
  {
    id: 'magnet',
    name: '磁能闪电',
    tagline: '吸金跑车',
    passiveLabel: '自带金币磁吸，金币收益 +20%',
    price: 680,
    defaultPaintId: 'aurora_purple',
    paintPriceMult: 1.15,
    baseSpeed: 46,
    steerSpeed: 13.0,
    maxHp: 3,
    nitroChargeMult: 1.08,
    nitroDrainMult: 0.96,
    magnetRadius: 4.0,
    coinBonusMult: 1.2,
    startShield: false,
    crashSlowFactor: 0.68,
  },
  {
    id: 'mammoth',
    name: '猛犸越野',
    tagline: '重装耐久',
    passiveLabel: '4格耐久 + 开局护盾 + 撞车减速减半',
    price: 1280,
    defaultPaintId: 'neon_lime',
    paintPriceMult: 1.3,
    baseSpeed: 43,
    steerSpeed: 11.8,
    maxHp: 4,
    nitroChargeMult: 0.96,
    nitroDrainMult: 1.0,
    magnetRadius: 1.6,
    coinBonusMult: 1.05,
    startShield: true,
    crashSlowFactor: 0.82,
  },
  {
    id: 'f1',
    name: '极速方程式 F1',
    tagline: '冲榜旗舰',
    passiveLabel: '极速最高 + 极敏转向 + 氮气充能 +30%',
    price: 2400,
    defaultPaintId: 'ice_white',
    paintPriceMult: 1.5,
    baseSpeed: 52,
    steerSpeed: 14.8,
    maxHp: 3,
    nitroChargeMult: 1.3,
    nitroDrainMult: 0.9,
    magnetRadius: 1.8,
    coinBonusMult: 1.15,
    startShield: false,
    crashSlowFactor: 0.66,
  },
];

export const PAINT_CATALOG: PaintSpec[] = [
  {
    id: 'ice_white',
    name: '极光冰白',
    price: 240,
    bodyHex: 0xf4faff,
    accentHex: 0x06b6d4,
    bodyCss: '#F4FAFF',
    accentCss: '#06B6D4',
  },
  {
    id: 'flame_red',
    name: '烈焰赤红',
    price: 240,
    bodyHex: 0xef4444,
    accentHex: 0xfacc15,
    bodyCss: '#EF4444',
    accentCss: '#FACC15',
  },
  {
    id: 'sakura_pink',
    name: '樱花粉甜',
    price: 280,
    bodyHex: 0xf472b6,
    accentHex: 0xfdf2f8,
    bodyCss: '#F472B6',
    accentCss: '#FDF2F8',
  },
  {
    id: 'neon_lime',
    name: '荧光青柠',
    price: 300,
    bodyHex: 0x84cc16,
    accentHex: 0xecfccb,
    bodyCss: '#84CC16',
    accentCss: '#ECFCCB',
  },
  {
    id: 'aurora_purple',
    name: '星云幻紫',
    price: 340,
    bodyHex: 0xa855f7,
    accentHex: 0x38bdf8,
    bodyCss: '#A855F7',
    accentCss: '#38BDF8',
  },
  {
    id: 'solar_gold',
    name: '曜金闪电',
    price: 420,
    bodyHex: 0xf59e0b,
    accentHex: 0xfef08a,
    bodyCss: '#F59E0B',
    accentCss: '#FEF08A',
  },
];

export const MAP_CATALOG: MapThemeSpec[] = [
  {
    id: 'neon_highway',
    title: '霓虹高架',
    subtitle: '经典三车道 · 宽阔缓弯，适合热身与刷分',
    difficultyLabel: '简单',
    unlockStars: 0,
    unlockCoins: 0,
    targetDistanceM: 1500,
    initialTimeSec: 34,
    checkpointIntervalM: 500,
    checkpointBonusSec: 14,
    star2RemainSec: 10,
    star3RemainSec: 16,
    asphaltCss: '#151E30',
    shoulderCss: '#22D3EE',
    curbACss: '#EF4444',
    curbBCss: '#F8FAFC',
    railGlowHex: 0x06b6d4,
    railGlowCss: '#06B6D4',
    rimLightHex: 0x38bdf8,
    roadSurfaceStyle: 'neon',
    curveScale: 1.0,
    hillScale: 1.0,
    trafficDensity: 1.0,
    driftGrip: 1.0,
    boostPadFreqMult: 1.0,
    laneChangeChance: 0.16,
  },
  {
    id: 'arctic_ice',
    title: '极地冰道',
    subtitle: '微滑冰面 + 密集加速带，弯道连续漂移',
    difficultyLabel: '进阶',
    unlockStars: 2,
    unlockCoins: 480,
    targetDistanceM: 2100,
    initialTimeSec: 35,
    checkpointIntervalM: 525,
    checkpointBonusSec: 13,
    star2RemainSec: 10,
    star3RemainSec: 15,
    asphaltCss: '#18446E',
    shoulderCss: '#BAE6FD',
    curbACss: '#0284C7',
    curbBCss: '#F0F9FF',
    railGlowHex: 0x38bdf8,
    railGlowCss: '#38BDF8',
    rimLightHex: 0x7dd3fc,
    roadSurfaceStyle: 'ice',
    curveScale: 1.25,
    hillScale: 1.1,
    trafficDensity: 1.1,
    driftGrip: 0.78,
    boostPadFreqMult: 1.35,
    laneChangeChance: 0.3,
  },
  {
    id: 'magma_bridge',
    title: '赤焰天桥',
    subtitle: '黑曜石熔岩赛道 · 车流更快更密',
    difficultyLabel: '挑战',
    unlockStars: 4,
    unlockCoins: 980,
    targetDistanceM: 2700,
    initialTimeSec: 36,
    checkpointIntervalM: 540,
    checkpointBonusSec: 12,
    star2RemainSec: 9,
    star3RemainSec: 14,
    asphaltCss: '#2A1410',
    shoulderCss: '#F97316',
    curbACss: '#F97316',
    curbBCss: '#1E293B',
    railGlowHex: 0xfb923c,
    railGlowCss: '#FB923C',
    rimLightHex: 0xfb923c,
    roadSurfaceStyle: 'magma',
    curveScale: 1.3,
    hillScale: 1.2,
    trafficDensity: 1.25,
    driftGrip: 1.0,
    boostPadFreqMult: 1.1,
    laneChangeChance: 0.44,
  },
  {
    id: 'rainbow_sky',
    title: '星彩云廊',
    subtitle: '大起伏天际弯道 · 全速极限冲榜',
    difficultyLabel: '高难',
    unlockStars: 7,
    unlockCoins: 1680,
    targetDistanceM: 3300,
    initialTimeSec: 37,
    checkpointIntervalM: 550,
    checkpointBonusSec: 12,
    star2RemainSec: 9,
    star3RemainSec: 14,
    asphaltCss: '#1B113B',
    shoulderCss: '#F472B6',
    curbACss: '#A855F7',
    curbBCss: '#FEF08A',
    railGlowHex: 0xc084fc,
    railGlowCss: '#C084FC',
    rimLightHex: 0xe879f9,
    roadSurfaceStyle: 'rainbow',
    curveScale: 1.4,
    hillScale: 1.35,
    trafficDensity: 1.35,
    driftGrip: 1.0,
    boostPadFreqMult: 1.2,
    laneChangeChance: 0.56,
  },
];

export const ACHIEVEMENT_CATALOG: AchievementSpec[] = [
  { id: 'first_clear', title: '初试锋芒', desc: '完成首次限时冲线', target: 1, rewardCoins: 80 },
  { id: 'flawless_win', title: '零伤完美', desc: '无碰撞完成任意限时赛道', target: 1, rewardCoins: 140 },
  { id: 'speed_260', title: '极速狂飙', desc: '单局极速突破 260 km/h', target: 260, rewardCoins: 120 },
  { id: 'near_miss_10', title: '贴身车神', desc: '累计完成 10 次极限超车', target: 10, rewardCoins: 100 },
  { id: 'ramp_jumper', title: '凌空飞跃', desc: '累计完成 8 次 3D 跳台飞跃', target: 8, rewardCoins: 110 },
  { id: 'ram_crusher', title: '横冲直撞', desc: '无敌撞击累计撞飞 6 辆障碍车', target: 6, rewardCoins: 120 },
  { id: 'gate_master', title: '精准穿门', desc: '累计穿过 10 扇二选一增益门', target: 10, rewardCoins: 110 },
  { id: 'ghost_beater', title: '超越昨日', desc: '在任意限时赛道打破个人幽灵纪录', target: 1, rewardCoins: 150 },
  { id: 'star_collector', title: '星级猎手', desc: '累计获得 8 颗赛道星级', target: 8, rewardCoins: 180 },
  { id: 'garage_collector', title: '豪车收藏家', desc: '解锁车库全部 4 辆赛车', target: 4, rewardCoins: 260 },
];

export const CHOICE_BUFF_META: Record<
  ChoiceBuffKind,
  { label: string; sub: string; primaryCss: string; glowHex: number }
> = {
  double_coins: { label: '金币 ×2', sub: '10秒双倍', primaryCss: '#FACC15', glowHex: 0xfacc15 },
  nitro_refill: { label: '氮气全满', sub: '+即时爆发', primaryCss: '#22D3EE', glowHex: 0x22d3ee },
  magnet: { label: '全道磁铁', sub: '8秒吸金', primaryCss: '#38BDF8', glowHex: 0x38bdf8 },
  ram: { label: '无敌撞击', sub: '5秒撞飞', primaryCss: '#FB923C', glowHex: 0xfb923c },
  shield: { label: '能量护盾', sub: '护盾保护', primaryCss: '#34D399', glowHex: 0x34d399 },
  bonus_time: { label: '时间 +4秒', sub: '极限续时', primaryCss: '#A3E635', glowHex: 0xa3e635 },
  coin_pack: { label: '黄金宝箱', sub: '+6 枚金币', primaryCss: '#F59E0B', glowHex: 0xf59e0b },
};

export const BATTLE_DIFFICULTY_SPECS: BattleDifficultySpec[] = [
  {
    id: 'easy',
    label: '新手电脑',
    desc: '节奏适中，常有失误但连续撞车仍会被反超',
    speedFactor: 1.08,
    mistakeIntervalSec: [10.0, 14.5],
    trafficDodgeChance: 0.72,
    bananaAvoidChance: 0.35,
    itemUseIntervalSec: [6.0, 9.0],
    attackPlayerChance: 0.3,
    rubberBandAheadBrake: 0.94,
    rubberBandBehindBoost: 1.1,
    winBonusCoins: 30,
  },
  {
    id: 'normal',
    label: '进阶电脑',
    desc: '具备氮气爆发与躲障能力，考验漂移与道具攻防',
    speedFactor: 1.19,
    mistakeIntervalSec: [14.5, 20.5],
    trafficDodgeChance: 0.85,
    bananaAvoidChance: 0.5,
    itemUseIntervalSec: [4.2, 6.8],
    attackPlayerChance: 0.48,
    rubberBandAheadBrake: 0.96,
    rubberBandBehindBoost: 1.14,
    winBonusCoins: 48,
  },
  {
    id: 'hard',
    label: '车神电脑',
    desc: '高频氮气与强势追击，需全程高水准零失误争冠',
    speedFactor: 1.29,
    mistakeIntervalSec: [19.0, 26.0],
    trafficDodgeChance: 0.93,
    bananaAvoidChance: 0.65,
    itemUseIntervalSec: [3.2, 5.4],
    attackPlayerChance: 0.62,
    rubberBandAheadBrake: 0.98,
    rubberBandBehindBoost: 1.17,
    winBonusCoins: 75,
  },
];

export function getBattleDifficultySpec(diff: BattleDifficulty): BattleDifficultySpec {
  return BATTLE_DIFFICULTY_SPECS.find((d) => d.id === diff) ?? BATTLE_DIFFICULTY_SPECS[1];
}

export const AI_RIVAL_PROFILES: AiRivalProfile[] = [
  { id: 'ai_blue', name: '疾风小蓝', carId: 'gt', paintId: 'ice_white', badgeCss: '#38BDF8', aggression: 0.9 },
  { id: 'ai_red', name: '赤焰皮蛋', carId: 'f1', paintId: 'flame_red', badgeCss: '#F87171', aggression: 1.1 },
  { id: 'ai_purple', name: '紫电宝宝', carId: 'magnet', paintId: 'aurora_purple', badgeCss: '#C084FC', aggression: 1.0 },
  { id: 'ai_lime', name: '青柠黑妞', carId: 'mammoth', paintId: 'neon_lime', badgeCss: '#A3E635', aggression: 0.85 },
];

export const BATTLE_ITEM_META: Record<BattleItemKind, BattleItemSpec> = {
  missile: {
    id: 'missile',
    label: '追踪导弹',
    shortDesc: '锁定前方对手轰飞减速',
    primaryCss: '#FB7185',
    glowHex: 0xfb7185,
    rankWeights: [12, 26, 24, 18],
  },
  water_fly: {
    id: 'water_fly',
    label: '水苍蝇',
    shortDesc: '水泡困住前车悬浮减速',
    primaryCss: '#38BDF8',
    glowHex: 0x38bdf8,
    rankWeights: [14, 28, 22, 16],
  },
  banana: {
    id: 'banana',
    label: '香蕉皮',
    shortDesc: '向后丢出陷阱滑倒追兵',
    primaryCss: '#FACC15',
    glowHex: 0xfacc15,
    rankWeights: [34, 16, 8, 4],
  },
  angel: {
    id: 'angel',
    label: '天使护盾',
    shortDesc: '5.5秒免疫攻击与撞车',
    primaryCss: '#67E8F9',
    glowHex: 0x67e8f9,
    rankWeights: [30, 18, 12, 8],
  },
  turbo: {
    id: 'turbo',
    label: '超级加速',
    shortDesc: '3.2秒极限爆发冲刺超车',
    primaryCss: '#FB923C',
    glowHex: 0xfb923c,
    rankWeights: [10, 12, 20, 26],
  },
  lightning: {
    id: 'lightning',
    label: '天降闪电',
    shortDesc: '雷劈前方全部领跑对手',
    primaryCss: '#FDE047',
    glowHex: 0xfde047,
    rankWeights: [0, 0, 14, 28],
  },
};

export const BATTLE_ITEM_LIST: BattleItemKind[] = [
  'missile',
  'water_fly',
  'banana',
  'angel',
  'turbo',
  'lightning',
];

export function rollBattleItemForRank(rank: number): BattleItemKind {
  const rankIdx = Math.max(0, Math.min(3, rank - 1));
  let totalWeight = 0;
  for (const kind of BATTLE_ITEM_LIST) {
    totalWeight += BATTLE_ITEM_META[kind].rankWeights[rankIdx];
  }
  let roll = Math.random() * Math.max(1, totalWeight);
  for (const kind of BATTLE_ITEM_LIST) {
    roll -= BATTLE_ITEM_META[kind].rankWeights[rankIdx];
    if (roll <= 0) return kind;
  }
  return 'turbo';
}

export function getCarSpec(carId: CarId): CarSpec {
  return CAR_CATALOG.find((c) => c.id === carId) ?? CAR_CATALOG[0];
}

export function getPaintSpec(paintId: PaintId): PaintSpec {
  return PAINT_CATALOG.find((p) => p.id === paintId) ?? PAINT_CATALOG[0];
}

export function getPaintPriceForCar(carId: CarId, paintId: PaintId): number {
  const carSpec = getCarSpec(carId);
  if (paintId === carSpec.defaultPaintId) return 0;
  const paintSpec = getPaintSpec(paintId);
  return Math.round((paintSpec.price * carSpec.paintPriceMult) / 10) * 10;
}

export function getMapSpec(mapId: MapId): MapThemeSpec {
  return MAP_CATALOG.find((m) => m.id === mapId) ?? MAP_CATALOG[0];
}

export function createDefaultUpgrades(): CarUpgradeLevels {
  return { engine: 1, handling: 1, nitro: 1, armor: 1 };
}

export function computeCarPerformance(carId: CarId, upgrades: CarUpgradeLevels): CarPerformance {
  const spec = getCarSpec(carId);
  const engineLv = Math.max(1, Math.min(UPGRADE_MAX_LEVEL, upgrades.engine || 1));
  const handlingLv = Math.max(1, Math.min(UPGRADE_MAX_LEVEL, upgrades.handling || 1));
  const nitroLv = Math.max(1, Math.min(UPGRADE_MAX_LEVEL, upgrades.nitro || 1));
  const armorLv = Math.max(1, Math.min(UPGRADE_MAX_LEVEL, upgrades.armor || 1));

  const bonusHp = (armorLv >= 3 ? 1 : 0) + (armorLv >= 5 ? 1 : 0);

  return {
    baseSpeed: spec.baseSpeed + (engineLv - 1) * 3.2,
    steerSpeed: spec.steerSpeed + (handlingLv - 1) * 1.4,
    maxHp: Math.min(5, spec.maxHp + bonusHp),
    nitroChargeMult: spec.nitroChargeMult + (nitroLv - 1) * 0.15,
    nitroDrainMult: Math.max(0.5, spec.nitroDrainMult * (1 - (nitroLv - 1) * 0.09)),
    magnetRadius: spec.magnetRadius + (armorLv - 1) * 0.45,
    coinBonusMult: spec.coinBonusMult,
    startShield: spec.startShield,
    crashSlowFactor: spec.crashSlowFactor,
  };
}
