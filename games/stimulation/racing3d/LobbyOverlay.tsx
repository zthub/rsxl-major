import React from 'react';
import { Eye, Lock, Play, Zap } from 'lucide-react';
import {
  ACHIEVEMENT_CATALOG,
  BATTLE_DIFFICULTY_SPECS,
  BATTLE_ITEM_LIST,
  BATTLE_ITEM_META,
  CAR_CATALOG,
  computeCarPerformance,
  getCarSpec,
  getMapSpec,
  getPaintPriceForCar,
  getPaintSpec,
  MAP_CATALOG,
  PAINT_CATALOG,
  UPGRADE_COSTS,
  UPGRADE_MAX_LEVEL,
  UPGRADE_STAT_META,
} from './catalog';
import {
  BattleItemIcon,
  BattleModeIcon,
  GarageIcon,
  GoldCoinIcon,
  MapTrackIcon,
  MedalIcon,
  MissionIcon,
  StarBadgeIcon,
  TrophyIcon,
} from './RacingIcons';
import { getCarPreviewImageUrl } from './modelLoader';
import {
  getAchievementMetric,
  getCarSelectedPaint,
  getTotalStars,
  isMapUnlocked,
  isPaintUnlockedForCar,
} from './storage';
import {
  AchievementId,
  BattleDifficulty,
  CarId,
  MapId,
  PaintId,
  RaceMode,
  RacingSaveData,
  UpgradeStatKey,
} from './types';

export type LobbyTab = 'maps' | 'garage' | 'records' | 'missions' | 'achievements';

interface LobbyOverlayProps {
  width: number;
  height: number;
  saveData: RacingSaveData;
  activeTab: LobbyTab;
  previewCarId: CarId | null;
  previewPaintId: PaintId | null;
  previewMapId: MapId | null;
  onTabChange: (tab: LobbyTab) => void;
  onPreviewCar: (carId: CarId) => void;
  onPreviewPaint: (paintId: PaintId) => void;
  onPreviewMap: (mapId: MapId) => void;
  onSelectMap: (mapId: MapId) => void;
  onUnlockMapWithCoins: (mapId: MapId) => void;
  onSelectMode: (mode: RaceMode) => void;
  onSelectBattleDifficulty: (difficulty: BattleDifficulty) => void;
  onSelectCar: (carId: CarId) => void;
  onBuyCar: (carId: CarId) => void;
  onSelectPaint: (carId: CarId, paintId: PaintId) => void;
  onBuyPaint: (carId: CarId, paintId: PaintId) => void;
  onUpgradeStat: (carId: CarId, stat: UpgradeStatKey) => void;
  onClaimMission: (missionId: string) => void;
  onClaimAchievement: (id: AchievementId) => void;
  onStartRace: () => void;
}

export const LobbyOverlay: React.FC<LobbyOverlayProps> = ({
  width,
  height,
  saveData,
  activeTab,
  previewCarId,
  previewPaintId,
  previewMapId,
  onTabChange,
  onPreviewCar,
  onPreviewPaint,
  onPreviewMap,
  onSelectMap,
  onUnlockMapWithCoins,
  onSelectMode,
  onSelectBattleDifficulty,
  onSelectCar,
  onBuyCar,
  onSelectPaint,
  onBuyPaint,
  onUpgradeStat,
  onClaimMission,
  onClaimAchievement,
  onStartRace,
}) => {
  const totalStars = getTotalStars(saveData);
  const claimableCount = saveData.dailyMissions.filter((m) => !m.claimed && m.progress >= m.target).length;
  const claimableAchievements = ACHIEVEMENT_CATALOG.filter((spec) => {
    const entry = saveData.achievements[spec.id];
    return entry?.unlocked && !entry.claimed;
  }).length;
  const activeCarId = previewCarId ?? saveData.selectedCarId;
  const activeCarOwned = saveData.unlockedCars.includes(activeCarId);
  const equippedPaintForActiveCar = getCarSelectedPaint(saveData, activeCarId);
  const activePaintId = previewPaintId ?? equippedPaintForActiveCar;
  const activeMapId = previewMapId ?? saveData.selectedMapId;

  const selectedCarUpgrades = saveData.carUpgrades[activeCarId];
  const activePerf = computeCarPerformance(activeCarId, selectedCarUpgrades);
  const equippedMapSpec = getMapSpec(saveData.selectedMapId);

  const displayCarSpec = getCarSpec(activeCarId);
  const displayPaintSpec = getPaintSpec(activePaintId);
  const displayMapSpec = getMapSpec(activeMapId);

  const previewPaintLocked = !isPaintUnlockedForCar(saveData, activeCarId, activePaintId);
  const activePaintPrice = getPaintPriceForCar(activeCarId, activePaintId);
  const isPreviewLocked =
    !activeCarOwned ||
    previewPaintLocked ||
    !isMapUnlocked(saveData, activeMapId);

  const canBuyPreviewPaint = activeCarOwned && previewPaintLocked && saveData.coins >= activePaintPrice;

  const isLandscape = width >= height;
  const isCompactLandscape = isLandscape && height < 460;
  const leftPanelWidth = width >= 1100 ? 520 : Math.min(460, Math.floor(width * 0.52));
  const bottomDrawerHeight = Math.min(440, Math.floor(height * 0.54));

  return (
    <div className="absolute inset-0 z-30 pointer-events-none">
      {/* Live 3D Showroom Floating Badge in Open Area */}
      <div
        style={
          isLandscape
            ? {
                bottom: 16,
                left: leftPanelWidth + 24,
                right: 16,
              }
            : {
                top: 72,
                left: 12,
                right: 74,
              }
        }
        className={`absolute flex ${isLandscape ? 'justify-center' : 'justify-start'} pointer-events-none`}
      >
        <div className="inline-flex flex-wrap items-center gap-2 rounded-2xl bg-slate-950/85 border border-white/75 px-3 py-1.5 text-xs text-white shadow-xl backdrop-blur-sm">
          <span className="font-black text-cyan-300">{displayCarSpec.name}</span>
          <span className="text-slate-500">·</span>
          <span className="inline-flex items-center gap-1 font-bold">
            <span
              className="w-2.5 h-2.5 rounded-full border border-white/80"
              style={{ backgroundColor: displayPaintSpec.bodyCss }}
            />
            {displayPaintSpec.name}
          </span>
          <span className="text-slate-500">·</span>
          <span className="font-bold text-slate-200">{displayMapSpec.title}</span>
          {isPreviewLocked && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[10px] font-black">
              <Eye className="w-3 h-3" /> 试看预览 · 购买后可出战
            </span>
          )}
        </div>
      </div>

      {/* Split-View Lobby Panel (Left in Landscape, Bottom in Portrait) */}
      <div
        style={
          isLandscape
            ? {
                top: 66,
                bottom: 12,
                left: 12,
                width: leftPanelWidth,
              }
            : {
                left: 10,
                right: 10,
                bottom: 10,
                height: bottomDrawerHeight,
              }
        }
        className="absolute pointer-events-auto flex flex-col rounded-2xl bg-slate-950/90 border-2 border-white/80 text-white shadow-2xl backdrop-blur-md overflow-hidden"
      >
        {/* Header Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 shrink-0 ${
            isCompactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
          }`}
        >
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/20 border border-amber-400/70 px-2.5 py-1 text-xs font-extrabold text-amber-200">
              <GoldCoinIcon className="w-4 h-4" />
              <span data-testid="lobby-coins">{saveData.coins}</span>
            </div>
            <div className="inline-flex items-center gap-1 rounded-full bg-sky-500/20 border border-sky-400/60 px-2.5 py-1 text-xs font-bold text-sky-200">
              <StarBadgeIcon className="w-3.5 h-3.5" />
              <span>{totalStars} / 12</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartRace}
            className={`inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 text-slate-950 font-black shadow-lg hover:brightness-105 active:scale-95 transition-all ${
              isCompactLandscape ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs sm:text-sm'
            }`}
          >
            <Play className="w-4 h-4 fill-current" />
            <span>
              {saveData.selectedMode === 'battle'
                ? `立即对局 · ${equippedMapSpec.title}`
                : `立即出发 · ${equippedMapSpec.title}`}
            </span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="grid grid-cols-5 border-b border-slate-800 bg-slate-900/80 shrink-0">
          {[
            { id: 'maps' as const, label: '赛道', Icon: MapTrackIcon },
            { id: 'garage' as const, label: '车库', Icon: GarageIcon },
            { id: 'records' as const, label: '纪录', Icon: TrophyIcon },
            { id: 'missions' as const, label: '任务', Icon: MissionIcon, badge: claimableCount },
            { id: 'achievements' as const, label: '成就', Icon: MedalIcon, badge: claimableAchievements },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`relative flex items-center justify-center gap-1 py-2 text-[11px] sm:text-xs font-bold transition-colors ${
                  active
                    ? 'bg-cyan-500/20 text-cyan-300 border-b-2 border-cyan-400'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <tab.Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
                <span>{tab.label}</span>
                {tab.badge ? (
                  <span className="ml-0.5 inline-flex items-center justify-center min-w-[15px] h-4 px-1 rounded-full bg-amber-400 text-slate-950 text-[10px] font-black">
                    {tab.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Scrollable Tab Body */}
        <div className={`flex-1 overflow-y-auto ${isCompactLandscape ? 'p-2.5 space-y-2' : 'p-3 space-y-3'}`}>
          {activeTab === 'maps' && (
            <>
              {/* Mode Switcher */}
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {[
                  { id: 'time_trial' as const, title: '限时闯关', sub: '过点加时 · 冲星' },
                  { id: 'battle' as const, title: '道具对局', sub: '4车AI · 卡丁道具' },
                  { id: 'endless' as const, title: '无尽狂飙', sub: '无限赛道 · 刷币' },
                ].map((m) => {
                  const selected = saveData.selectedMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => onSelectMode(m.id)}
                      className={`text-left rounded-xl border-2 px-2 sm:px-2.5 py-2 transition-all ${
                        selected
                          ? m.id === 'battle'
                            ? 'bg-amber-400/20 border-amber-400 text-white shadow'
                            : 'bg-cyan-500/20 border-cyan-400 text-white shadow'
                          : 'bg-slate-900/80 border-slate-700/80 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center gap-1 text-[11px] sm:text-xs font-extrabold">
                        {m.id === 'battle' && <BattleModeIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                        <span>{m.title}</span>
                      </div>
                      <div className="text-[10px] text-slate-300/90 mt-0.5 leading-tight">{m.sub}</div>
                    </button>
                  );
                })}
              </div>

              {/* Battle Mode AI Difficulty + KartRider Item Preview */}
              {saveData.selectedMode === 'battle' && (
                <div className="rounded-xl bg-slate-900/90 border border-amber-400/60 p-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-extrabold text-amber-300">电脑对手难度（含AI失误与道具攻防）</span>
                    <span className="text-slate-400">4 车同台竞速</span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {BATTLE_DIFFICULTY_SPECS.map((diff) => {
                      const active = saveData.selectedBattleDifficulty === diff.id;
                      return (
                        <button
                          key={diff.id}
                          type="button"
                          onClick={() => onSelectBattleDifficulty(diff.id)}
                          className={`rounded-lg border px-2 py-1.5 text-center transition-all ${
                            active
                              ? 'bg-amber-400 text-slate-950 border-white font-black shadow'
                              : 'bg-slate-800/80 border-slate-700 text-slate-200 hover:border-slate-500 font-bold'
                          }`}
                        >
                          <div className="text-xs leading-tight">{diff.label}</div>
                          <div className={`text-[10px] mt-0.5 ${active ? 'text-slate-900' : 'text-amber-300'}`}>
                            冠军奖 +{diff.winBonusCoins}币
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[10px] text-slate-300 leading-snug">
                    {BATTLE_DIFFICULTY_SPECS.find((d) => d.id === saveData.selectedBattleDifficulty)?.desc}
                  </div>
                  <div className="flex flex-wrap items-center gap-1 pt-0.5">
                    {BATTLE_ITEM_LIST.map((itemId) => {
                      const meta = BATTLE_ITEM_META[itemId];
                      return (
                        <span
                          key={itemId}
                          title={meta.shortDesc}
                          className="inline-flex items-center gap-1 rounded-full bg-slate-800 border border-slate-700 px-1.5 py-0.5 text-[10px] font-bold text-slate-200"
                        >
                          <BattleItemIcon item={itemId} className="w-3 h-3" />
                          <span>{meta.label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Map Cards */}
              <div className="space-y-2">
                {MAP_CATALOG.map((map) => {
                  const unlocked = isMapUnlocked(saveData, map.id);
                  const equipped = saveData.selectedMapId === map.id;
                  const previewing = activeMapId === map.id;
                  const rec = saveData.mapRecords[map.id];
                  const canBuyUnlock = saveData.coins >= map.unlockCoins;

                  return (
                    <div
                      key={map.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onPreviewMap(map.id);
                        if (unlocked) onSelectMap(map.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onPreviewMap(map.id);
                          if (unlocked) onSelectMap(map.id);
                        }
                      }}
                      className={`cursor-pointer rounded-xl border-2 p-2.5 transition-all ${
                        previewing
                          ? 'bg-slate-900/95 border-cyan-400 shadow-lg'
                          : unlocked
                            ? 'bg-slate-900/80 border-slate-700/80 hover:border-slate-500'
                            : 'bg-slate-900/60 border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-7 rounded-full border border-white/60 shrink-0"
                            style={{ background: `linear-gradient(${map.curbACss}, ${map.shoulderCss})` }}
                          />
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="font-extrabold text-xs sm:text-sm">{map.title}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-bold">
                                {map.difficultyLabel}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-300 mt-0.5">{map.subtitle}</p>
                          </div>
                        </div>

                        {unlocked && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            {[1, 2, 3].map((s) => (
                              <StarBadgeIcon key={s} className="w-3.5 h-3.5" filled={(rec?.bestStars ?? 0) >= s} />
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-300">
                        <span>
                          目标 {map.targetDistanceM}m · {map.initialTimeSec}s
                          {rec?.bestTimeSec ? ` · 最快 ${rec.bestTimeSec.toFixed(1)}s` : ''}
                        </span>

                        {unlocked ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectMap(map.id);
                            }}
                            className={`px-2.5 py-1 rounded-lg font-bold text-xs shrink-0 ${
                              equipped
                                ? 'bg-cyan-400 text-slate-950'
                                : 'bg-slate-800 hover:bg-slate-700 text-white'
                            }`}
                          >
                            {equipped ? '已选赛道' : '选择'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canBuyUnlock}
                            onClick={(e) => {
                              e.stopPropagation();
                              onUnlockMapWithCoins(map.id);
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-xs shrink-0 ${
                              canBuyUnlock
                                ? 'bg-amber-400 text-slate-950 hover:brightness-105'
                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <Lock className="w-3 h-3" />
                            <span>{map.unlockStars}⭐ 或 {map.unlockCoins}币</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'garage' && (
            <>
              {/* 4 Cars Grid — Click card to preview live in 3D showroom */}
              <div className={`grid gap-2 ${isLandscape && leftPanelWidth < 480 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'}`}>
                {CAR_CATALOG.map((car) => {
                  const owned = saveData.unlockedCars.includes(car.id);
                  const equipped = saveData.selectedCarId === car.id;
                  const previewing = activeCarId === car.id;
                  const canAfford = saveData.coins >= car.price;

                  return (
                    <div
                      key={car.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => {
                        onPreviewCar(car.id);
                        if (owned) onSelectCar(car.id);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onPreviewCar(car.id);
                          if (owned) onSelectCar(car.id);
                        }
                      }}
                      className={`cursor-pointer rounded-xl border-2 p-2 transition-all ${
                        previewing
                          ? 'bg-slate-900/95 border-cyan-400 shadow-lg'
                          : 'bg-slate-900/80 border-slate-700/80 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <div className="w-10 h-10 rounded-lg bg-slate-800/90 border border-slate-700/80 p-0.5 shrink-0 flex items-center justify-center">
                            <img
                              src={getCarPreviewImageUrl(car.id)}
                              alt={car.name}
                              className="w-full h-full object-contain"
                            />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1">
                              <span className="font-extrabold text-xs sm:text-sm whitespace-nowrap">{car.name}</span>
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 shrink-0">
                                {car.tagline}
                              </span>
                            </div>
                            <div className="text-[10px] text-cyan-300 mt-0.5 leading-snug">{car.passiveLabel}</div>
                          </div>
                        </div>

                        {owned ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectCar(car.id);
                            }}
                            className={`px-2 py-1 rounded-lg font-bold text-xs shrink-0 ${
                              equipped ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 hover:bg-slate-700 text-white'
                            }`}
                          >
                            {equipped ? '出战中' : '驾驶'}
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={(e) => {
                              e.stopPropagation();
                              onBuyCar(car.id);
                            }}
                            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg font-bold text-xs shrink-0 ${
                              canAfford
                                ? 'bg-amber-400 text-slate-950 hover:brightness-105'
                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            <GoldCoinIcon className="w-3.5 h-3.5" />
                            <span>{car.price}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Paint Shop — Per-car paint ownership with instant live preview */}
              <div className="rounded-xl bg-slate-900/85 border border-slate-700/80 p-2.5">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold text-slate-200">
                    车漆涂装（{displayCarSpec.name}专属 · 点击试色）
                  </span>
                  {previewPaintLocked &&
                    (!activeCarOwned ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold bg-slate-800 text-slate-400">
                        需先解锁{displayCarSpec.name}
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canBuyPreviewPaint}
                        onClick={() => onBuyPaint(activeCarId, activePaintId)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-extrabold ${
                          canBuyPreviewPaint
                            ? 'bg-amber-400 text-slate-950 hover:brightness-105'
                            : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        <GoldCoinIcon className="w-3 h-3" />
                        <span>购买 {displayPaintSpec.name} ({activePaintPrice})</span>
                      </button>
                    ))}
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                  {PAINT_CATALOG.map((paint) => {
                    const owned = isPaintUnlockedForCar(saveData, activeCarId, paint.id);
                    const isDefault = paint.id === displayCarSpec.defaultPaintId;
                    const equipped = activeCarOwned && equippedPaintForActiveCar === paint.id;
                    const previewing = activePaintId === paint.id;
                    const price = getPaintPriceForCar(activeCarId, paint.id);

                    return (
                      <button
                        key={paint.id}
                        type="button"
                        onClick={() => {
                          onPreviewPaint(paint.id);
                          if (activeCarOwned && owned) onSelectPaint(activeCarId, paint.id);
                        }}
                        className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[10px] font-bold transition-all ${
                          previewing
                            ? 'bg-cyan-500/25 border-cyan-400 text-white shadow'
                            : 'bg-slate-950/80 border-slate-700 text-slate-200 hover:border-slate-500'
                        }`}
                      >
                        <div className="flex items-center -space-x-1">
                          <span
                            className="w-4 h-4 rounded-full border border-white/85"
                            style={{ backgroundColor: paint.bodyCss }}
                          />
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-slate-950"
                            style={{ backgroundColor: paint.accentCss }}
                          />
                        </div>
                        <span className="truncate w-full text-center">{paint.name}</span>
                        <span
                          className={`text-[9px] ${
                            equipped
                              ? 'text-cyan-300'
                              : isDefault
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                          }`}
                        >
                          {equipped
                            ? '使用中'
                            : isDefault
                              ? '默认色'
                              : owned
                                ? '已拥有'
                                : previewing
                                  ? `试看·${price}币`
                                  : `${price}币`}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Upgrades for Previewed/Selected Car */}
              <div className="rounded-xl bg-slate-900/85 border border-slate-700/80 p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-extrabold text-slate-200">
                    性能强化（{displayCarSpec.name}）
                  </span>
                  <span className="text-[11px] text-slate-300">
                    极速 {Math.round(activePerf.baseSpeed * 3.05)} km/h · 耐久 {activePerf.maxHp} 格
                    {activePerf.startShield ? ' · 开局护盾' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {UPGRADE_STAT_META.map((stat) => {
                    const carOwned = saveData.unlockedCars.includes(activeCarId);
                    const lv = selectedCarUpgrades[stat.key];
                    const isMax = lv >= UPGRADE_MAX_LEVEL;
                    const cost = isMax ? 0 : UPGRADE_COSTS[lv];
                    const canBuy = carOwned && !isMax && saveData.coins >= cost;

                    return (
                      <div
                        key={stat.key}
                        className="flex items-center justify-between gap-2 rounded-lg bg-slate-950/80 border border-slate-800 px-2.5 py-1.5"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-bold">
                            <span>{stat.label}</span>
                            <span className="text-cyan-300">Lv.{lv}</span>
                          </div>
                          <div className="flex items-center gap-1 mt-1">
                            {[1, 2, 3, 4, 5].map((dot) => (
                              <span
                                key={dot}
                                className={`h-1.5 w-3.5 rounded-full ${
                                  dot <= lv ? 'bg-cyan-400' : 'bg-slate-700'
                                }`}
                              />
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          disabled={!carOwned || isMax || !canBuy}
                          onClick={() => onUpgradeStat(activeCarId, stat.key)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-bold shrink-0 ${
                            !carOwned
                              ? 'bg-slate-800 text-slate-500 cursor-not-allowed'
                              : isMax
                                ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/50'
                                : canBuy
                                  ? 'bg-amber-400 text-slate-950 hover:brightness-105'
                                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          {!carOwned ? (
                            '需先解锁'
                          ) : isMax ? (
                            '满级'
                          ) : (
                            <>
                              <GoldCoinIcon className="w-3 h-3" />
                              <span>{cost}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {activeTab === 'records' && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {[
                  { label: '累计里程', value: `${saveData.stats.totalDistanceM} m` },
                  { label: '累计金币', value: `${saveData.stats.totalCoinsEarned}` },
                  { label: '极限超车', value: `${saveData.stats.totalNearMisses} 次` },
                  { label: '历史极速', value: `${saveData.stats.topSpeedKmh} km/h` },
                  { label: '最高连击', value: `x${saveData.stats.bestCombo}` },
                  { label: '完赛场次', value: `${saveData.stats.totalRaces} 场` },
                  { label: '跳台飞跃', value: `${saveData.stats.totalRampJumps} 次` },
                  { label: '无敌撞飞', value: `${saveData.stats.totalRamSmashes} 辆` },
                  { label: '超越幽灵', value: `${saveData.stats.totalGhostBeats} 次` },
                  { label: '对局冠军', value: `${saveData.stats.totalBattleWins} 次` },
                  { label: '累计道具', value: `${saveData.stats.totalItemsUsed} 次` },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl bg-slate-900/85 border border-slate-700/80 px-2.5 py-2"
                  >
                    <div className="text-[11px] text-slate-400">{stat.label}</div>
                    <div className="text-sm font-black text-white mt-0.5 tabular-nums">
                      {stat.value}
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                {MAP_CATALOG.map((map) => {
                  const rec = saveData.mapRecords[map.id];
                  return (
                    <div
                      key={map.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/85 border border-slate-700/80 px-3 py-2 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span className="font-extrabold text-sm">{map.title}</span>
                        <div className="flex items-center gap-0.5">
                          {[1, 2, 3].map((s) => (
                            <StarBadgeIcon key={s} className="w-3.5 h-3.5" filled={(rec?.bestStars ?? 0) >= s} />
                          ))}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5 text-slate-300 tabular-nums text-[11px]">
                        <span>最快: {rec?.bestTimeSec ? `${rec.bestTimeSec.toFixed(1)}s` : '--'}</span>
                        <span>对局最佳: {rec?.battleBestRank ? `第${rec.battleBestRank}名` : '--'}</span>
                        <span>无尽: {rec?.endlessBestDistM || 0}m</span>
                        <span>通关: {rec?.clears || 0}次</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {activeTab === 'missions' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>每日训练挑战（{saveData.dailyDate}）</span>
                <span className="inline-flex items-center gap-1 text-cyan-300">
                  <Zap className="w-3.5 h-3.5" /> 完成任务赢取金币
                </span>
              </div>

              {saveData.dailyMissions.map((m) => {
                const done = m.progress >= m.target;
                const pct = Math.min(100, Math.round((m.progress / Math.max(1, m.target)) * 100));

                return (
                  <div
                    key={m.id}
                    className="flex items-center justify-between gap-3 rounded-xl bg-slate-900/85 border border-slate-700/80 px-3 py-2"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="text-xs sm:text-sm font-bold text-white">{m.title}</div>
                      <div className="flex items-center gap-2 mt-1.5">
                        <div className="h-2 flex-1 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full ${done ? 'bg-emerald-400' : 'bg-cyan-400'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <span className="text-[11px] font-bold text-slate-300 tabular-nums shrink-0">
                          {m.progress} / {m.target}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!done || m.claimed}
                      onClick={() => onClaimMission(m.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold shrink-0 ${
                        m.claimed
                          ? 'bg-slate-800 text-slate-400'
                          : done
                            ? 'bg-amber-400 text-slate-950 hover:brightness-105'
                            : 'bg-slate-800/80 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <GoldCoinIcon className="w-3.5 h-3.5" />
                      <span>{m.claimed ? '已领取' : done ? `领 ${m.rewardCoins}` : `${m.rewardCoins}`}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {activeTab === 'achievements' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-bold text-white">
                  <MedalIcon className="w-4 h-4 text-amber-300" />
                  荣誉成就勋章墙
                </span>
                <span className="text-amber-300 font-bold tabular-nums">
                  {ACHIEVEMENT_CATALOG.filter((spec) => saveData.achievements[spec.id]?.unlocked).length} /{' '}
                  {ACHIEVEMENT_CATALOG.length} 已达成
                </span>
              </div>

              {ACHIEVEMENT_CATALOG.map((spec) => {
                const entry = saveData.achievements[spec.id];
                const unlocked = Boolean(entry?.unlocked);
                const claimed = Boolean(entry?.claimed);
                const current = getAchievementMetric(saveData, spec.id);
                const shownVal = unlocked ? spec.target : Math.min(current, spec.target);
                const pct = Math.min(100, Math.round((shownVal / Math.max(1, spec.target)) * 100));

                return (
                  <div
                    key={spec.id}
                    className={`flex items-center justify-between gap-3 rounded-xl px-3 py-2 border ${
                      unlocked && !claimed
                        ? 'bg-amber-950/30 border-amber-400/80'
                        : unlocked
                          ? 'bg-slate-900/90 border-emerald-500/50'
                          : 'bg-slate-900/85 border-slate-700/80'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 flex-1 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${
                          unlocked
                            ? 'bg-amber-400/20 border-amber-400 text-amber-300'
                            : 'bg-slate-800 border-slate-700 text-slate-500'
                        }`}
                      >
                        <MedalIcon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                            {spec.title}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              claimed
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : unlocked
                                  ? 'bg-amber-400/25 text-amber-300'
                                  : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {claimed ? '已领取' : unlocked ? '待领取' : '进行中'}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-300 mt-0.5">{spec.desc}</div>
                        <div className="flex items-center gap-2 mt-1">
                          <div className="h-1.5 flex-1 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full ${unlocked ? 'bg-amber-400' : 'bg-cyan-400'}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-bold text-slate-300 tabular-nums shrink-0">
                            {shownVal} / {spec.target}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!unlocked || claimed}
                      onClick={() => onClaimAchievement(spec.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-extrabold shrink-0 ${
                        claimed
                          ? 'bg-slate-800 text-slate-400'
                          : unlocked
                            ? 'bg-amber-400 text-slate-950 hover:brightness-105'
                            : 'bg-slate-800/80 text-slate-400 cursor-not-allowed'
                      }`}
                    >
                      <GoldCoinIcon className="w-3.5 h-3.5" />
                      <span>{claimed ? '已领' : unlocked ? `领 ${spec.rewardCoins}` : `${spec.rewardCoins}`}</span>
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
