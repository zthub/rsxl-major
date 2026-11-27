import React from 'react';
import { RefreshCw, ArrowRight } from 'lucide-react';
import { ACHIEVEMENT_CATALOG, getBattleDifficultySpec, getCarSpec, getMapSpec, MAP_CATALOG } from './catalog';
import { GarageIcon, GoldCoinIcon, MapTrackIcon, MedalIcon, StarBadgeIcon, TrophyIcon } from './RacingIcons';
import { isMapUnlocked } from './storage';
import { AchievementId, MapId, RaceFinishSummary, RacingSaveData } from './types';

interface RaceResultOverlayProps {
  width: number;
  height: number;
  summary: RaceFinishSummary;
  earnedTotalCoins: number;
  isNewBestTime: boolean;
  isNewBestScore: boolean;
  newlyUnlockedMaps: MapId[];
  newlyUnlockedAchievements: AchievementId[];
  saveData: RacingSaveData;
  onRetry: () => void;
  onNextMap: (nextMapId: MapId) => void;
  onOpenGarage: () => void;
  onOpenLobby: () => void;
}

export const RaceResultOverlay: React.FC<RaceResultOverlayProps> = ({
  width,
  height,
  summary,
  earnedTotalCoins,
  isNewBestTime,
  isNewBestScore,
  newlyUnlockedMaps,
  newlyUnlockedAchievements,
  saveData,
  onRetry,
  onNextMap,
  onOpenGarage,
  onOpenLobby,
}) => {
  const mapSpec = getMapSpec(summary.mapId);
  const carSpec = getCarSpec(summary.carId);
  const currentMapIdx = MAP_CATALOG.findIndex((m) => m.id === summary.mapId);
  const nextMapSpec = currentMapIdx >= 0 && currentMapIdx + 1 < MAP_CATALOG.length ? MAP_CATALOG[currentMapIdx + 1] : null;
  const canGoNext =
    summary.outcome === 'victory' && nextMapSpec !== null && isMapUnlocked(saveData, nextMapSpec.id);

  const isCompact = height < 460;
  const isNarrow = width < 880;
  const isBattle = summary.raceMode === 'battle';
  const battleRank = summary.battleRank ?? 1;
  const battleDiffLabel = summary.battleDifficulty
    ? getBattleDifficultySpec(summary.battleDifficulty).label
    : null;

  const titleText = isBattle
    ? `${mapSpec.title} · ${
        battleRank === 1
          ? '第 1 名夺冠！'
          : battleRank === 2
            ? '第 2 名 · 荣耀亚军！'
            : battleRank === 3
              ? '第 3 名 · 勇夺季军！'
              : '第 4 名 · 再接再厉！'
      }`
    : summary.outcome === 'victory'
      ? `${mapSpec.title} · 冲线胜利！`
      : summary.outcome === 'timeout'
        ? '时间耗尽 · 挑战未完成'
        : summary.raceMode === 'endless'
          ? '无尽狂飙 · 本局结算'
          : '车辆损毁 · 挑战结束';

  return (
    <div
      style={{
        top: 66,
        bottom: 12,
        left: 12,
        right: isNarrow ? 74 : 16,
      }}
      className="absolute z-30 flex items-center justify-center pointer-events-none"
    >
      <div
        className={`pointer-events-auto w-full max-w-md max-h-full overflow-y-auto rounded-3xl bg-slate-950/90 border-2 border-white/85 text-white shadow-2xl backdrop-blur-md ${
          isCompact ? 'p-3.5 space-y-2.5' : 'p-5 space-y-4'
        }`}
      >
        <div className="text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full bg-slate-800 border border-slate-600 px-3 py-0.5 text-[11px] font-bold text-cyan-300 mb-1.5">
            <TrophyIcon className="w-3.5 h-3.5" />
            <span>
              {carSpec.name} ·{' '}
              {isBattle
                ? `道具对局 (${battleDiffLabel ?? '进阶电脑'})`
                : summary.raceMode === 'time_trial'
                  ? '限时闯关'
                  : '无尽模式'}
            </span>
          </div>
          <h3 className={`font-black ${isCompact ? 'text-base' : 'text-xl'}`}>{titleText}</h3>

          {(summary.raceMode === 'time_trial' || isBattle) && (
            <div className="flex items-center justify-center gap-2 mt-2">
              {[1, 2, 3].map((s) => (
                <StarBadgeIcon
                  key={s}
                  className={isCompact ? 'w-6 h-6' : 'w-8 h-8'}
                  filled={summary.stars >= s}
                />
              ))}
            </div>
          )}
        </div>

        {/* 4-Car Battle Podium Standings */}
        {isBattle && summary.battleStandings && summary.battleStandings.length > 0 && (
          <div className="space-y-1.5 rounded-2xl bg-slate-900/85 border border-slate-700/80 p-2.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400 px-1">
              <span>对局最终名次榜</span>
              <span>道具使用 {summary.itemsUsedCount ?? 0} 次 · 命中 {summary.itemsHitCount ?? 0} 次</span>
            </div>
            {summary.battleStandings.map((entry) => (
              <div
                key={entry.id}
                className={`flex items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-xs border ${
                  entry.isPlayer
                    ? 'bg-cyan-500/20 border-cyan-400 text-white font-black'
                    : 'bg-slate-950/60 border-slate-800 text-slate-200 font-bold'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`inline-flex items-center justify-center w-5 h-5 rounded-full text-[11px] font-black shrink-0 ${
                      entry.rank === 1
                        ? 'bg-amber-400 text-slate-950'
                        : entry.rank === 2
                          ? 'bg-slate-300 text-slate-950'
                          : entry.rank === 3
                            ? 'bg-orange-400 text-slate-950'
                            : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {entry.rank}
                  </span>
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/60"
                    style={{ backgroundColor: entry.paintCss }}
                  />
                  <span className="truncate">{entry.name}</span>
                </div>
                <div className="flex items-center gap-2 text-[11px] tabular-nums shrink-0">
                  {!entry.isPlayer && entry.mistakeCount > 0 && (
                    <span className="text-amber-300">失误 {entry.mistakeCount}次</span>
                  )}
                  <span className="text-cyan-200">{entry.finishTimeSec.toFixed(2)}s</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Summary Stats Grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2">
            <div className="text-slate-400">本局得分</div>
            <div className="flex items-center gap-1.5 font-black text-base text-white mt-0.5">
              <span>{summary.score}</span>
              {isNewBestScore && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">新纪录</span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2">
            <div className="text-slate-400">
              {summary.raceMode === 'time_trial' && summary.outcome === 'victory' ? '完赛用时' : '行驶里程'}
            </div>
            <div className="flex items-center gap-1.5 font-black text-base text-white mt-0.5">
              <span>
                {summary.raceMode === 'time_trial' && summary.outcome === 'victory'
                  ? `${summary.elapsedSec.toFixed(1)}s`
                  : `${summary.distanceM}m`}
              </span>
              {isNewBestTime && (
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-400 text-slate-950">最快</span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2">
            <div className="text-slate-400">获得金币</div>
            <div className="flex items-center gap-1 font-black text-base text-amber-300 mt-0.5">
              <GoldCoinIcon className="w-4 h-4" />
              <span>+{earnedTotalCoins}</span>
              {summary.bonusCoins > 0 && (
                <span className="text-[10px] text-slate-400 font-normal">
                  (含奖励 {summary.bonusCoins})
                </span>
              )}
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2">
            <div className="text-slate-400">极限超车 / 极速</div>
            <div className="font-black text-sm text-cyan-300 mt-0.5">
              {summary.nearMissCount} 次 · {summary.topSpeedKmh} km/h
            </div>
          </div>
        </div>

        {newlyUnlockedMaps.length > 0 && (
          <div className="rounded-xl bg-emerald-500/20 border border-emerald-400 px-3 py-2 text-xs font-bold text-emerald-200 text-center">
            解锁新赛道：{newlyUnlockedMaps.map((id) => getMapSpec(id).title).join('、')}！
          </div>
        )}

        {newlyUnlockedAchievements.length > 0 && (
          <div className="rounded-xl bg-amber-500/20 border border-amber-400 px-3 py-2 text-xs font-bold text-amber-200 flex items-center justify-center gap-1.5 flex-wrap text-center">
            <MedalIcon className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              解锁新成就：
              {newlyUnlockedAchievements
                .map((id) => ACHIEVEMENT_CATALOG.find((a) => a.id === id)?.title ?? id)
                .join('、')}
              （可在大厅“成就”页领取金币）
            </span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-cyan-400 text-slate-950 font-black text-xs sm:text-sm hover:brightness-105 active:scale-95 transition-all"
          >
            <RefreshCw className="w-4 h-4" />
            <span>再来一局</span>
          </button>

          {canGoNext && nextMapSpec ? (
            <button
              type="button"
              onClick={() => onNextMap(nextMapSpec.id)}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-emerald-400 text-slate-950 font-black text-xs sm:text-sm hover:brightness-105 active:scale-95 transition-all"
            >
              <span>下一关 · {nextMapSpec.title}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenGarage}
              className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-black text-xs sm:text-sm hover:brightness-105 active:scale-95 transition-all"
            >
              <GarageIcon className="w-4 h-4" />
              <span>车库升级</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenGarage}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
          >
            <GarageIcon className="w-4 h-4" />
            <span>车辆与涂装</span>
          </button>

          <button
            type="button"
            onClick={onOpenLobby}
            className="inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs"
          >
            <MapTrackIcon className="w-4 h-4" />
            <span>返回大厅</span>
          </button>
        </div>
      </div>
    </div>
  );
};
