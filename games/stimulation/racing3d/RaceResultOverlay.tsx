import React from 'react';
import { RefreshCw, ArrowRight } from 'lucide-react';
import { getCarSpec, getMapSpec, MAP_CATALOG } from './catalog';
import { GarageIcon, GoldCoinIcon, MapTrackIcon, StarBadgeIcon, TrophyIcon } from './RacingIcons';
import { isMapUnlocked } from './storage';
import { MapId, RaceFinishSummary, RacingSaveData } from './types';

interface RaceResultOverlayProps {
  width: number;
  height: number;
  summary: RaceFinishSummary;
  earnedTotalCoins: number;
  isNewBestTime: boolean;
  isNewBestScore: boolean;
  newlyUnlockedMaps: MapId[];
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

  const titleText =
    summary.outcome === 'victory'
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
            <span>{carSpec.name} · {summary.raceMode === 'time_trial' ? '限时闯关' : '无尽模式'}</span>
          </div>
          <h3 className={`font-black ${isCompact ? 'text-base' : 'text-xl'}`}>{titleText}</h3>

          {summary.raceMode === 'time_trial' && (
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
