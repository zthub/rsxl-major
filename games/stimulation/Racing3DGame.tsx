import React, { useEffect, useRef, useState } from 'react';
import { Heart, Shield, Timer, Zap } from 'lucide-react';
import { GameComponentProps } from '../../types';
import { gameHudStyle } from '../../utils/gameUiSafeArea';
import { BATTLE_ITEM_META } from './racing3d/catalog';
import { LobbyOverlay, LobbyTab } from './racing3d/LobbyOverlay';
import { Racing3DEngine } from './racing3d/Racing3DEngine';
import { RaceResultOverlay } from './racing3d/RaceResultOverlay';
import {
  AccelTurboIcon,
  BattleItemIcon,
  BrakePedalIcon,
  FlagIcon,
  GoldCoinIcon,
  SteerLeftIcon,
  SteerRightIcon,
} from './racing3d/RacingIcons';
import {
  buyCar,
  buyCarPaint,
  claimAchievement,
  claimDailyMission,
  getCarSelectedPaint,
  loadSaveData,
  recordRaceFinish,
  RecordFinishResult,
  selectBattleDifficulty,
  selectCar,
  selectCarPaint,
  selectMap,
  selectMode,
  unlockMapWithCoins,
  upgradeCarStat,
} from './racing3d/storage';
import {
  AchievementId,
  BattleDifficulty,
  CarId,
  HudSnapshot,
  MapId,
  PaintId,
  PLAYER_X_LIMIT,
  RaceFinishSummary,
  RaceLoadoutConfig,
  RaceMode,
  RacingSaveData,
  UpgradeStatKey,
} from './racing3d/types';

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (ms: number) => void;
  }
}

const INITIAL_HUD: HudSnapshot = {
  phase: 'lobby',
  raceMode: 'time_trial',
  mapTitle: '霓虹高架',
  carTitle: '疾风 GT',
  speedKmh: 116,
  hp: 3,
  maxHp: 3,
  shield: false,
  nitro: 50,
  isBoosting: false,
  stage: 1,
  distanceM: 0,
  targetDistanceM: 1500,
  timeLeftSec: 34,
  elapsedSec: 0,
  coinsCollected: 0,
  combo: 0,
  score: 0,
  bannerText: null,
  bannerKind: null,
  hitFlash: 0,
  magnetSec: 0,
  ramSec: 0,
  doubleCoinSec: 0,
  isAirborne: false,
  ghostDeltaM: null,
  battleDifficulty: 'normal',
  battleRank: null,
  battleTotalRacers: 4,
  itemSlots: [null, null],
  itemRouletteActive: false,
  angelSec: 0,
  turboSec: 0,
  stunnedSec: 0,
  incomingAlert: null,
  lockedTargetName: null,
  battleRacers: [],
  battleCountdownValue: null,
};

interface FinishState extends RecordFinishResult {
  summary: RaceFinishSummary;
}

function buildLoadout(data: RacingSaveData): RaceLoadoutConfig {
  return {
    carId: data.selectedCarId,
    paintId: getCarSelectedPaint(data, data.selectedCarId),
    mapId: data.selectedMapId,
    raceMode: data.selectedMode,
    battleDifficulty: data.selectedBattleDifficulty,
    upgrades: data.carUpgrades[data.selectedCarId],
  };
}

export const Racing3DGame: React.FC<GameComponentProps> = ({
  width,
  height,
  isPlaying,
  onScore,
}) => {
  const bgCanvasRef = useRef<HTMLCanvasElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Racing3DEngine | null>(null);

  const [saveData, setSaveData] = useState<RacingSaveData>(() => loadSaveData());
  const saveRef = useRef<RacingSaveData>(saveData);
  saveRef.current = saveData;

  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('maps');
  const [previewState, setPreviewState] = useState<{
    carId: CarId | null;
    paintId: PaintId | null;
    mapId: MapId | null;
  }>({ carId: null, paintId: null, mapId: null });
  const [finishState, setFinishState] = useState<FinishState | null>(null);

  const onScoreRef = useRef(onScore);
  onScoreRef.current = onScore;

  const initialDimsRef = useRef({ width, height });
  const initialLoadoutRef = useRef<RaceLoadoutConfig>(buildLoadout(saveData));

  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [showControlHint, setShowControlHint] = useState(true);

  const leftPointersRef = useRef<Set<number>>(new Set());
  const rightPointersRef = useRef<Set<number>>(new Set());
  const accelPointersRef = useRef<Set<number>>(new Set());
  const brakePointersRef = useRef<Set<number>>(new Set());
  const [activeBtns, setActiveBtns] = useState({
    left: false,
    right: false,
    accel: false,
    brake: false,
  });

  const dragRef = useRef<{
    pointerId: number | null;
    startClientX: number;
    startCarX: number;
  }>({
    pointerId: null,
    startClientX: 0,
    startCarX: 0,
  });

  // Instantiate Racing3DEngine once on mount
  useEffect(() => {
    const bgCanvas = bgCanvasRef.current;
    const glCanvas = glCanvasRef.current;
    if (!bgCanvas || !glCanvas) return;

    let engine: Racing3DEngine | null = null;
    try {
      engine = new Racing3DEngine(
        bgCanvas,
        glCanvas,
        initialDimsRef.current.width,
        initialDimsRef.current.height,
        initialLoadoutRef.current,
        {
          onScore: (pts) => onScoreRef.current(pts),
          onRaceFinish: (summary) => {
            const result = recordRaceFinish(saveRef.current, summary);
            setSaveData(result.save);
            setFinishState({ ...result, summary });
          },
          onHudUpdate: (nextHud) => setHud(nextHud),
        },
      );
      engineRef.current = engine;
      window.render_game_to_text = () => engine?.renderGameToText() ?? '{}';
      window.advanceTime = (ms: number) => engine?.advanceTime(ms);
    } catch (err) {
      console.error('[Racing3DGame] Failed to initialize 3D engine:', err);
      setWebglError('当前浏览器环境暂不支持 WebGL 3D 渲染，请尝试更新浏览器或开启硬件加速。');
    }

    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
      engine?.dispose();
      engineRef.current = null;
    };
  }, []);

  // Sync loadout & live preview changes (car, paint, map, mode, upgrades) to 3D showroom
  useEffect(() => {
    if (hud.phase !== 'lobby') return;
    const carId = previewState.carId ?? saveData.selectedCarId;
    engineRef.current?.applyLoadout({
      carId,
      paintId: previewState.paintId ?? getCarSelectedPaint(saveData, carId),
      mapId: previewState.mapId ?? saveData.selectedMapId,
      raceMode: saveData.selectedMode,
      battleDifficulty: saveData.selectedBattleDifficulty,
      upgrades: saveData.carUpgrades[carId],
    });
  }, [saveData, previewState, hud.phase]);

  // Respond to container resize without resetting progress
  useEffect(() => {
    engineRef.current?.resize(width, height);
  }, [width, height]);

  // Pause / resume simulation without resetting progress
  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setPlaying(isPlaying);

    if (!isPlaying) {
      leftPointersRef.current.clear();
      rightPointersRef.current.clear();
      accelPointersRef.current.clear();
      brakePointersRef.current.clear();
      dragRef.current.pointerId = null;
      setActiveBtns({ left: false, right: false, accel: false, brake: false });
      engine.setInput({
        left: false,
        right: false,
        accelerate: false,
        brake: false,
        nitroPressed: false,
        dragTargetX: null,
      });
    }
  }, [isPlaying]);

  // Auto-hide bottom control hint after 4 seconds of active racing (starts after 3-2-1 countdown)
  useEffect(() => {
    if (!isPlaying || hud.phase !== 'racing' || !showControlHint || hud.battleCountdownValue !== null) {
      return;
    }
    const timer = window.setTimeout(() => setShowControlHint(false), 4000);
    return () => window.clearTimeout(timer);
  }, [isPlaying, hud.phase, showControlHint, hud.battleCountdownValue]);

  // Keyboard controls
  useEffect(() => {
    const pressed = new Set<string>();

    const syncKeyboard = () => {
      const engine = engineRef.current;
      if (!engine) return;
      const accelPressed = pressed.has('ArrowUp') || pressed.has('KeyW');
      const nitroKey = pressed.has('Space') || pressed.has('ShiftLeft') || pressed.has('ShiftRight');
      engine.setInput({
        left: pressed.has('ArrowLeft') || pressed.has('KeyA'),
        right: pressed.has('ArrowRight') || pressed.has('KeyD'),
        accelerate: accelPressed,
        brake: pressed.has('ArrowDown') || pressed.has('KeyS'),
        nitroPressed: nitroKey,
      });
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'Space'
      ) {
        if (isPlaying && hud.phase === 'racing') e.preventDefault();
      }
      if (!isPlaying || hud.phase !== 'racing') return;
      if (!e.repeat && (e.code === 'KeyE' || e.code === 'KeyF' || e.code === 'KeyX')) {
        engineRef.current?.useBattleItem();
      }
      pressed.add(e.code);
      syncKeyboard();
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      pressed.delete(e.code);
      syncKeyboard();
    };

    const handleBlur = () => {
      pressed.clear();
      syncKeyboard();
    };

    window.addEventListener('keydown', handleKeyDown, { passive: false });
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, [isPlaying, hud.phase]);

  const trySetPointerCapture = (el: Element, pointerId: number) => {
    try {
      el.setPointerCapture(pointerId);
    } catch {
      // Ignore synthetic events or environments without pointer capture support
    }
  };

  // Canvas pointer drag steering
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPlaying || hud.phase !== 'racing' || !engineRef.current) return;
    if (dragRef.current.pointerId !== null) return;
    trySetPointerCapture(e.currentTarget, e.pointerId);
    dragRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startCarX: engineRef.current.getPlayerX(),
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isPlaying || hud.phase !== 'racing' || !engineRef.current) return;
    if (dragRef.current.pointerId !== e.pointerId) return;

    const deltaX = e.clientX - dragRef.current.startClientX;
    const fullSwipePx = Math.max(100, width * 0.32);
    const targetX = dragRef.current.startCarX + (deltaX / fullSwipePx) * PLAYER_X_LIMIT;
    engineRef.current.setInput({ dragTargetX: targetX });
  };

  const handleCanvasPointerEnd = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current.pointerId !== e.pointerId) return;
    dragRef.current.pointerId = null;
    engineRef.current?.setInput({ dragTargetX: null });
  };

  // Multi-touch button binding helper
  const makeButtonHandlers = (
    key: 'left' | 'right' | 'accel' | 'brake',
    pointerSetRef: React.MutableRefObject<Set<number>>,
  ) => {
    const syncBtn = () => {
      const active = pointerSetRef.current.size > 0;
      setActiveBtns((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
      if (key === 'accel') {
        engineRef.current?.setInput({ accelerate: active, nitroPressed: active });
      } else {
        engineRef.current?.setInput({ [key]: active });
      }
    };

    return {
      onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        if (!isPlaying || hud.phase !== 'racing') return;
        trySetPointerCapture(e.currentTarget, e.pointerId);
        pointerSetRef.current.add(e.pointerId);
        syncBtn();
      },
      onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        pointerSetRef.current.delete(e.pointerId);
        syncBtn();
      },
      onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        pointerSetRef.current.delete(e.pointerId);
        syncBtn();
      },
      onLostPointerCapture: () => {
        pointerSetRef.current.clear();
        syncBtn();
      },
    };
  };

  const leftBtnProps = makeButtonHandlers('left', leftPointersRef);
  const rightBtnProps = makeButtonHandlers('right', rightPointersRef);
  const accelBtnProps = makeButtonHandlers('accel', accelPointersRef);
  const brakeBtnProps = makeButtonHandlers('brake', brakePointersRef);

  const handleStartRace = (overrideSave?: RacingSaveData) => {
    const src = overrideSave ?? saveRef.current;
    setPreviewState({ carId: null, paintId: null, mapId: null });
    setFinishState(null);
    setShowControlHint(true);
    engineRef.current?.startRace(buildLoadout(src));
  };

  const handleOpenLobby = (tab: LobbyTab) => {
    setPreviewState({ carId: null, paintId: null, mapId: null });
    setFinishState(null);
    setLobbyTab(tab);
    engineRef.current?.enterLobby();
  };

  const handlePreviewCar = (carId: CarId) =>
    setPreviewState((prev) => ({ ...prev, carId, paintId: null }));
  const handlePreviewPaint = (paintId: PaintId) =>
    setPreviewState((prev) => ({ ...prev, paintId }));
  const handlePreviewMap = (mapId: MapId) =>
    setPreviewState((prev) => ({ ...prev, mapId }));

  const handleSelectMap = (mapId: MapId) => {
    setPreviewState((prev) => ({ ...prev, mapId: null }));
    setSaveData((prev) => selectMap(prev, mapId));
  };
  const handleUnlockMapWithCoins = (mapId: MapId) => {
    setPreviewState((prev) => ({ ...prev, mapId: null }));
    setSaveData((prev) => unlockMapWithCoins(prev, mapId));
  };
  const handleSelectMode = (mode: RaceMode) => setSaveData((prev) => selectMode(prev, mode));
  const handleSelectBattleDifficulty = (difficulty: BattleDifficulty) =>
    setSaveData((prev) => selectBattleDifficulty(prev, difficulty));
  const handleSelectCar = (carId: CarId) => {
    setPreviewState((prev) => ({ ...prev, carId: null, paintId: null }));
    setSaveData((prev) => selectCar(prev, carId));
  };
  const handleBuyCar = (carId: CarId) => {
    setPreviewState((prev) => ({ ...prev, carId: null, paintId: null }));
    setSaveData((prev) => buyCar(prev, carId));
  };
  const handleSelectPaint = (carId: CarId, paintId: PaintId) => {
    setPreviewState((prev) => ({ ...prev, paintId: null }));
    setSaveData((prev) => selectCarPaint(prev, carId, paintId));
  };
  const handleBuyPaint = (carId: CarId, paintId: PaintId) => {
    setPreviewState((prev) => ({ ...prev, paintId: null }));
    setSaveData((prev) => buyCarPaint(prev, carId, paintId));
  };
  const handleUpgradeStat = (carId: CarId, stat: UpgradeStatKey) =>
    setSaveData((prev) => upgradeCarStat(prev, carId, stat));
  const handleClaimMission = (missionId: string) => setSaveData((prev) => claimDailyMission(prev, missionId));
  const handleClaimAchievement = (id: AchievementId) => setSaveData((prev) => claimAchievement(prev, id));

  const isCompactLandscape = height < 430;
  const isNarrowPortrait = width < 520;
  const nitroReady = hud.nitro >= 25 || hud.isBoosting;
  const bannerTop = isCompactLandscape
    ? hud.raceMode === 'battle'
      ? 144
      : 128
    : isNarrowPortrait
      ? hud.raceMode === 'battle'
        ? 204
        : 186
      : width < 1100
        ? hud.raceMode === 'battle'
          ? 162
          : 142
        : 84;

  // Circular SVG ring math for center Accelerate/Nitro button
  const ringRadius = 21;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const nitroOffset = ringCircumference * (1 - Math.max(0, Math.min(100, hud.nitro)) / 100);

  if (webglError) {
    return (
      <div className="relative w-full h-full flex items-center justify-center bg-slate-950 text-white p-6 text-center">
        <div className="max-w-sm rounded-2xl bg-slate-900 border border-slate-700 p-6 shadow-xl">
          <p className="text-base font-bold mb-2">3D 引擎初始化失败</p>
          <p className="text-sm text-slate-300">{webglError}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden select-none touch-none">
      {/* Bottom Layer: Unified Amblyopia Grating Background */}
      <canvas ref={bgCanvasRef} className="absolute inset-0 block pointer-events-none z-0" />

      {/* Top Layer: Transparent 3D Racing Scene */}
      <canvas
        ref={glCanvasRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerEnd}
        onPointerCancel={handleCanvasPointerEnd}
        className="absolute inset-0 block touch-none z-10 cursor-ew-resize"
      />

      {/* Crash Red Hit-Flash Vignette */}
      {hud.hitFlash > 0.01 && (
        <div
          className="absolute inset-0 pointer-events-none z-[15]"
          style={{
            boxShadow: `inset 0 0 88px rgba(239, 68, 68, ${Math.min(0.85, hud.hitFlash * 0.78)})`,
          }}
        />
      )}

      {/* Lobby Overlay (when phase === 'lobby' and user has clicked Start Training) */}
      {isPlaying && hud.phase === 'lobby' && (
        <LobbyOverlay
          width={width}
          height={height}
          saveData={saveData}
          activeTab={lobbyTab}
          previewCarId={previewState.carId}
          previewPaintId={previewState.paintId}
          previewMapId={previewState.mapId}
          onTabChange={setLobbyTab}
          onPreviewCar={handlePreviewCar}
          onPreviewPaint={handlePreviewPaint}
          onPreviewMap={handlePreviewMap}
          onSelectMap={handleSelectMap}
          onUnlockMapWithCoins={handleUnlockMapWithCoins}
          onSelectMode={handleSelectMode}
          onSelectBattleDifficulty={handleSelectBattleDifficulty}
          onSelectCar={handleSelectCar}
          onBuyCar={handleBuyCar}
          onSelectPaint={handleSelectPaint}
          onBuyPaint={handleBuyPaint}
          onUpgradeStat={handleUpgradeStat}
          onClaimMission={handleClaimMission}
          onClaimAchievement={handleClaimAchievement}
          onStartRace={() => handleStartRace()}
        />
      )}

      {/* Result Overlay */}
      {hud.phase === 'result' && finishState && (
        <RaceResultOverlay
          width={width}
          height={height}
          summary={finishState.summary}
          earnedTotalCoins={finishState.earnedTotalCoins}
          isNewBestTime={finishState.isNewBestTime}
          isNewBestScore={finishState.isNewBestScore}
          newlyUnlockedMaps={finishState.newlyUnlockedMaps}
          newlyUnlockedAchievements={finishState.newlyUnlockedAchievements}
          saveData={saveData}
          onRetry={() => handleStartRace()}
          onNextMap={(nextMapId) => {
            const nextSave = selectMap(saveRef.current, nextMapId);
            setSaveData(nextSave);
            handleStartRace(nextSave);
          }}
          onOpenGarage={() => handleOpenLobby('garage')}
          onOpenLobby={() => handleOpenLobby('maps')}
        />
      )}

      {/* Racing Safe-Area HUD */}
      {hud.phase === 'racing' && (
        <div
          style={{
            ...gameHudStyle(),
            maxWidth: isNarrowPortrait ? Math.max(180, width - 96) : undefined,
          }}
          className={`absolute z-20 pointer-events-none bg-slate-950/90 border-2 border-white/85 text-white rounded-2xl shadow-xl backdrop-blur-sm ${
            isCompactLandscape ? 'px-3 py-1.5' : 'px-3.5 py-2.5'
          }`}
        >
          <div
            className={`flex flex-wrap items-center ${
              isCompactLandscape ? 'gap-2 text-xs' : 'gap-2.5 text-xs sm:text-sm'
            }`}
          >
            {/* HP Hearts + Shield OR Battle Live Rank Badge */}
            {hud.raceMode === 'battle' ? (
              <div className="inline-flex items-center gap-1.5">
                <span
                  className={`rounded-lg px-2 py-0.5 font-black tabular-nums border ${
                    hud.battleRank === 1
                      ? 'bg-amber-400 text-slate-950 border-white'
                      : hud.battleRank === 2
                        ? 'bg-cyan-400/25 text-cyan-200 border-cyan-300'
                        : 'bg-slate-800 text-white border-slate-600'
                  }`}
                >
                  第 {hud.battleRank ?? 1}/{hud.battleTotalRacers} 名
                </span>
                {hud.angelSec > 0 && (
                  <span className="inline-flex items-center gap-0.5 rounded-full bg-cyan-400/25 border border-cyan-300 px-1.5 py-0.5 text-[10px] font-bold text-cyan-200">
                    <Shield className="w-3 h-3" /> 天使
                  </span>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1" aria-label={`生命值 ${hud.hp}/${hud.maxHp}`}>
                {Array.from({ length: hud.maxHp }).map((_, idx) => (
                  <Heart
                    key={idx}
                    className={`${isCompactLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'} ${
                      idx < hud.hp ? 'text-rose-400 fill-rose-400' : 'text-slate-600'
                    }`}
                  />
                ))}
                {hud.shield && (
                  <span className="ml-0.5 inline-flex items-center gap-0.5 rounded-full bg-emerald-500/25 border border-emerald-400 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                    <Shield className="w-3 h-3" /> 盾
                  </span>
                )}
              </div>
            )}

            <span className="text-slate-500">|</span>

            {/* Speed & Timer or Stage */}
            <div className="flex items-center gap-2 font-bold tabular-nums">
              <span className={hud.isBoosting ? 'text-cyan-300' : 'text-white'}>
                {hud.speedKmh} <span className="text-[10px] font-normal text-slate-300">km/h</span>
              </span>

              {hud.raceMode === 'time_trial' && hud.timeLeftSec !== null ? (
                <>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[11px] font-black border ${
                      hud.timeLeftSec < 8
                        ? 'bg-rose-500/30 border-rose-400 text-rose-200 animate-pulse'
                        : 'bg-cyan-500/25 border-cyan-400/60 text-cyan-200'
                    }`}
                  >
                    <Timer className="w-3 h-3" /> {hud.timeLeftSec.toFixed(1)}s
                  </span>
                  <span className="inline-flex items-center gap-0.5 text-slate-200 text-[11px]">
                    <FlagIcon className="w-3 h-3 text-amber-300" />
                    {hud.distanceM}/{hud.targetDistanceM}m
                  </span>
                </>
              ) : hud.raceMode === 'battle' && hud.targetDistanceM !== null ? (
                <span className="inline-flex items-center gap-0.5 text-slate-200 text-[11px]">
                  <FlagIcon className="w-3 h-3 text-amber-300" />
                  {hud.distanceM}/{hud.targetDistanceM}m
                </span>
              ) : (
                <>
                  <span className="rounded-md bg-cyan-500/25 border border-cyan-400/60 px-1.5 py-0.5 text-[11px] text-cyan-200">
                    第{hud.stage}关
                  </span>
                  <span className="text-slate-200">{hud.distanceM}m</span>
                </>
              )}

              <span className="inline-flex items-center gap-0.5 text-amber-300 text-[11px] font-extrabold">
                <GoldCoinIcon className="w-3.5 h-3.5" />
                {hud.coinsCollected}
              </span>
            </div>

            {hud.combo >= 2 && (
              <span className="rounded-full bg-amber-400 text-slate-950 px-2 py-0.5 text-[11px] font-extrabold shadow">
                x{hud.combo} 连击
              </span>
            )}
          </div>

          {/* Compact Nitro Bar */}
          <div className={`flex items-center gap-2 ${isCompactLandscape ? 'mt-1' : 'mt-1.5'}`}>
            <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-cyan-300 shrink-0">
              <Zap className="w-3 h-3 fill-cyan-300" /> 氮气
            </span>
            <div className="h-2 flex-1 min-w-[78px] rounded-full bg-slate-800 overflow-hidden border border-slate-600/80">
              <div
                className={`h-full transition-all duration-75 ${
                  hud.isBoosting
                    ? 'bg-gradient-to-r from-cyan-300 via-sky-400 to-amber-300'
                    : nitroReady
                      ? 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                      : 'bg-slate-400'
                }`}
                style={{ width: `${Math.max(0, Math.min(100, hud.nitro))}%` }}
              />
            </div>
            <span className="text-[10px] font-bold tabular-nums text-slate-200 w-7 text-right">
              {hud.nitro}%
            </span>
          </div>

          {/* 4-Racer Battle Track Mini Progress Strip */}
          {hud.raceMode === 'battle' && hud.battleRacers.length > 0 && (
            <div className="mt-1.5 flex items-center gap-2">
              <span className="text-[10px] font-bold text-slate-400 shrink-0">赛况</span>
              <div className="relative h-2 flex-1 min-w-[110px] rounded-full bg-slate-800 border border-slate-700">
                {hud.battleRacers.map((racer) => (
                  <span
                    key={racer.id}
                    title={racer.name}
                    className={`absolute top-1/2 -translate-y-1/2 -translate-x-1/2 rounded-full transition-all duration-100 ${
                      racer.isPlayer ? 'w-3 h-3 ring-2 ring-white z-10' : 'w-2.5 h-2.5 border border-slate-950'
                    } ${racer.stunned ? 'opacity-60' : 'opacity-100'}`}
                    style={{
                      left: `${Math.max(4, Math.min(96, racer.progress * 100))}%`,
                      backgroundColor: racer.colorCss,
                    }}
                  />
                ))}
              </div>
              <FlagIcon className="w-3 h-3 text-amber-300 shrink-0" />
            </div>
          )}

          {/* Active Phase-2 & Battle Buffs / Warnings / Ghost Delta Pills */}
          {(hud.magnetSec > 0 ||
            hud.ramSec > 0 ||
            hud.doubleCoinSec > 0 ||
            hud.angelSec > 0 ||
            hud.turboSec > 0 ||
            hud.lockedTargetName !== null ||
            hud.incomingAlert !== null ||
            hud.isAirborne ||
            hud.ghostDeltaM !== null) && (
            <div className="flex flex-wrap items-center gap-1 mt-1.5">
              {hud.angelSec > 0 && (
                <span className="rounded-full bg-cyan-400/25 border border-cyan-300/85 px-2 py-0.5 text-[10px] font-extrabold text-cyan-200 tabular-nums">
                  天使护盾 {hud.angelSec.toFixed(1)}s
                </span>
              )}
              {hud.turboSec > 0 && (
                <span className="rounded-full bg-orange-400/25 border border-orange-300/85 px-2 py-0.5 text-[10px] font-extrabold text-orange-200 tabular-nums">
                  超级加速 {hud.turboSec.toFixed(1)}s
                </span>
              )}
              {hud.lockedTargetName && (
                <span className="rounded-full bg-rose-500/25 border border-rose-400/85 px-2 py-0.5 text-[10px] font-extrabold text-rose-200">
                  锁定: {hud.lockedTargetName}
                </span>
              )}
              {hud.incomingAlert && (
                <span className="rounded-full bg-rose-600/90 border border-white px-2 py-0.5 text-[10px] font-black text-white animate-pulse">
                  {hud.incomingAlert}
                </span>
              )}
              {hud.magnetSec > 0 && (
                <span className="rounded-full bg-fuchsia-500/25 border border-fuchsia-400/80 px-2 py-0.5 text-[10px] font-extrabold text-fuchsia-200 tabular-nums">
                  磁铁 {hud.magnetSec.toFixed(1)}s
                </span>
              )}
              {hud.ramSec > 0 && (
                <span className="rounded-full bg-amber-400/25 border border-amber-300/85 px-2 py-0.5 text-[10px] font-extrabold text-amber-200 tabular-nums">
                  无敌撞击 {hud.ramSec.toFixed(1)}s
                </span>
              )}
              {hud.doubleCoinSec > 0 && (
                <span className="rounded-full bg-yellow-400/25 border border-yellow-300/85 px-2 py-0.5 text-[10px] font-extrabold text-yellow-200 tabular-nums">
                  金币×2 {hud.doubleCoinSec.toFixed(1)}s
                </span>
              )}
              {hud.isAirborne && (
                <span className="rounded-full bg-sky-400/25 border border-sky-300/85 px-2 py-0.5 text-[10px] font-extrabold text-sky-200">
                  凌空飞跃
                </span>
              )}
              {hud.ghostDeltaM !== null && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold border tabular-nums ${
                    hud.ghostDeltaM >= 0
                      ? 'bg-emerald-500/20 border-emerald-400/80 text-emerald-200'
                      : 'bg-cyan-500/20 border-cyan-400/80 text-cyan-200'
                  }`}
                >
                  {hud.ghostDeltaM >= 0
                    ? `领先幽灵 +${Math.round(hud.ghostDeltaM)}m`
                    : `落后幽灵 ${Math.abs(Math.round(hud.ghostDeltaM))}m`}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Battle Mode 3 · 2 · 1 · GO! Starting Light Countdown */}
      {hud.phase === 'racing' && hud.battleCountdownValue !== null && (
        <div
          style={{
            top: isCompactLandscape ? 72 : isNarrowPortrait ? 196 : 116,
          }}
          data-testid="battle-countdown-overlay"
          className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-col items-center"
        >
          <div
            className={`rounded-2xl bg-slate-950/90 border-2 border-white/85 shadow-2xl backdrop-blur-md flex flex-col items-center ${
              isCompactLandscape ? 'px-5 py-2' : 'px-7 py-3.5'
            }`}
          >
            {/* 3-Light Starting Gantry */}
            <div className="flex items-center gap-2.5 mb-1.5 px-3 py-1 rounded-full bg-slate-900 border border-slate-700">
              {[3, 2, 1].map((stage) => {
                const isGo = hud.battleCountdownValue === 0;
                const litRed = !isGo && (hud.battleCountdownValue ?? 4) <= stage;
                return (
                  <span
                    key={stage}
                    className={`rounded-full border ${
                      isCompactLandscape ? 'w-3.5 h-3.5' : 'w-4 h-4'
                    } ${
                      isGo
                        ? 'bg-emerald-400 border-emerald-200 shadow-lg shadow-emerald-400/60'
                        : litRed
                          ? stage === 1
                            ? 'bg-amber-400 border-amber-200 shadow-lg shadow-amber-400/60'
                            : 'bg-rose-500 border-rose-200 shadow-lg shadow-rose-500/60'
                          : 'bg-slate-800 border-slate-600'
                    }`}
                  />
                );
              })}
            </div>

            <div
              className={`font-black tabular-nums tracking-tight leading-none ${
                isCompactLandscape ? 'text-4xl' : 'text-6xl sm:text-7xl'
              } ${
                hud.battleCountdownValue === 0
                  ? 'text-emerald-300'
                  : hud.battleCountdownValue === 1
                    ? 'text-amber-300'
                    : 'text-white'
              }`}
            >
              {hud.battleCountdownValue === 0 ? 'GO!' : hud.battleCountdownValue}
            </div>

            <div
              className={`mt-1.5 text-[11px] sm:text-xs font-bold whitespace-nowrap ${
                hud.battleCountdownValue === 0 && hud.bannerText ? 'text-amber-300' : 'text-cyan-200'
              }`}
            >
              {hud.battleCountdownValue === 0
                ? hud.bannerText ?? '全速冲刺!'
                : '倒计时结束瞬间按加速触发完美起步'}
            </div>
          </div>
        </div>
      )}

      {/* Transient Event Banner */}
      {hud.phase === 'racing' && hud.bannerText && hud.battleCountdownValue === null && (
        <div
          style={{ top: bannerTop }}
          className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none"
        >
          <div
            className={`px-4 py-1.5 rounded-full font-extrabold text-xs sm:text-sm shadow-lg border-2 whitespace-nowrap ${
              hud.bannerKind === 'warn'
                ? 'bg-rose-600/90 border-white text-white'
                : hud.bannerKind === 'bonus'
                  ? 'bg-amber-400/95 border-slate-950 text-slate-950'
                  : 'bg-cyan-500/90 border-white text-slate-950'
            }`}
          >
            {hud.bannerText}
          </div>
        </div>
      )}

      {/* Ergonomic Controls (only during active racing) */}
      {hud.phase === 'racing' && (
        <>
          {/* Far-Left Steering Pad */}
          <div className="absolute left-3 sm:left-5 bottom-4 z-20 pointer-events-auto">
            <button
              type="button"
              aria-label="向左变道"
              {...leftBtnProps}
              className={`${
                isCompactLandscape
                  ? 'w-14 h-14'
                  : isNarrowPortrait
                    ? 'w-16 h-16'
                    : 'w-20 h-20'
              } rounded-2xl border-2 border-white/90 flex items-center justify-center shadow-2xl backdrop-blur-sm transition-transform active:scale-95 ${
                activeBtns.left
                  ? 'bg-cyan-400 text-slate-950 scale-95 shadow-cyan-400/50'
                  : 'bg-slate-950/85 text-cyan-300 hover:bg-slate-900/95'
              }`}
            >
              <SteerLeftIcon className={isCompactLandscape ? 'w-7 h-7' : 'w-9 h-9 sm:w-10 sm:h-10'} />
            </button>
          </div>

          {/* Bottom-Center Brake + Accelerate/Nitro Pads */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 bottom-4 z-20 flex items-end pointer-events-auto ${
              isCompactLandscape ? 'gap-2.5' : isNarrowPortrait ? 'gap-2.5' : 'gap-4'
            }`}
          >
            {/* Brake Pad */}
            <button
              type="button"
              aria-label="减速"
              {...brakeBtnProps}
              className={`${
                isCompactLandscape
                  ? 'w-[68px] h-14'
                  : isNarrowPortrait
                    ? 'w-[70px] h-14'
                    : 'w-24 h-16'
              } rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-2xl backdrop-blur-sm transition-transform active:scale-95 ${
                activeBtns.brake
                  ? 'bg-rose-500 border-white text-white scale-95'
                  : 'bg-slate-950/80 border-rose-400/85 text-rose-300 hover:bg-slate-900/90'
              }`}
            >
              <BrakePedalIcon className={isCompactLandscape ? 'w-6 h-6' : 'w-7 h-7'} />
              <span className="text-[10px] font-extrabold leading-none">减速</span>
            </button>

            {/* Accelerate / Nitro Pad with Live Nitro Charge Ring */}
            <button
              type="button"
              aria-label="加速与氮气"
              {...accelBtnProps}
              className={`relative ${
                isCompactLandscape
                  ? 'w-[86px] h-14'
                  : isNarrowPortrait
                    ? 'w-[88px] h-16'
                    : 'w-28 h-20'
              } rounded-2xl border-2 flex items-center justify-center gap-1.5 shadow-2xl backdrop-blur-sm transition-transform active:scale-95 ${
                hud.isBoosting || activeBtns.accel
                  ? 'bg-gradient-to-br from-amber-300 to-cyan-400 border-white text-slate-950 scale-95'
                  : nitroReady
                    ? 'bg-slate-950/85 border-cyan-300 text-cyan-300'
                    : 'bg-slate-950/80 border-white/80 text-sky-200'
              }`}
            >
              {/* Circular SVG Nitro Gauge */}
              <div className="relative flex items-center justify-center">
                <svg
                  className={isCompactLandscape ? 'w-9 h-9 -rotate-90' : 'w-11 h-11 -rotate-90'}
                  viewBox="0 0 48 48"
                  aria-hidden="true"
                >
                  <circle
                    cx="24"
                    cy="24"
                    r={ringRadius}
                    fill="none"
                    stroke="currentColor"
                    strokeOpacity="0.2"
                    strokeWidth="3.5"
                  />
                  <circle
                    cx="24"
                    cy="24"
                    r={ringRadius}
                    fill="none"
                    stroke={hud.isBoosting ? '#0F172A' : nitroReady ? '#22D3EE' : '#94A3B8'}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={nitroOffset}
                  />
                </svg>
                <AccelTurboIcon
                  className={`absolute ${isCompactLandscape ? 'w-5 h-5' : 'w-6 h-6'}`}
                />
              </div>

              <div className="flex flex-col items-start leading-tight">
                <span className="text-[11px] sm:text-xs font-black">加速</span>
                <span className="text-[10px] font-bold opacity-90 tabular-nums">{hud.nitro}%</span>
              </div>
            </button>
          </div>

          {/* Battle Mode Dual KartRider Item Slots (Above Bottom-Right Steer Pad) */}
          {hud.raceMode === 'battle' && (
            <div
              style={{
                bottom: isCompactLandscape ? 78 : isNarrowPortrait ? 88 : 108,
              }}
              className="absolute right-3 sm:right-5 z-20 flex items-end gap-2 pointer-events-auto"
            >
              {/* Secondary queued item pill */}
              <div
                className={`rounded-xl border border-slate-500/80 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center shadow-lg ${
                  isCompactLandscape ? 'w-10 h-10' : 'w-11 h-11 sm:w-12 sm:h-12'
                }`}
                title="备用道具槽"
              >
                {hud.itemSlots[1] ? (
                  <BattleItemIcon item={hud.itemSlots[1]} className="w-5 h-5 sm:w-6 sm:h-6" />
                ) : (
                  <span className="text-[10px] font-bold text-slate-500">空</span>
                )}
              </div>

              {/* Primary clickable / [E]-triggered item button */}
              <button
                type="button"
                aria-label="释放道具"
                data-testid="battle-use-item-btn"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  engineRef.current?.useBattleItem();
                }}
                onClick={() => engineRef.current?.useBattleItem()}
                className={`${
                  isCompactLandscape
                    ? 'w-20 h-14'
                    : isNarrowPortrait
                      ? 'w-20 h-14'
                      : 'w-24 h-16'
                } rounded-2xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-2xl backdrop-blur-sm transition-transform active:scale-95 ${
                  hud.itemSlots[0]
                    ? 'bg-gradient-to-br from-amber-400 to-cyan-400 border-white text-slate-950'
                    : hud.itemRouletteActive
                      ? 'bg-purple-600/85 border-amber-300 text-white animate-pulse'
                      : 'bg-slate-950/85 border-slate-600/80 text-slate-400'
                }`}
              >
                {hud.itemSlots[0] ? (
                  <>
                    <BattleItemIcon item={hud.itemSlots[0]} className="w-5 h-5 sm:w-6 sm:h-6" />
                    <span className="text-[10px] font-black leading-none">
                      {BATTLE_ITEM_META[hud.itemSlots[0]].label}
                      {!isNarrowPortrait && !isCompactLandscape ? ' [E]' : ''}
                    </span>
                  </>
                ) : hud.itemRouletteActive ? (
                  <span className="text-[11px] font-black">抽取中...</span>
                ) : (
                  <span className="text-[10px] font-bold">碰撞 ? 箱</span>
                )}
              </button>
            </div>
          )}

          {/* Far-Right Steering Pad */}
          <div className="absolute right-3 sm:right-5 bottom-4 z-20 pointer-events-auto">
            <button
              type="button"
              aria-label="向右变道"
              {...rightBtnProps}
              className={`${
                isCompactLandscape
                  ? 'w-14 h-14'
                  : isNarrowPortrait
                    ? 'w-16 h-16'
                    : 'w-20 h-20'
              } rounded-2xl border-2 border-white/90 flex items-center justify-center shadow-2xl backdrop-blur-sm transition-transform active:scale-95 ${
                activeBtns.right
                  ? 'bg-cyan-400 text-slate-950 scale-95 shadow-cyan-400/50'
                  : 'bg-slate-950/85 text-cyan-300 hover:bg-slate-900/95'
              }`}
            >
              <SteerRightIcon className={isCompactLandscape ? 'w-7 h-7' : 'w-9 h-9 sm:w-10 sm:h-10'} />
            </button>
          </div>

          {/* Brief Auto-Fading Control Hint Above Bottom-Center Pads */}
          {isPlaying && showControlHint && (
            <div
              style={{
                bottom: isCompactLandscape
                  ? 78
                  : isNarrowPortrait && hud.raceMode === 'battle'
                    ? 158
                    : isNarrowPortrait
                      ? 88
                      : 104,
              }}
              className="absolute left-1/2 -translate-x-1/2 z-20 pointer-events-none"
            >
              <div className="rounded-full bg-slate-950/90 border border-white/75 px-3.5 py-1 text-[11px] sm:text-xs font-medium text-white shadow-lg whitespace-nowrap">
                {hud.raceMode === 'battle'
                  ? '两侧转向 · 中间加减速 · 右侧释放道具 [E]'
                  : '两侧方向键/滑动转向 · 中间减速与加速氮气'}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
