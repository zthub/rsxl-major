import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { FusionDirection, FusionMotion, FusionMotionConfig } from './fusionMotion';
import { PirateFusionRenderer } from './pirateFusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from './FusionDirectionToggle';
import {
    CANNON_BARREL_ASPECT,
    CANNON_BASE_ASPECT,
    SHIP_ASPECT,
    TREE_ASPECT,
    createPirateSprites,
} from './pirateSprites';

/**
 * 迎击海盗（g4-9）
 *
 * 玩法（按「游戏整体说明」实现）：
 * - 下方大炮跟随准星旋转，点击屏幕任意位置开炮；
 * - 屏幕上出现远近不同、大小不同的海盗船，越高越远、越小；
 * - 每关弹药有限，把所有海盗船打掉即过关，进入下一关；
 * - 船数逐关增加，同屏船只达到上限时，先出现一批，打掉后会在别的位置补新的；
 * - 弹药耗尽而仍有海盗船 → 游戏结束。
 *
 * 融合视要求：
 * - 海盗船、大炮、准星、链条、炮旁棕榈树、炮弹全部有红蓝两版；
 * - 两版做「分开 → 接近完全分离 → 回融」循环，重叠区域由通用渲染模块压成纯黑；
 * - 融合时钟用独立的 FusionMotion 推进，不跟随移动速度、关卡或弹药节奏；
 * - 重绘时保留船帆条纹、星标、爱心旗、舷窗、船舵辐条等细节，分离状态下仍能辨认。
 */

const FUSION_CONFIG: FusionMotionConfig = {
    cycleMs: 4600,
    // 元素剪影横向跨度约 0.91 个元素宽：spread = 1 时两版完全错开（零重叠），
    // 折返点 0.93 时只剩一条窄黑边，符合“分开到接近完全分离再融合”的要求。
    maxOffsetRatio: 0.95,
    reverseAt: 0.93,
    holdFusedMs: 260,
    holdSpreadMs: 90,
    direction: 'red-left',
};

/** 融合时钟固定起始相位，避免开局第一帧正好完全融合（与玩法节奏无关） */
const FUSION_PHASE_OFFSET_MS = 1400;

const HIT_SCORE = 10;
const LEVEL_BONUS = 20;
const LEVEL_CLEAR_MS = 1700;
const SINK_MS = 620;
const BULLET_SPEED = 780;
/** 弹药打光后等待最后几发炮弹落定，再判定失败 */
const AMMO_EMPTY_GRACE_MS = 950;

interface Layout {
    narrow: boolean;
    width: number;
    height: number;
    playTop: number;
    playBottom: number;
    cannonX: number;
    cannonY: number;
    nearW: number;
    farW: number;
    treeW: number;
    treeH: number;
    treeOffset: number;
    treeY: number;
    baseW: number;
    baseH: number;
    barrelW: number;
    barrelH: number;
    crosshairW: number;
    beadW: number;
    ballW: number;
    islandRx: number;
    islandRy: number;
}

interface Ship {
    id: number;
    x: number;
    y: number;
    baseY: number;
    depth: number;
    w: number;
    h: number;
    dir: 1 | -1;
    speed: number;
    bob: number;
    sinking: boolean;
    sinkT: number;
}

interface Bullet {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
}

interface Floater {
    x: number;
    y: number;
    text: string;
    life: number;
    duration: number;
    color: string;
}

type GamePhase = 'playing' | 'cleared';

interface GameState {
    level: number;
    total: number;
    concurrent: number;
    remainingSpawn: number;
    destroyed: number;
    ammo: number;
    score: number;
    ships: Ship[];
    bullets: Bullet[];
    floaters: Floater[];
    motion: FusionMotion;
    aim: { x: number; y: number };
    phase: GamePhase;
    phaseMs: number;
    elapsed: number;
    hintMs: number;
    countdownMs: number;
    flashMs: number;
    overSent: boolean;
    nextId: number;
}

const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

const getLayout = (width: number, height: number): Layout => {
    const narrow = width < 640;
    // 手机横屏时高度很矮（如 812x375）：整体等比缩小，并压缩炮台上下的固定留白，
    // 保证敌船仍有足够大的活动区间，不会因为固定像素下限挤成一条线。
    const short = height < 480;
    const compact = short ? clamp(height / 667, 0.58, 0.78) : 1;
    const cannonY = height - (short ? Math.max(48, 66 * compact) : (narrow ? 84 : 100));
    const nearW = Math.min(width * (narrow ? 0.26 : 0.175), 196) * compact;
    const farW = Math.max(short ? 32 : 44, nearW * 0.5);
    const playTop = short ? Math.max(76, 100 * compact) : Math.max(narrow ? 148 : 156, height * 0.21);
    const lowerMargin = short
        ? Math.max(46, nearW * SHIP_ASPECT * 0.5 + 26)
        : Math.max(100, nearW * SHIP_ASPECT * 0.5 + 62);
    const playBottom = cannonY - lowerMargin;
    const treeW = short
        ? clamp(width * 0.09 * compact, 40, 88)
        : clamp(width * 0.09, 56, 124);
    const treeH = treeW * TREE_ASPECT;
    const treeOffset = Math.max(treeW * 0.62 + 22, nearW * 0.78);
    const baseW = short
        ? clamp(width * 0.125 * compact, 56, 112)
        : clamp(width * 0.125, 78, 164);
    const baseH = baseW * CANNON_BASE_ASPECT;
    const barrelW = short
        ? clamp(width * 0.11 * compact, 58, 100)
        : clamp(width * 0.11, 84, 146);
    const barrelH = barrelW * CANNON_BARREL_ASPECT;
    const crosshairW = short ? 40 : (narrow ? 52 : 66);
    return {
        narrow,
        width,
        height,
        playTop,
        playBottom,
        cannonX: width / 2,
        cannonY,
        nearW,
        farW,
        treeW,
        treeH,
        treeOffset,
        treeY: cannonY + (short ? 8 : 16) - treeH / 2,
        baseW,
        baseH,
        barrelW,
        barrelH,
        crosshairW,
        beadW: short ? 8 : (narrow ? 10 : 13),
        ballW: short ? 16 : (narrow ? 22 : 28),
        islandRx: Math.min(width * 0.44, 560),
        islandRy: short ? clamp(height * 0.04, 14, 24) : clamp(width * 0.032, 22, 46),
    };
};

const clampAim = (x: number, y: number, layout: Layout) => {
    // 准星在极限分离时也不应被屏幕裁切：留出 0.975 个准星宽度的余量。
    const margin = layout.crosshairW * 0.975 + 8;
    return {
        x: clamp(x, margin, layout.width - margin),
        y: clamp(y, Math.max(84, layout.playTop - 60), layout.cannonY - 24),
    };
};

const spawnShip = (
    state: GameState,
    layout: Layout,
    depth: number,
    x: number,
    dir: 1 | -1
) => {
    const d = clamp(depth, 0.06, 0.94);
    const w = layout.farW + (layout.nearW - layout.farW) * d;
    const h = w * SHIP_ASPECT;
    const margin = w * 0.975 + 8;
    const baseY = layout.playTop + (layout.playBottom - layout.playTop) * d;
    state.ships.push({
        id: state.nextId,
        x: clamp(x, margin, layout.width - margin),
        y: baseY,
        baseY,
        depth: d,
        w,
        h,
        dir,
        // 越近（越大）的船越快，但整体保持儿童可跟踪的慢速
        speed: (0.012 + d * 0.035) * layout.width,
        bob: Math.random() * Math.PI * 2,
        sinking: false,
        sinkT: 0,
    });
    state.nextId += 1;
};

const spawnReplacementShip = (state: GameState, layout: Layout) => {
    if (state.remainingSpawn <= 0) return;
    let depth = Math.random();
    for (let i = 0; i < 12; i += 1) {
        const candidate = 0.08 + Math.random() * 0.86;
        if (state.ships.every((ship) => Math.abs(ship.depth - candidate) > 0.16)) {
            depth = candidate;
            break;
        }
        depth = candidate;
    }
    const w = layout.farW + (layout.nearW - layout.farW) * depth;
    const margin = w * 0.975 + 8;
    let x = margin + Math.random() * Math.max(1, layout.width - margin * 2);
    for (let i = 0; i < 14; i += 1) {
        const candidate = margin + Math.random() * Math.max(1, layout.width - margin * 2);
        const clear = state.ships.every(
            (ship) =>
                Math.abs(ship.depth - depth) > 0.12 ||
                Math.abs(ship.x - candidate) > (w + ship.w) * 0.55
        );
        x = candidate;
        if (clear) break;
    }
    spawnShip(state, layout, depth, x, Math.random() < 0.5 ? 1 : -1);
    state.remainingSpawn -= 1;
};

const beginLevel = (state: GameState, layout: Layout, level: number) => {
    state.level = level;
    // 第 1 关 3 艘，之后每关 +1，最多 9 艘
    state.total = Math.min(9, 2 + level);
    // 同屏上限：前期一次全部出现，后期分批出现
    state.concurrent = Math.min(state.total, 3 + Math.floor((level - 1) / 2));
    state.ammo = state.total + 3;
    state.destroyed = 0;
    state.remainingSpawn = state.total - state.concurrent;
    state.ships = [];
    state.bullets = [];
    state.floaters = [];
    state.phase = 'playing';
    state.phaseMs = 0;
    state.countdownMs = 0;
    state.overSent = false;
    state.hintMs = level === 1 ? 6500 : 0;

    const count = state.concurrent;
    for (let i = 0; i < count; i += 1) {
        const depth = clamp(
            0.12 + 0.76 * ((i + 0.5) / count) + (Math.random() - 0.5) * 0.07,
            0.06,
            0.94
        );
        const w = layout.farW + (layout.nearW - layout.farW) * depth;
        const margin = w * 0.975 + 8;
        const slot = Math.max(1, layout.width - margin * 2) / count;
        const x = margin + slot * (i + 0.5) + (Math.random() - 0.5) * slot * 0.3;
        spawnShip(state, layout, depth, x, Math.random() < 0.5 ? 1 : -1);
    }
};

const drawBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layout: Layout
): void => {
    const horizon = Math.max(110, height * 0.3);

    // 天空：延续融合视的浅粉 → 玫粉层次
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, '#FFF4FB');
    sky.addColorStop(0.55, '#FFDAF0');
    sky.addColorStop(1, '#FFB4E0');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, horizon);

    // 海面：参考示例图的品红层次
    const sea = ctx.createLinearGradient(0, horizon, 0, height);
    sea.addColorStop(0, '#F263BE');
    sea.addColorStop(0.4, '#DE2C9C');
    sea.addColorStop(0.78, '#B3177B');
    sea.addColorStop(1, '#86105D');
    ctx.fillStyle = sea;
    ctx.fillRect(0, horizon, width, height - horizon);

    // 海天交界的柔光
    ctx.fillStyle = 'rgba(255, 236, 248, 0.55)';
    ctx.fillRect(0, horizon - 2, width, 4);

    // 右上角的柔光太阳
    const sunX = width * 0.82;
    const sunY = height * 0.1;
    const sunR = Math.max(width, height) * 0.28;
    const glow = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
    glow.addColorStop(0, 'rgba(255, 252, 255, 0.5)');
    glow.addColorStop(0.5, 'rgba(255, 214, 240, 0.18)');
    glow.addColorStop(1, 'rgba(255, 214, 240, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, horizon + 40);

    // 云朵（和叠猫猫保持同一套粉色语言）
    const cloud = (cx: number, cy: number, scale: number, alpha: number) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx - 26 * scale, cy + 4 * scale, 20 * scale, 0, Math.PI * 2);
        ctx.arc(cx, cy - 8 * scale, 26 * scale, 0, Math.PI * 2);
        ctx.arc(cx + 26 * scale, cy + 4 * scale, 20 * scale, 0, Math.PI * 2);
        ctx.roundRect(cx - 40 * scale, cy + 2 * scale, 80 * scale, 20 * scale, 10 * scale);
        ctx.fill();
        ctx.restore();
    };
    const cloudScale = Math.max(0.5, width / 1200);
    cloud(width * 0.16, horizon * 0.38, cloudScale, 0.5);
    cloud(width * 0.68, horizon * 0.24, cloudScale * 0.85, 0.42);
    cloud(width * 0.42, horizon * 0.6, cloudScale * 0.7, 0.32);

    // 海面波纹，参考图里的细白浪线
    const waveGap = (height - horizon) / 9;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i += 1) {
        const baseY = horizon + waveGap * (i + 1);
        ctx.beginPath();
        for (let x = 0; x <= width; x += 6) {
            const wy = baseY + Math.sin(x * 0.018 + i * 0.9) * (layout.narrow ? 3 : 5);
            if (x === 0) ctx.moveTo(x, wy);
            else ctx.lineTo(x, wy);
        }
        ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    for (let i = 0; i < 10; i += 1) {
        const x = (width / 10) * i + 18;
        const y = horizon + waveGap * (1 + (i % 6)) + 12;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 12, y - 4, x + 26, y);
        ctx.stroke();
    }

    // 炮台下的小岛
    const islandY = layout.cannonY + 32;
    ctx.fillStyle = '#6B1C4D';
    ctx.beginPath();
    ctx.ellipse(
        layout.cannonX,
        islandY,
        layout.islandRx,
        layout.islandRy,
        0,
        0,
        Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = '#9A3C72';
    ctx.beginPath();
    ctx.ellipse(
        layout.cannonX,
        islandY - 5,
        layout.islandRx * 0.84,
        layout.islandRy * 0.7,
        0,
        0,
        Math.PI * 2
    );
    ctx.fill();
    ctx.fillStyle = '#E9A0C9';
    ctx.beginPath();
    ctx.ellipse(
        layout.cannonX,
        islandY - 10,
        layout.islandRx * 0.58,
        layout.islandRy * 0.42,
        0,
        0,
        Math.PI * 2
    );
    ctx.fill();
};

const drawRoundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
};

const strokeRoundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
};

const PirateStartOverlay: React.FC<{
    direction: FusionDirection;
    onChange: (direction: FusionDirection) => void;
    onStart: () => void;
}> = ({ direction, onChange, onStart }) => {
    const options: {
        id: FusionDirection;
        label: string;
        hint: string;
        leftColor: string;
        rightColor: string;
    }[] = [
        {
            id: 'red-left',
            label: '左红右蓝',
            hint: '红色在左 · 蓝色在右',
            leftColor: '#FF2A2A',
            rightColor: '#2C6BFF',
        },
        {
            id: 'blue-left',
            label: '左蓝右红',
            hint: '蓝色在左 · 红色在右',
            leftColor: '#2C6BFF',
            rightColor: '#FF2A2A',
        },
    ];

    const MiniShip: React.FC<{ color: string }> = ({ color }) => (
        <svg viewBox="0 0 46 38" className="h-9 w-9" aria-hidden="true">
            <path d="M4 27 H42 L37 35 H9 Z" fill={color} />
            <rect x="21" y="6" width="2.6" height="21" fill={color} />
            <path d="M23 8 L35 20 L23 20 Z" fill={color} />
            <path d="M21 12 L10 21 L21 21 Z" fill={color} />
            <path d="M23 3 L32 6 L23 9 Z" fill={color} />
            <circle cx="30" cy="23" r="1.5" fill="#FFFFFF" opacity="0.7" />
            <circle cx="28.4" cy="23" r="1.5" fill="#FFFFFF" opacity="0.7" />
        </svg>
    );

    return (
        <div className="absolute inset-0 z-[19] flex items-center justify-center bg-[#8E165B]/45 px-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-3xl bg-white/95 p-5 shadow-2xl">
                <h3 className="text-center text-lg font-bold text-slate-800">选择红蓝方位</h3>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
                    海盗船、大炮、准星和炮旁棕榈树都由红色版与蓝色版组成，融合时重叠部分显示为黑色。
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                    {options.map((option) => {
                        const active = direction === option.id;
                        return (
                            <button
                                key={option.id}
                                type="button"
                                onClick={() => onChange(option.id)}
                                aria-pressed={active}
                                className={`rounded-2xl border-2 p-3 text-center transition-colors ${
                                    active
                                        ? 'border-pink-500 bg-pink-50'
                                        : 'border-slate-200 bg-white hover:border-pink-300'
                                }`}
                            >
                                <div className="flex flex-col items-center">
                                    <div className="flex items-center justify-center gap-1">
                                        <MiniShip color={option.leftColor} />
                                        <MiniShip color={option.rightColor} />
                                    </div>
                                    <div className="mt-1 flex w-full items-center justify-center gap-8 text-[10px] font-bold text-slate-400">
                                        <span>左</span>
                                        <span>右</span>
                                    </div>
                                </div>
                                <div className="mt-2 text-sm font-bold text-slate-800">
                                    {option.label}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                    {option.hint}
                                </div>
                            </button>
                        );
                    })}
                </div>

                <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-center text-[11px] leading-relaxed text-slate-500">
                    选「左红右蓝」时红色在左、蓝色在右，融合后红回左、蓝回右；选「左蓝右红」正好相反。
                    进入游戏后可在右下角随时切换。
                </p>

                <button
                    type="button"
                    onClick={onStart}
                    className="mt-4 w-full rounded-full bg-pink-500 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-pink-600"
                >
                    开始迎击海盗
                </button>
            </div>
        </div>
    );
};

export const PirateDefenseGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
    onGameOver,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const renderersRef = useRef<{
        key: string;
        ship: PirateFusionRenderer;
        tree: PirateFusionRenderer;
        cannonBase: PirateFusionRenderer;
        cannonBarrel: PirateFusionRenderer;
        crosshair: PirateFusionRenderer;
        bead: PirateFusionRenderer;
        ball: PirateFusionRenderer;
    } | null>(null);
    const spritesRef = useRef<ReturnType<typeof createPirateSprites> | null>(null);
    const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
    const gameRef = useRef<GameState | null>(null);
    const initializedRef = useRef(false);
    const sizeRef = useRef({ width: 0, height: 0 });
    const directionRef = useRef<FusionDirection>('red-left');
    const onScoreRef = useRef(onScore);
    const onGameOverRef = useRef(onGameOver);

    const [assetsReady, setAssetsReady] = useState(false);
    const [started, setStarted] = useState(false);
    const [direction, setDirection] = useFusionDirection();

    useEffect(() => {
        onScoreRef.current = onScore;
    }, [onScore]);
    useEffect(() => {
        onGameOverRef.current = onGameOver;
    }, [onGameOver]);

    useEffect(() => {
        directionRef.current = direction;
        gameRef.current?.motion.setDirection(direction);
    }, [direction]);

    // 矢量精灵：首帧前同步生成白色掩码，不依赖网络素材
    useEffect(() => {
        spritesRef.current = createPirateSprites();
        setAssetsReady(true);
    }, []);

    // 融合渲染器按布局创建：烘焙分辨率取「元素最大显示宽度 × min(2, dpr)」，
    // 比在源图 320 宽的分辨率上重建小了约 2.3 倍像素量（见 pirateFusionRenderer.ts）
    useEffect(() => {
        const sprites = spritesRef.current;
        if (!sprites || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        const bakeScale = Math.min(2, window.devicePixelRatio || 1);
        const ratio = FUSION_CONFIG.maxOffsetRatio;
        renderersRef.current = {
            key: `${width}x${height}@${bakeScale}`,
            ship: new PirateFusionRenderer(sprites.ship, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.nearW * bakeScale,
            }),
            tree: new PirateFusionRenderer(sprites.tree, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.treeW * bakeScale,
            }),
            cannonBase: new PirateFusionRenderer(sprites.cannonBase, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.baseW * bakeScale,
            }),
            cannonBarrel: new PirateFusionRenderer(sprites.cannonBarrel, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.barrelW * bakeScale,
            }),
            crosshair: new PirateFusionRenderer(sprites.crosshair, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.crosshairW * bakeScale,
            }),
            bead: new PirateFusionRenderer(sprites.bead, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.beadW * bakeScale,
            }),
            ball: new PirateFusionRenderer(sprites.ball, {
                maxOffsetRatio: ratio,
                bakeWidth: layout.ballW * bakeScale,
            }),
        };
    }, [assetsReady, width, height]);

    // Canvas 尺寸 / DPR
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || width <= 0 || height <= 0) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        // 画布每帧都会被天空 / 海面完整覆盖，关闭 alpha 可减少合成开销；
        // desynchronized 让软件渲染下少一次合成拷贝
        const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });
        if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(dpr, dpr);
        }
    }, [width, height]);

    const initGame = useCallback((layout: Layout) => {
        const motion = new FusionMotion(FUSION_CONFIG, FUSION_PHASE_OFFSET_MS);
        motion.setDirection(directionRef.current);
        const state: GameState = {
            level: 0,
            total: 0,
            concurrent: 0,
            remainingSpawn: 0,
            destroyed: 0,
            ammo: 0,
            score: 0,
            ships: [],
            bullets: [],
            floaters: [],
            motion,
            aim: {
                x: layout.cannonX,
                y: layout.playTop + (layout.playBottom - layout.playTop) * 0.45,
            },
            phase: 'playing',
            phaseMs: 0,
            elapsed: 0,
            hintMs: 0,
            countdownMs: 0,
            flashMs: 0,
            overSent: false,
            nextId: 1,
        };
        beginLevel(state, layout, 1);
        gameRef.current = state;
    }, []);

    const update = useCallback(
        (dt: number, layout: Layout) => {
            const state = gameRef.current;
            if (!state) return;

            state.elapsed += dt;
            state.phaseMs += dt;
            state.flashMs = Math.max(0, state.flashMs - dt);
            state.hintMs = Math.max(0, state.hintMs - dt);
            state.floaters.forEach((floater) => {
                floater.life += dt;
            });
            state.floaters = state.floaters.filter(
                (floater) => floater.life < floater.duration
            );

            // 融合时钟独立推进，不读取玩法状态
            state.motion.update(dt);

            if (state.phase === 'playing') {
                state.ships.forEach((ship) => {
                    if (ship.sinking) {
                        ship.sinkT += dt;
                        return;
                    }
                    ship.x += (ship.dir * ship.speed * dt) / 1000;
                    const margin = ship.w * 0.975 + 8;
                    if (ship.x > layout.width - margin) {
                        ship.x = layout.width - margin;
                        ship.dir = -1;
                    } else if (ship.x < margin) {
                        ship.x = margin;
                        ship.dir = 1;
                    }
                    const bobAmp = layout.narrow ? 2.5 : 4;
                    ship.y =
                        ship.baseY +
                        Math.sin(state.elapsed * 0.0013 + ship.bob) * bobAmp;
                });

                // 分成小步推进并逐步判定，避免高速炮弹穿过小船
                state.bullets.forEach((bullet) => {
                    if (bullet.life <= 0) return;
                    const travel = (Math.hypot(bullet.vx, bullet.vy) * dt) / 1000;
                    const steps = Math.max(1, Math.min(8, Math.ceil(travel / 12)));
                    for (let step = 0; step < steps && bullet.life > 0; step += 1) {
                        bullet.x += (bullet.vx * dt) / 1000 / steps;
                        bullet.y += (bullet.vy * dt) / 1000 / steps;
                        for (const ship of state.ships) {
                            if (ship.sinking) continue;
                            const rx = ship.w * 0.42 + layout.ballW * 0.3;
                            const ry = ship.h * 0.44 + layout.ballW * 0.3;
                            const nx = (bullet.x - ship.x) / rx;
                            const ny = (bullet.y - ship.y) / ry;
                            if (nx * nx + ny * ny <= 1) {
                                ship.sinking = true;
                                ship.sinkT = 0;
                                bullet.life = 0;
                                state.destroyed += 1;
                                state.score += HIT_SCORE;
                                onScoreRef.current(HIT_SCORE);
                                state.floaters.push({
                                    x: ship.x,
                                    y: ship.y - ship.h * 0.55,
                                    text: `+${HIT_SCORE}`,
                                    life: 0,
                                    duration: 900,
                                    color: '#FFF3B0',
                                });
                                playSound('correct');
                                break;
                            }
                        }
                    }
                    bullet.life -= dt;
                });

                state.bullets = state.bullets.filter(
                    (bullet) =>
                        bullet.life > 0 &&
                        bullet.x > -30 &&
                        bullet.x < layout.width + 30 &&
                        bullet.y > 40 &&
                        bullet.y < layout.height + 30
                );

                // 下沉动画结束后移除，并在其他位置补新的海盗船
                const before = state.ships.length;
                state.ships = state.ships.filter(
                    (ship) => !(ship.sinking && ship.sinkT >= SINK_MS)
                );
                if (state.ships.length < before) {
                    while (
                        state.remainingSpawn > 0 &&
                        state.ships.length < state.concurrent
                    ) {
                        spawnReplacementShip(state, layout);
                    }
                }

                // 全部击退 → 过关
                if (
                    state.destroyed >= state.total &&
                    state.remainingSpawn === 0 &&
                    state.ships.length === 0
                ) {
                    state.phase = 'cleared';
                    state.phaseMs = 0;
                    state.score += LEVEL_BONUS;
                    onScoreRef.current(LEVEL_BONUS);
                    state.floaters.push({
                        x: layout.width / 2,
                        y: layout.cannonY - layout.baseH * 1.7,
                        text: `过关 +${LEVEL_BONUS}`,
                        life: 0,
                        duration: 1400,
                        color: '#8CF7FF',
                    });
                    playSound('correct');
                }

                // 弹药耗尽且仍有海盗船 → 稍等炮弹落定后结束
                if (
                    state.phase === 'playing' &&
                    state.ammo <= 0 &&
                    state.bullets.length === 0 &&
                    state.destroyed < state.total
                ) {
                    state.countdownMs += dt;
                    if (state.countdownMs >= AMMO_EMPTY_GRACE_MS && !state.overSent) {
                        state.overSent = true;
                        onGameOverRef.current();
                    }
                } else if (state.bullets.length > 0 || state.ammo > 0) {
                    state.countdownMs = 0;
                }
            } else if (state.phase === 'cleared') {
                if (state.phaseMs >= LEVEL_CLEAR_MS) {
                    beginLevel(state, layout, state.level + 1);
                }
            }
        },
        []
    );

    const draw = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = gameRef.current;
            const renderers = renderersRef.current;
            if (!canvas || !ctx || !state || !renderers) return;

            const frame = state.motion.frame;

            // 背景（含天空、海面、云、浪、小岛）是静态图层，按尺寸缓存
            const layerKey = `${layout.width}x${layout.height}`;
            let bgLayer = bgCacheRef.current;
            if (!bgLayer || bgLayer.key !== layerKey) {
                const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
                const layer = document.createElement('canvas');
                layer.width = Math.ceil(layout.width * scale);
                layer.height = Math.ceil(layout.height * scale);
                const lctx = layer.getContext('2d')!;
                lctx.scale(scale, scale);
                drawBackground(lctx, layout.width, layout.height, layout);
                bgLayer = { key: layerKey, canvas: layer };
                bgCacheRef.current = bgLayer;
            }
            ctx.drawImage(bgLayer.canvas, 0, 0, layout.width, layout.height);

            // 海盗船：远的小船先画，近的大船后画
            const sortedShips = [...state.ships].sort((a, b) => a.w - b.w);
            sortedShips.forEach((ship) => {
                const alpha = ship.sinking
                    ? Math.max(0, 1 - ship.sinkT / SINK_MS)
                    : 1;
                const sinkDrop = ship.sinking ? ship.sinkT * 0.05 : 0;
                const rotation = ship.sinking
                    ? (ship.sinkT / 900) * 1.1 * ship.dir
                    : 0;
                renderers.ship.draw(
                    ctx,
                    frame,
                    ship.x,
                    ship.y + sinkDrop,
                    {
                        width: ship.w,
                        direction: directionRef.current,
                        alpha,
                        rotation,
                        maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                    }
                );
            });

            // 炮台两侧的棕榈树（景物也做红蓝分合）
            [-1, 1].forEach((side) => {
                renderers.tree.draw(
                    ctx,
                    frame,
                    layout.cannonX + side * layout.treeOffset,
                    layout.treeY,
                    {
                        width: layout.treeW,
                        direction: directionRef.current,
                        maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                    }
                );
            });

            // 炮座
            renderers.cannonBase.draw(
                ctx,
                frame,
                layout.cannonX,
                layout.cannonY + layout.baseH * 0.12,
                {
                    width: layout.baseW,
                    direction: directionRef.current,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                }
            );

            // 炮管：以瞄准角度旋转
            const pivotY = layout.cannonY - layout.barrelH * 0.22;
            const aimAngle = Math.atan2(
                state.aim.y - pivotY,
                state.aim.x - layout.cannonX
            );
            renderers.cannonBarrel.draw(
                ctx,
                frame,
                layout.cannonX,
                pivotY,
                {
                    width: layout.barrelW,
                    direction: directionRef.current,
                    rotation: aimAngle,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                }
            );

            // 飞行中的炮弹
            state.bullets.forEach((bullet) => {
                renderers.ball.draw(ctx, frame, bullet.x, bullet.y, {
                    width: layout.ballW,
                    direction: directionRef.current,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                });
            });

            // 准星与链条（链条小球同样是红蓝两版）
            const muzzleX =
                layout.cannonX + Math.cos(aimAngle) * layout.barrelW * 0.45;
            const muzzleY = pivotY + Math.sin(aimAngle) * layout.barrelW * 0.45;
            const chainDx = state.aim.x - muzzleX;
            const chainDy = state.aim.y - muzzleY;
            const chainLen = Math.hypot(chainDx, chainDy);
            const usableLen = chainLen - layout.crosshairW * 0.34;
            if (usableLen > 24) {
                const ux = chainDx / chainLen;
                const uy = chainDy / chainLen;
                const spacing = layout.beadW * 3.4;
                const count = Math.min(18, Math.floor(usableLen / spacing));
                for (let i = 0; i < count; i += 1) {
                    const dist = (i + 0.5) * spacing;
                    renderers.bead.draw(
                        ctx,
                        frame,
                        muzzleX + ux * dist,
                        muzzleY + uy * dist,
                        {
                            width: layout.beadW,
                            direction: directionRef.current,
                            maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                        }
                    );
                }
            }

            renderers.crosshair.draw(ctx, frame, state.aim.x, state.aim.y, {
                width: layout.crosshairW,
                direction: directionRef.current,
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
            });

            // 开炮时的小闪光
            if (state.flashMs > 0) {
                const p = state.flashMs / 120;
                ctx.save();
                ctx.globalAlpha = p * 0.9;
                ctx.strokeStyle = '#FFF8D6';
                ctx.lineWidth = 2.5;
                for (let i = 0; i < 6; i += 1) {
                    const angle = (i * Math.PI) / 3;
                    ctx.beginPath();
                    ctx.moveTo(
                        muzzleX + Math.cos(angle) * layout.ballW * 0.3,
                        muzzleY + Math.sin(angle) * layout.ballW * 0.3
                    );
                    ctx.lineTo(
                        muzzleX + Math.cos(angle) * layout.ballW * p,
                        muzzleY + Math.sin(angle) * layout.ballW * p
                    );
                    ctx.stroke();
                }
                ctx.fillStyle = '#FFF4C4';
                ctx.beginPath();
                ctx.arc(muzzleX, muzzleY, layout.ballW * 0.28 * p, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }

            // 漂浮文字
            state.floaters.forEach((floater) => {
                const p = floater.life / floater.duration;
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - p * p);
                ctx.font = `bold ${layout.narrow ? 18 : 22}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(45, 8, 36, 0.85)';
                ctx.strokeText(floater.text, floater.x, floater.y - p * 42);
                ctx.fillStyle = floater.color;
                ctx.fillText(floater.text, floater.x, floater.y - p * 42);
                ctx.restore();
            });

            // HUD：关卡 / 进度
            const hudTop = layout.narrow ? 74 : 80;
            const badgeText = `第 ${state.level} 关 · 海盗 ${state.destroyed}/${state.total}`;
            ctx.save();
            ctx.font = `bold ${layout.narrow ? 13 : 15}px "Microsoft YaHei", sans-serif`;
            const badgeW = ctx.measureText(badgeText).width + 24;
            drawRoundRect(ctx, 12, hudTop, badgeW, 28, 14);
            ctx.fillStyle = 'rgba(58, 10, 42, 0.55)';
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 244, 255, 0.95)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, 24, hudTop + 14);
            ctx.restore();

            // 弹药框
            const boxH = layout.narrow ? 42 : 46;
            const boxW = layout.narrow ? 94 : 106;
            const boxX = 12;
            const boxY = layout.height - boxH - 14;
            ctx.save();
            drawRoundRect(ctx, boxX, boxY, boxW, boxH, 10);
            ctx.fillStyle = 'rgba(255, 250, 253, 0.95)';
            ctx.fill();
            ctx.strokeStyle = 'rgba(72, 16, 54, 0.7)';
            ctx.lineWidth = 2.5;
            strokeRoundRect(ctx, boxX, boxY, boxW, boxH, 10);
            const ammoBallR = boxH * 0.27;
            const ammoBallX = boxX + 22;
            const ammoBallY = boxY + boxH / 2;
            ctx.fillStyle = '#231325';
            ctx.beginPath();
            ctx.arc(ammoBallX, ammoBallY, ammoBallR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
            ctx.beginPath();
            ctx.arc(
                ammoBallX - ammoBallR * 0.35,
                ammoBallY - ammoBallR * 0.35,
                ammoBallR * 0.34,
                0,
                Math.PI * 2
            );
            ctx.fill();
            ctx.fillStyle = state.ammo <= 2 ? '#D61F6B' : '#2B1226';
            ctx.font = `bold ${layout.narrow ? 18 : 20}px "Microsoft YaHei", sans-serif`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(`× ${state.ammo}`, boxX + 42, boxY + boxH / 2 + 1);
            ctx.restore();

            // 首关操作提示
            if (state.hintMs > 0 && state.phase === 'playing') {
                const hintY = hudTop + 40;
                const line1 = '瞄准海盗船，点击屏幕开炮';
                const line2 = '每关弹药有限，全部击退即可过关';
                ctx.save();
                ctx.font = `${layout.narrow ? 13 : 15}px "Microsoft YaHei", sans-serif`;
                const lineW = Math.max(
                    ctx.measureText(line1).width,
                    ctx.measureText(line2).width
                );
                const boxW2 = Math.min(layout.width - 24, lineW + 36);
                drawRoundRect(
                    ctx,
                    layout.width / 2 - boxW2 / 2,
                    hintY - 18,
                    boxW2,
                    58,
                    16
                );
                ctx.fillStyle = 'rgba(58, 10, 42, 0.58)';
                ctx.fill();
                ctx.fillStyle = 'rgba(255, 244, 255, 0.95)';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(line1, layout.width / 2, hintY);
                ctx.fillText(line2, layout.width / 2, hintY + 22);
                ctx.restore();
            }

            // 过关横幅
            if (state.phase === 'cleared') {
                const alpha = Math.min(1, state.phaseMs / 300);
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.textAlign = 'center';
                ctx.font = `bold ${layout.narrow ? 26 : 34}px "Microsoft YaHei", sans-serif`;
                ctx.lineWidth = 5;
                ctx.strokeStyle = 'rgba(45, 8, 36, 0.85)';
                const title = `第 ${state.level} 关完成！`;
                ctx.strokeText(title, layout.width / 2, layout.height * 0.4);
                ctx.fillStyle = '#FFE066';
                ctx.fillText(title, layout.width / 2, layout.height * 0.4);
                ctx.font = `${layout.narrow ? 15 : 18}px "Microsoft YaHei", sans-serif`;
                ctx.fillStyle = 'rgba(255, 244, 255, 0.95)';
                ctx.fillText(
                    `+${LEVEL_BONUS} 分 · 下一关马上开始`,
                    layout.width / 2,
                    layout.height * 0.4 + 36
                );
                ctx.restore();
            }

            // 弹药耗尽等待提示
            if (
                state.phase === 'playing' &&
                state.ammo <= 0 &&
                state.bullets.length === 0 &&
                state.destroyed < state.total &&
                state.countdownMs > 0
            ) {
                ctx.save();
                ctx.textAlign = 'center';
                ctx.font = `bold ${layout.narrow ? 20 : 26}px "Microsoft YaHei", sans-serif`;
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(45, 8, 36, 0.85)';
                ctx.strokeText('弹药耗尽啦…', layout.width / 2, layout.height * 0.42);
                ctx.fillStyle = '#FFB8DC';
                ctx.fillText('弹药耗尽啦…', layout.width / 2, layout.height * 0.42);
                ctx.restore();
            }
        },
        []
    );

    // 暂停 / 继续时保留场上状态；首次进入或尺寸变化时重建
    useEffect(() => {
        if (!isPlaying || !started || !assetsReady || width <= 0 || height <= 0) {
            return;
        }
        const layout = getLayout(width, height);
        if (
            !initializedRef.current ||
            sizeRef.current.width !== width ||
            sizeRef.current.height !== height
        ) {
            initGame(layout);
            initializedRef.current = true;
            sizeRef.current = { width, height };
        }

        let raf = 0;
        let last = performance.now();
        const tick = (now: number) => {
            const dt = Math.min(now - last, 50);
            last = now;
            update(dt, layout);
            draw(layout);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [isPlaying, started, assetsReady, width, height, initGame, update, draw]);

    // 方向选择阶段先画出场景预览（不启动动画）
    useEffect(() => {
        if (started || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        initGame(layout);
        initializedRef.current = true;
        sizeRef.current = { width, height };
        draw(layout);
    }, [started, assetsReady, width, height, direction, initGame, draw]);

    const fireAt = useCallback(
        (x: number, y: number) => {
            if (!isPlaying || !started) return;
            const state = gameRef.current;
            if (!state || state.phase !== 'playing' || state.ammo <= 0) return;
            const layout = getLayout(width, height);
            const aim = clampAim(x, y, layout);
            state.aim = aim;

            const pivotY = layout.cannonY - layout.barrelH * 0.22;
            const angle = Math.atan2(aim.y - pivotY, aim.x - layout.cannonX);
            const muzzleDist = layout.barrelW * 0.43;
            state.bullets.push({
                x: layout.cannonX + Math.cos(angle) * muzzleDist,
                y: pivotY + Math.sin(angle) * muzzleDist,
                vx: Math.cos(angle) * BULLET_SPEED,
                vy: Math.sin(angle) * BULLET_SPEED,
                life: 1600,
            });
            state.ammo -= 1;
            state.flashMs = 120;
            state.hintMs = 0;
            playSound('shoot');
        },
        [isPlaying, started, width, height]
    );

    const handlePointerMove = useCallback(
        (event: React.PointerEvent<HTMLCanvasElement>) => {
            if (!started || !isPlaying) return;
            const rect = canvasRef.current?.getBoundingClientRect();
            const state = gameRef.current;
            if (!rect || !state) return;
            const layout = getLayout(width, height);
            state.aim = clampAim(
                event.clientX - rect.left,
                event.clientY - rect.top,
                layout
            );
        },
        [started, isPlaying, width, height]
    );

    const handlePointerDown = useCallback(
        (event: React.PointerEvent<HTMLCanvasElement>) => {
            if (!started || !isPlaying) return;
            const rect = canvasRef.current?.getBoundingClientRect();
            if (!rect) return;
            fireAt(event.clientX - rect.left, event.clientY - rect.top);
        },
        [started, isPlaying, fireAt]
    );

    useEffect(() => {
        if (!isPlaying || !started) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                const state = gameRef.current;
                if (state) fireAt(state.aim.x, state.aim.y);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isPlaying, started, fireAt]);

    return (
        <div className="relative w-full h-full">
            <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                className="block w-full h-full touch-none cursor-crosshair"
            />
            {started && (
                <div className="absolute right-3 bottom-3 z-10">
                    <FusionDirectionToggle value={direction} onChange={setDirection} />
                </div>
            )}
            {!started && assetsReady && (
                <PirateStartOverlay
                    direction={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                />
            )}
        </div>
    );
};
