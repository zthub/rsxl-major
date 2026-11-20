import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { FusionFrame, FusionMotion, FusionMotionConfig } from './fusionMotion';
import { FusionPairRenderer } from './fusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from './FusionDirectionToggle';
import { CAT_ASPECT, createCatSprite } from './catSprite';
import { FusionDirectionStartOverlay } from './FusionDirectionStartOverlay';

/**
 * 叠猫猫
 *
 * 玩法：
 * - 花心上方初始有 2 只猫，第 3 只在屏幕上方左右移动。
 * - 对准下方最上面的猫时点击任意位置，小猫下落并叠上去。
 * - 对得越齐分数越高，偏移过大会把猫塔推倒。
 * - 每只猫都由红色版 + 蓝色版组成，持续做“分开 → 融合 → 再分开”的循环，
 *   重叠区域由通用融合渲染模块绘制为纯黑。
 */

/**
 * 叠猫猫的融合参数。
 * 标定依据（来源画布 380 宽）：猫主体剪影的水平跨度是 345px（尾巴到右耳/头缘），
 * 即 0.908 个元素宽；主体之外只有胡须（细节层）伸到 374px，细节层自身跨度只有 280px。
 * 交集按“同一层”计算，所以真正决定零重叠的是主体的 0.908。
 * - maxOffsetRatio = 0.95：spread = 1 时两版各偏移 0.475 个元素宽，合计 0.95，
 *   已超过 0.908 的剪影跨度 → 红蓝主体完全错开、重叠区为 0（画面里没有任何黑色）。
 * - reverseAt = 0.93：分开到 93% 就回头，此时合计偏移 0.8835 个元素宽，
 *   与 0.908 的跨度只重叠约 0.025 个元素宽，回头那一刻只剩一条很窄的黑边。
 * - 这两个值必须成对校准：先保证 1.0 时零重叠，再把折返点放进 0.9~0.95。
 * - 参数只影响“红蓝如何分合”，与猫的摆动、叠塔、关卡推进无关。
 */
const FUSION_CONFIG: FusionMotionConfig = {
    cycleMs: 5000,
    maxOffsetRatio: 0.95,
    reverseAt: 0.93,
    holdFusedMs: 260,
    // 到达最大分离后停留 100ms，让“回头那一刻”在画面上稳定可见
    holdSpreadMs: 100,
    direction: 'red-left',
};

/**
 * 融合时钟的固定起始相位（毫秒）。
 * 融合节奏完全由 FusionMotion 自己的时钟推进（每帧 update(dt) 累加 elapsedMs），
 * 不读取摆动相位、摆动周期或叠塔数量；游戏侧唯一会对它产生影响的只有“升关时整体加速”，
 * 即下面 update() 里的 setCycleMs。这里给一个固定偏移，避免开局第一帧正好完全融合。
 */
const FUSION_PHASE_OFFSET_MS = 1200;

/**
 * 移动猫摆动速度曲线：开局最慢，叠得越高 / 关卡越高越快。
 * 周期 = startPeriodMs × (1-perStackFactor)^额外猫数 × (1-perLevelFactor)^(关卡-1)，
 * 结果不小于 minPeriodMs。想整体放慢就调大 startPeriodMs，想加速更快就调大两个 factor。
 */
const SWING_SPEED = {
    startPeriodMs: 6800,
    perStackFactor: 0.08,
    perLevelFactor: 0.1,
    minPeriodMs: 1400,
};

const swingPeriodFor = (state: Pick<GameState, 'stack' | 'level'>): number => {
    const extraCats = Math.max(0, state.stack.length - 2);
    return Math.max(
        SWING_SPEED.minPeriodMs,
        SWING_SPEED.startPeriodMs *
            Math.pow(1 - SWING_SPEED.perStackFactor, extraCats) *
            Math.pow(1 - SWING_SPEED.perLevelFactor, state.level - 1)
    );
};

const SUCCESSES_PER_LEVEL = 4;
const DROP_DURATION_MS = 280;
const COLLAPSE_MS = 1100;

interface Layout {
    narrow: boolean;
    catW: number;
    catH: number;
    spacing: number;
    platformY: number;
    baseCatY: number;
    topStackY: number;
    moverY: number;
    centerX: number;
    amp: number;
}

interface StackCat {
    id: number;
    x: number;
}

interface MovingCat {
    x: number;
    y: number;
    phase: number;
    dropT: number;
    fromX: number;
    fromY: number;
    toX: number;
    toY: number;
}

interface FlyingCat {
    x: number;
    y: number;
    vx: number;
    vy: number;
    rotation: number;
    vr: number;
}

interface FloatText {
    x: number;
    y: number;
    text: string;
    life: number;
    duration: number;
    color: string;
}

type GamePhase = 'aiming' | 'dropping' | 'collapsing';

interface GameState {
    stack: StackCat[];
    moving: MovingCat;
    motion: FusionMotion;
    phase: GamePhase;
    score: number;
    successes: number;
    level: number;
    drift: number;
    towerScroll: number;
    floaters: FloatText[];
    flying: FlyingCat[];
    collapseMs: number;
    overSent: boolean;
    hintVisible: boolean;
    elapsed: number;
    nextId: number;
}

const getLayout = (width: number, height: number): Layout => {
    const narrow = width < 640;
    const catW = Math.max(
        96,
        Math.min(width * (narrow ? 0.3 : 0.22), height * (narrow ? 0.2 : 0.32), 300)
    );
    const catH = catW * CAT_ASPECT;
    const spacing = catH * 0.5;
    const platformY = height * (narrow ? 0.8 : 0.82);
    const baseCatY = platformY - catH * 0.43;
    const topStackY = baseCatY - spacing * 2;
    const moverY = Math.max(catH * 0.8 + 66, topStackY - catH * 1.15);
    return {
        narrow,
        catW,
        catH,
        spacing,
        platformY,
        baseCatY,
        topStackY,
        moverY,
        centerX: width / 2,
        // 摆动幅度要给“完全分开”的红蓝两版留位置，否则极限分离时会被屏幕裁掉
        amp: Math.max(
            24,
            Math.min(width * 0.3, (width - catW * (1 + FUSION_CONFIG.maxOffsetRatio)) / 2 - 10)
        ),
    };
};

const toleranceFor = (layout: Layout, state: GameState): number => {
    const levelFactor = Math.max(0.7, 1 - (state.level - 1) * 0.045);
    const heightFactor = Math.max(0.62, 1 - (state.stack.length - 2) * 0.035);
    return layout.catW * 0.3 * levelFactor * heightFactor;
};

const driftLimitFor = (layout: Layout, state: GameState): number => {
    return layout.catW * Math.max(0.4, 0.62 - (state.stack.length - 2) * 0.015);
};

const drawBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layout: Layout
): void => {
    // 粉色主题：顶部保持浅粉，让页面顶栏的深色标题 / 分数清晰可读
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#FFE8F5');
    grad.addColorStop(0.22, '#FFC9E7');
    grad.addColorStop(0.52, '#FF95D4');
    grad.addColorStop(0.8, '#E45FA8');
    grad.addColorStop(1, '#A93279');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 猫塔背后的大片柔光（参考图里的粉白圆形光晕）
    const glowX = layout.centerX;
    const glowY = layout.platformY - layout.catH * 2.1;
    const glowR = Math.max(width, height) * 0.55;
    const glow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, glowR);
    glow.addColorStop(0, 'rgba(255, 250, 253, 0.55)');
    glow.addColorStop(0.5, 'rgba(255, 205, 235, 0.28)');
    glow.addColorStop(1, 'rgba(255, 140, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // 云朵点缀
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
    cloud(width * 0.18, height * 0.13, Math.max(0.6, width / 1200), 0.5);
    cloud(width * 0.82, height * 0.22, Math.max(0.5, width / 1500), 0.4);
    cloud(width * 0.5, height * 0.09, Math.max(0.45, width / 1700), 0.34);

    // 背景漂浮的粉色光点
    for (let i = 0; i < 8; i += 1) {
        const x = width * ((i + 1) / 9) + Math.sin(i * 1.7) * 24;
        const y = height * (0.2 + (i % 4) * 0.16) + Math.cos(i) * 18;
        const r = Math.min(width, height) * (0.028 + (i % 3) * 0.01);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // 底部草地
    const grassBase = height * 0.955;
    const blades = Math.max(18, Math.floor(width / 16));
    for (let i = 0; i < blades; i += 1) {
        const x = (width / blades) * i + 4;
        const sway = Math.sin(i * 0.8) * 5;
        const bladeH = 16 + ((i * 37) % 30);
        ctx.fillStyle = i % 3 === 0 ? '#2C8C56' : i % 3 === 1 ? '#4BC06E' : '#237847';
        ctx.beginPath();
        ctx.moveTo(x, height);
        ctx.lineTo(x + 5 + sway * 0.3, grassBase - bladeH);
        ctx.lineTo(x + 10, height);
        ctx.closePath();
        ctx.fill();
    }
};

const drawFlower = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layout: Layout
): void => {
    const cx = layout.centerX;
    const cy = layout.platformY;
    const s = layout.catW / 220;

    // 花茎
    ctx.strokeStyle = '#2E8B57';
    ctx.lineWidth = Math.max(8, 16 * s);
    ctx.beginPath();
    ctx.moveTo(cx, cy + 12 * s);
    ctx.quadraticCurveTo(cx + 34 * s, height * 0.93, cx + 12 * s, height + 12);
    ctx.stroke();

    // 叶子
    ctx.fillStyle = '#2F9E5F';
    ctx.beginPath();
    ctx.ellipse(cx + 34 * s, height * 0.9, 38 * s, 16 * s, -0.55, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(cx + 6 * s, height * 0.945, 30 * s, 13 * s, 0.5, 0, Math.PI * 2);
    ctx.fill();

    // 花瓣
    const petalCount = 11;
    for (let i = 0; i < petalCount; i += 1) {
        const angle = (i / petalCount) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(angle) * 68 * s;
        const py = cy + Math.sin(angle) * 30 * s;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);
        ctx.fillStyle = i % 2 === 0 ? '#B3135F' : '#D81B72';
        ctx.beginPath();
        ctx.ellipse(0, 0, 56 * s, 26 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // 花心
    ctx.fillStyle = '#F4D2A8';
    ctx.beginPath();
    ctx.ellipse(cx, cy, 68 * s, 32 * s, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(203, 156, 110, 0.35)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + 4 * s, 42 * s, 16 * s, 0, 0, Math.PI * 2);
    ctx.fill();
};

const drawRoundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    fill: string
): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
};

export const DiecocoGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
    onGameOver,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const rendererRef = useRef<FusionPairRenderer | null>(null);
    const gameRef = useRef<GameState | null>(null);
    const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
    const initializedRef = useRef(false);
    const sizeRef = useRef({ width: 0, height: 0 });
    const directionRef = useRef<'red-left' | 'blue-left'>('red-left');
    const [assetsReady, setAssetsReady] = useState(false);
    const [direction, setDirection] = useFusionDirection();
    const [started, setStarted] = useState(false);

    const onScoreRef = useRef(onScore);
    const onGameOverRef = useRef(onGameOver);
    useEffect(() => {
        onScoreRef.current = onScore;
    }, [onScore]);
    useEffect(() => {
        onGameOverRef.current = onGameOver;
    }, [onGameOver]);
    useEffect(() => {
        directionRef.current = direction;
    }, [direction]);

    // 矢量绘制的猫精灵：第一帧前同步生成白色掩码，不依赖网络素材
    useEffect(() => {
        rendererRef.current = new FusionPairRenderer(createCatSprite(), {
            maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
            // 融合成黑猫时保留白色五官（眼睛/鼻子/嘴）
            highlightDetails: true,
        });
        setAssetsReady(true);
    }, []);

    // Canvas 尺寸 / DPR
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || width <= 0 || height <= 0) return;
        const dpr = window.devicePixelRatio || 1;
        canvas.width = width * dpr;
        canvas.height = height * dpr;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        // 画布每帧都会被完整背景覆盖，关闭 alpha 可减少合成开销
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(dpr, dpr);
        }
    }, [width, height]);

    const initGame = useCallback((layout: Layout) => {
        // 融合运动使用独立时钟 + 固定起始相位，与摆动/叠塔逻辑完全无关
        const motion = new FusionMotion(FUSION_CONFIG, FUSION_PHASE_OFFSET_MS);
        gameRef.current = {
            stack: [
                { id: 1, x: layout.centerX },
                { id: 2, x: layout.centerX },
            ],
            moving: {
                x: layout.centerX - layout.amp,
                y: layout.moverY,
                phase: -Math.PI / 2,
                dropT: 0,
                fromX: 0,
                fromY: 0,
                toX: 0,
                toY: 0,
            },
            motion,
            phase: 'aiming',
            score: 0,
            successes: 0,
            level: 1,
            drift: 0,
            towerScroll: 0,
            floaters: [],
            flying: [],
            collapseMs: 0,
            overSent: false,
            hintVisible: true,
            elapsed: 0,
            nextId: 3,
        };
    }, []);

    const startCollapse = useCallback((layout: Layout) => {
        const state = gameRef.current;
        if (!state) return;
        state.phase = 'collapsing';
        state.collapseMs = 0;

        const flying: FlyingCat[] = state.stack.map((cat, index) => {
            const y = layout.baseCatY - index * layout.spacing + state.towerScroll;
            return {
                x: cat.x,
                y,
                vx: (Math.random() - 0.5) * 900,
                vy: -420 - Math.random() * 360,
                rotation: 0,
                vr: (Math.random() - 0.5) * 8,
            };
        });
        flying.push({
            x: state.moving.x,
            y: state.moving.y,
            vx: (Math.random() - 0.5) * 600,
            vy: -340 - Math.random() * 260,
            rotation: 0,
            vr: (Math.random() - 0.5) * 7,
        });
        state.flying = flying;
        playSound('wrong');
    }, []);

    const update = useCallback(
        (dt: number, layout: Layout) => {
            const state = gameRef.current;
            if (!state) return;
            state.elapsed += dt;
            const frame = state.motion.update(dt);
            const moving = state.moving;

            if (state.phase === 'aiming') {
                const periodMs = swingPeriodFor(state);
                moving.phase += dt * (Math.PI * 2 / periodMs);
                const amp = Math.min(
                    layout.amp * (1 + (state.level - 1) * 0.03),
                    (width - layout.catW * (1 + FUSION_CONFIG.maxOffsetRatio)) / 2 - 10
                );
                moving.x = layout.centerX + amp * Math.sin(moving.phase);
                moving.y = layout.moverY + Math.sin(state.elapsed * 0.002) * 3;
            } else if (state.phase === 'dropping') {
                moving.dropT += dt / DROP_DURATION_MS;
                const p = Math.min(1, moving.dropT);
                moving.x = moving.fromX + (moving.toX - moving.fromX) * p;
                moving.y = moving.fromY + (moving.toY - moving.fromY) * (p * p);

                if (p >= 1) {
                    const topCat = state.stack[state.stack.length - 1];
                    const dx = moving.x - topCat.x;
                    const tolerance = toleranceFor(layout, state);
                    const driftAfter = state.drift + dx;

                    if (
                        Math.abs(dx) > tolerance ||
                        Math.abs(driftAfter) > driftLimitFor(layout, state)
                    ) {
                        startCollapse(layout);
                    } else {
                        state.stack.push({ id: state.nextId, x: moving.x });
                        state.nextId += 1;
                        state.drift = driftAfter;
                        state.successes += 1;

                        const alignment = 1 - Math.min(1, Math.abs(dx) / tolerance);
                        const points = 10 + Math.round(8 * alignment) + (alignment > 0.85 ? 2 : 0);
                        state.score += points;
                        onScoreRef.current(points);

                        state.floaters.push({
                            x: moving.x,
                            y: moving.toY - layout.catH * 0.22,
                            text: alignment > 0.85 ? '完美!' : `+${points}`,
                            life: 0,
                            duration: 900,
                            color: alignment > 0.85 ? '#FFE066' : '#FFFFFF',
                        });

                        const nextLevel = 1 + Math.floor(state.successes / SUCCESSES_PER_LEVEL);
                        if (nextLevel > state.level) {
                            state.level = nextLevel;
                            state.motion.setCycleMs(FUSION_CONFIG.cycleMs / (1 + (nextLevel - 1) * 0.08));
                            state.floaters.push({
                                x: layout.centerX,
                                y: layout.moverY - 30,
                                text: `第 ${nextLevel} 关`,
                                life: 0,
                                duration: 1200,
                                color: '#8CF7FF',
                            });
                        }

                        playSound('correct');
                        state.phase = 'aiming';
                        state.hintVisible = false;
                        moving.phase = -Math.PI / 2;
                        moving.x = layout.centerX - layout.amp;
                        moving.y = layout.moverY;
                        moving.dropT = 0;
                    }
                }
            } else if (state.phase === 'collapsing') {
                state.collapseMs += dt;
                state.flying.forEach((cat) => {
                    cat.x += (cat.vx * dt) / 1000;
                    cat.y += (cat.vy * dt) / 1000;
                    cat.vy += (1200 * dt) / 1000;
                    cat.rotation += (cat.vr * dt) / 1000;
                });
                if (state.collapseMs >= COLLAPSE_MS && !state.overSent) {
                    state.overSent = true;
                    onGameOverRef.current();
                }
            }

            const extraSink = state.stack.length > 3 ? layout.catH * 0.22 : 0;
            const targetScroll = Math.max(
                0,
                (state.stack.length - 3) * layout.spacing + extraSink
            );
            state.towerScroll += (targetScroll - state.towerScroll) * Math.min(1, dt / 120);

            state.floaters.forEach((floater) => {
                floater.life += dt;
            });
            state.floaters = state.floaters.filter((floater) => floater.life < floater.duration);

            // 供调试 / 自动化测试读取
            if ((import.meta as any).env?.DEV) {
                (window as any).__diecocoDebug = {
                    phase: state.phase,
                    score: state.score,
                    level: state.level,
                    successes: state.successes,
                    stackCount: state.stack.length,
                    movingX: moving.x,
                    topX: state.stack[state.stack.length - 1]?.x ?? layout.centerX,
                    tolerance: toleranceFor(layout, state),
                    fusionSpread: frame.spread,
                    fusionPhase: frame.phase,
                    fusionCycles: frame.cycles,
                    direction: directionRef.current,
                    swingPeriodMs: swingPeriodFor(state),
                    fusionCycleMs: state.motion.config.cycleMs,
                    reverseAt: state.motion.config.reverseAt,
                    maxOffsetRatio: state.motion.config.maxOffsetRatio,
                    layout: {
                        centerX: layout.centerX,
                        catW: layout.catW,
                        catH: layout.catH,
                        amp: layout.amp,
                        moverY: layout.moverY,
                        spacing: layout.spacing,
                        baseCatY: layout.baseCatY,
                        topStackY:
                            layout.baseCatY -
                            (state.stack.length - 1) * layout.spacing +
                            state.towerScroll,
                        towerScroll: state.towerScroll,
                    },
                };
            }
        },
        [width, startCollapse]
    );

    const draw = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = gameRef.current;
            const renderer = rendererRef.current;
            if (!canvas || !ctx || !state || !renderer) return;

            const frameNow: FusionFrame = state.motion.frame;
            const layerKey = `${width}x${height}`;
            const getLayer = (
                cacheRef: React.MutableRefObject<{ key: string; canvas: HTMLCanvasElement } | null>,
                prefix: string,
                painter: (layerCtx: CanvasRenderingContext2D) => void
            ) => {
                const cached = cacheRef.current;
                if (cached && cached.key === `${prefix}-${layerKey}`) return cached.canvas;
                const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
                const layer = document.createElement('canvas');
                layer.width = Math.ceil(width * scale);
                layer.height = Math.ceil(height * scale);
                const layerCtx = layer.getContext('2d')!;
                layerCtx.scale(scale, scale);
                painter(layerCtx);
                cacheRef.current = { key: `${prefix}-${layerKey}`, canvas: layer };
                return layer;
            };

            // 背景和花朵是静态图层，合并缓存后每帧只做一次全屏 drawImage
            const bgLayer = getLayer(bgCacheRef, 'bg', (layerCtx) => {
                drawBackground(layerCtx, width, height, layout);
                drawFlower(layerCtx, width, height, layout);
            });
            ctx.drawImage(bgLayer, 0, 0, width, height);

            const drawOneCat = (x: number, y: number, alpha = 1, rotation = 0) => {
                renderer.draw(ctx, frameNow, x, y, {
                    width: layout.catW,
                    direction: directionRef.current,
                    alpha,
                    rotation,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                });
            };

            const catY = (index: number) =>
                layout.baseCatY - index * layout.spacing + state.towerScroll;
            const hiddenCut = layout.platformY + layout.catH * 0.08;

            // 花心以下的旧猫会被花朵遮住，不再绘制，保证画面里始终是 3 只完整猫
            // 花心以上的猫：从下往上叠
            state.stack.forEach((cat, index) => {
                const y = catY(index);
                if (y <= hiddenCut) drawOneCat(cat.x, y);
            });

            if (state.phase !== 'collapsing') {
                drawOneCat(
                    state.moving.x,
                    state.moving.y,
                    1,
                    state.phase === 'aiming' ? Math.sin(state.moving.phase) * 0.035 : 0
                );
            }

            // 倒塌时猫全部飞出去
            state.flying.forEach((cat) => {
                drawOneCat(cat.x, cat.y, 1, cat.rotation);
            });

            // 对齐提示：最上面一只猫头顶的小箭头
            if (state.phase === 'aiming') {
                const topCat = state.stack[state.stack.length - 1];
                const topY = catY(state.stack.length - 1);
                const tolerance = toleranceFor(layout, state);
                const aligned = Math.abs(state.moving.x - topCat.x) <= tolerance;
                ctx.save();
                ctx.strokeStyle = aligned ? 'rgba(126, 255, 178, 0.95)' : 'rgba(255,255,255,0.6)';
                ctx.lineWidth = 2;
                const markerY = topY - layout.catH * 0.32;
                ctx.beginPath();
                ctx.moveTo(topCat.x - 9, markerY - 7);
                ctx.lineTo(topCat.x, markerY + 3);
                ctx.lineTo(topCat.x + 9, markerY - 7);
                ctx.stroke();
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
                ctx.strokeStyle = 'rgba(40, 8, 55, 0.85)';
                ctx.strokeText(floater.text, floater.x, floater.y - p * 42);
                ctx.fillStyle = floater.color;
                ctx.fillText(floater.text, floater.x, floater.y - p * 42);
                ctx.restore();
            });

            // 关卡信息
            const badgeY = layout.narrow ? 62 : 68;
            ctx.save();
            ctx.font = `bold ${layout.narrow ? 13 : 15}px "Microsoft YaHei", sans-serif`;
            const badgeText = `第 ${state.level} 关  ·  已叠 ${state.stack.length} 只`;
            const textW = ctx.measureText(badgeText).width;
            drawRoundRect(ctx, 14, badgeY, textW + 24, 28, 14, 'rgba(24, 4, 36, 0.55)');
            ctx.fillStyle = 'rgba(255, 244, 255, 0.92)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, 26, badgeY + 14);
            ctx.restore();

            // 操作提示
            if (state.hintVisible && state.phase !== 'collapsing') {
                const hintY = height - (layout.narrow ? 92 : 78);
                const line1 = '移动小猫对准下方的猫';
                const line2 = '点击任意位置放下';
                ctx.save();
                ctx.font = `${layout.narrow ? 15 : 17}px "Microsoft YaHei", sans-serif`;
                const w1 = ctx.measureText(line1).width;
                const w2 = ctx.measureText(line2).width;
                const boxW = Math.max(w1, w2) + 36;
                drawRoundRect(
                    ctx,
                    layout.centerX - boxW / 2,
                    hintY - 18,
                    boxW,
                    62,
                    18,
                    'rgba(24, 4, 36, 0.6)'
                );
                ctx.fillStyle = 'rgba(255, 244, 255, 0.95)';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(line1, layout.centerX, hintY);
                ctx.fillText(line2, layout.centerX, hintY + 24);
                ctx.restore();
            }

            if (state.phase === 'collapsing' && state.collapseMs > 240) {
                ctx.save();
                ctx.font = `bold ${layout.narrow ? 24 : 34}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 5;
                ctx.strokeStyle = 'rgba(40, 8, 55, 0.85)';
                ctx.strokeText('猫猫摔倒啦！', layout.centerX, height * 0.36);
                ctx.fillStyle = '#FFE066';
                ctx.fillText('猫猫摔倒啦！', layout.centerX, height * 0.36);
                ctx.restore();
            }
        },
        [width, height]
    );

    // 游戏主循环：暂停/继续时保留场上状态，仅在首次进入或尺寸变化时重建
    useEffect(() => {
        if (!isPlaying || !started || !assetsReady || width <= 0 || height <= 0) return;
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

    // 方向选择阶段先画出粉色场景作为预览（不启动动画）
    useEffect(() => {
        if (started || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        initGame(layout);
        draw(layout);
    }, [started, assetsReady, width, height, initGame, draw]);

    const handleDrop = useCallback(() => {
        if (!isPlaying || !started) return;
        const state = gameRef.current;
        if (!state || state.phase !== 'aiming') return;
        const layout = getLayout(width, height);
        const moving = state.moving;
        const targetY = layout.baseCatY - state.stack.length * layout.spacing + state.towerScroll;

        state.phase = 'dropping';
        state.hintVisible = false;
        moving.dropT = 0;
        moving.fromX = moving.x;
        moving.fromY = moving.y;
        moving.toX = moving.x;
        moving.toY = targetY;
        playSound('shoot');
    }, [isPlaying, started, width, height]);

    useEffect(() => {
        if (!isPlaying || !started) return;
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === ' ' || event.key === 'Enter') {
                event.preventDefault();
                handleDrop();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [isPlaying, started, handleDrop]);

    useEffect(() => {
        if (!(import.meta as any).env?.DEV) return;
        return () => {
            delete (window as any).__diecocoDebug;
        };
    }, []);

    // 验证用入口：临时把折返点调到 1.0，截取“完全分开（零黑）”的极限帧
    useEffect(() => {
        if (!(import.meta as any).env?.DEV) return;
        (window as any).__diecocoDebugApi = {
            setReverseAt: (value: number) => {
                const state = gameRef.current;
                if (!state) return;
                state.motion.config.reverseAt = Math.min(1, Math.max(0.05, value));
            },
            setPaused: (paused: boolean) => {
                const state = gameRef.current;
                if (!state) return;
                if (paused) state.motion.pause();
                else state.motion.play();
            },
        };
        return () => {
            delete (window as any).__diecocoDebugApi;
        };
    }, []);

    return (
        <div className="relative w-full h-full">
            <canvas
                ref={canvasRef}
                onPointerDown={handleDrop}
                className="block w-full h-full touch-none"
            />
            {started && (
                <div className="absolute left-3 bottom-3 z-10">
                    <FusionDirectionToggle value={direction} onChange={setDirection} />
                </div>
            )}
            {!started && assetsReady && (
                <FusionDirectionStartOverlay
                    value={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                    subtitle="每只小猫都由红色版和蓝色版组成，融合时重叠部分显示为黑色。先选好红蓝方位再开始。"
                />
            )}
        </div>
    );
};
