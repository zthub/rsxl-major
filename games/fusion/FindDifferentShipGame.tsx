import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { FusionDirection, FusionFrame, FusionMotion, FusionMotionConfig } from './fusionMotion';
import { FusionPairRenderer } from './fusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from './FusionDirectionToggle';
import {
    createShipSprite,
    DIFF_VARIANTS,
    HULL_FAMILIES,
    HullFamily,
    SHIP_ASPECT,
    ShipVariantId,
} from './spaceshipSprite';
import { FindDifferentShipStartOverlay } from './FindDifferentShipStartOverlay';

/**
 * 找不同-飞船（g4-10）
 *
 * 玩法（对应游戏说明「找不同-飞船」）：
 * - 多艘飞船以固定速率从顶部往下落，其中只有一艘细节不同；
 * - 点击不一样的那艘：正确 / 错误都给明确提示；
 * - 迟迟不点或船落到底部，飞船会从顶部不同位置继续落下；
 * - 每艘飞船都由红色版 + 蓝色版组成，持续「分开 → 接近完全分离 → 融合」，
 *   重叠区域由通用融合渲染模块压成纯黑。
 *
 * 融合节奏完全由 FusionMotion 自己的时钟推进，与下落速度、关卡、点击节奏无关。
 */

/**
 * 融合参数标定（来源画布 360 宽）：
 * 飞船剪影水平跨度 = 0.938 - 0.062 = 0.876 个元素宽（左右尾翼最外缘）。
 * FusionMotion 的实际峰值 spread = reverseAt，因此峰值偏移 = maxOffsetRatio * reverseAt。
 * - reverseAt = 0.90：分开到 90% 就回头，符合「分开 → 接近完全分离 → 再融合」。
 * - maxOffsetRatio = 0.98：峰值偏移 = 0.882 个元素宽，略大于 0.876 的剪影跨度，
 *   峰值处红蓝完全错开、重叠黑像素为 0；回头融合时黑色从无到有逐渐铺满。
 */
const FUSION_CONFIG: FusionMotionConfig = {
    cycleMs: 4600,
    maxOffsetRatio: 0.98,
    reverseAt: 0.9,
    holdFusedMs: 260,
    // 最大分离后停留一小会儿，让「接近完全分离」这一帧稳定可见
    holdSpreadMs: 110,
    direction: 'red-left',
};

/** 融合时钟固定起始相位（毫秒），避免开局第一帧正好完全融合 */
const FUSION_PHASE_OFFSET_MS = 900;

/** 每找到一个升一关 */
const FINDS_PER_LEVEL = 3;
const SCORE_PER_FIND = 10;
const CORRECT_FEEDBACK_MS = 1050;
const WRONG_FEEDBACK_MS = 520;
/** 本轮迟迟没点时给一点柔光提示（帮助儿童，不算作弊） */
const HINT_DELAY_MS = 12000;

interface Layout {
    narrow: boolean;
    count: number;
    cols: number;
    rows: number;
    colW: number;
    colCenters: number[];
    shipW: number;
    shipH: number;
    fieldTop: number;
    topY: number;
    rowGap: number;
    speedPerSec: number;
}

interface ShipEntity {
    id: number;
    col: number;
    x: number;
    y: number;
    family: HullFamily;
    variant: ShipVariantId;
    isOdd: boolean;
    found: boolean;
    shakeMs: number;
    /** 落到底部后在屏幕上方排队，等同列前方飞船让出空间再重新落下 */
    waiting: boolean;
}

interface FloatText {
    x: number;
    y: number;
    text: string;
    life: number;
    duration: number;
    color: string;
    big?: boolean;
}

type GamePhase = 'playing' | 'feedback';

interface GameState {
    ships: ShipEntity[];
    oddId: number;
    motion: FusionMotion;
    phase: GamePhase;
    score: number;
    finds: number;
    level: number;
    mistakes: number;
    feedbackMs: number;
    feedbackOk: boolean;
    roundElapsed: number;
    floaters: FloatText[];
    hintVisible: boolean;
    initialHint: boolean;
    lastWrongId: number;
    nextId: number;
    /** 上一轮的「船体:差异」组合，用于避免连续重复 */
    lastDesign: string;
    /** 上一轮的差异类型，避免连续两轮都是同一种找不同 */
    lastVariant: ShipVariantId | null;
}

const shipCountFor = (width: number, level: number): number => {
    const cap = width < 640 ? 5 : 6;
    return Math.min(cap, 3 + level);
};

const getLayout = (width: number, height: number, level: number): Layout => {
    const narrow = width < 640;
    const count = shipCountFor(width, level);
    // 移动端固定两列（三列时飞船太小，舷窗差异看不清）；桌面 5 艘以上排三列
    const cols = narrow || count <= 4 ? 2 : 3;
    const rows = Math.ceil(count / cols);
    const marginX = narrow ? 10 : 24;
    const colW = (width - marginX * 2) / cols;
    // 两版合起来的最宽状态是 shipW*(1+maxOffsetRatio)，必须整列放得下
    const shipW = Math.max(
        54,
        Math.min(
            (colW * 0.9) / (1 + FUSION_CONFIG.maxOffsetRatio),
            width * 0.205,
            height * 0.15,
            150
        )
    );
    const shipH = shipW * SHIP_ASPECT;
    const fieldTop = narrow ? 96 : 94;
    const topY = fieldTop + shipH * 0.6;
    // 初始铺开范围控制在屏幕中部偏上，避免开局上下两排隔着大片空白
    const rowGap =
        rows > 1 ? (Math.min(height * 0.72, height - shipH * 0.55) - topY) / (rows - 1) : 0;
    const colCenters = Array.from({ length: cols }, (_, index) => marginX + colW * (index + 0.5));
    // 下落速度按屏幕高度换算：线条画比实心图形更需要看清细节，整体比原版慢约 20%；
    // 关卡越高略快，且有上限，儿童可接受
    const speedPerSec = Math.min(height * 0.07, height * 0.038 * (1 + (level - 1) * 0.07));
    return {
        narrow,
        count,
        cols,
        rows,
        colW,
        colCenters,
        shipW,
        shipH,
        fieldTop,
        topY,
        rowGap,
        speedPerSec,
    };
};

const makeSlotList = (cols: number, rows: number): { col: number; row: number }[] => {
    const slots: { col: number; row: number }[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            slots.push({ col, row });
        }
    }
    return slots;
};

const shuffleInPlace = <T,>(list: T[]): T[] => {
    for (let i = list.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
};

/** 重新铺一轮飞船：随机船体 + 随机位置 + 随机一艘为异类 */
const fillRound = (state: GameState, layout: Layout): void => {
    const slots = shuffleInPlace(makeSlotList(layout.cols, layout.rows)).slice(0, layout.count);
    const oddIndex = Math.floor(Math.random() * slots.length);

    // 船体与差异随机组合；避免连续两轮出现同一种差异 / 同一组合
    let family: HullFamily = 'rocket';
    let oddVariant: ShipVariantId = 'antenna';
    for (let attempt = 0; attempt < 16; attempt += 1) {
        family = HULL_FAMILIES[Math.floor(Math.random() * HULL_FAMILIES.length)];
        oddVariant = DIFF_VARIANTS[Math.floor(Math.random() * DIFF_VARIANTS.length)];
        if (oddVariant !== state.lastVariant && `${family}:${oddVariant}` !== state.lastDesign) {
            break;
        }
    }
    state.lastDesign = `${family}:${oddVariant}`;
    state.lastVariant = oddVariant;

    state.ships = slots.map((slot, index) => {
        const ship: ShipEntity = {
            id: state.nextId,
            col: slot.col,
            x:
                layout.colCenters[slot.col] +
                (Math.random() - 0.5) * layout.colW * 0.12,
            y: layout.topY + slot.row * layout.rowGap + (Math.random() - 0.5) * layout.shipH * 0.12,
            family,
            variant: index === oddIndex ? oddVariant : 'base',
            isOdd: index === oddIndex,
            found: false,
            shakeMs: 0,
            waiting: false,
        };
        state.nextId += 1;
        return ship;
    });
    state.oddId = state.ships[oddIndex].id;
    state.phase = 'playing';
    state.mistakes = 0;
    state.roundElapsed = 0;
    state.hintVisible = false;
    state.feedbackMs = 0;
    state.feedbackOk = false;
};

/** 粉色融合视背景（静态层，按尺寸缓存后每帧只 drawImage 一次） */
const drawBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
): void => {
    // 1. 粉色纵向渐变，顶部保持浅粉，保证页面顶栏深色文字可读
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#FFE9F7');
    grad.addColorStop(0.22, '#FFC9E7');
    grad.addColorStop(0.52, '#FFA7DD');
    grad.addColorStop(0.8, '#E45FA8');
    grad.addColorStop(1, '#A93279');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 2. 左上角柔光星云，先铺一层浅色，拉开远近层次
    const nebX = width * 0.24;
    const nebY = height * 0.26;
    const nebR = Math.min(width, height) * 0.52;
    const nebula = ctx.createRadialGradient(nebX, nebY, 0, nebX, nebY, nebR);
    nebula.addColorStop(0, 'rgba(255, 238, 252, 0.34)');
    nebula.addColorStop(0.55, 'rgba(255, 176, 236, 0.14)');
    nebula.addColorStop(1, 'rgba(255, 176, 236, 0)');
    ctx.fillStyle = nebula;
    ctx.fillRect(0, 0, width, height);

    // 3. 中央大片品红圆盘（参考示例图的层次：外圈渐隐 + 中心更亮）
    const discX = width * 0.5;
    const discY = height * 0.52;
    const discR = Math.max(width, height) * 0.62;
    const disc = ctx.createRadialGradient(discX, discY, 0, discX, discY, discR);
    // 线条画线内透明，圆盘中心略浅一点，保证红色细线在粉色背景上也能看清
    disc.addColorStop(0, 'rgba(255, 92, 214, 0.50)');
    disc.addColorStop(0.46, 'rgba(255, 62, 196, 0.34)');
    disc.addColorStop(0.8, 'rgba(238, 38, 172, 0.20)');
    disc.addColorStop(1, 'rgba(238, 38, 172, 0)');
    ctx.fillStyle = disc;
    ctx.fillRect(0, 0, width, height);

    // 圆盘边缘的极细亮环，让大圆盘有明确边界
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 226, 249, 0.18)';
    ctx.lineWidth = Math.max(1.5, width / 700);
    ctx.beginPath();
    ctx.arc(discX, discY, discR * 0.985, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    const core = ctx.createRadialGradient(discX, discY, 0, discX, discY, discR * 0.62);
    core.addColorStop(0, 'rgba(255, 240, 251, 0.38)');
    core.addColorStop(0.55, 'rgba(255, 205, 240, 0.18)');
    core.addColorStop(1, 'rgba(255, 205, 240, 0)');
    ctx.fillStyle = core;
    ctx.fillRect(0, 0, width, height);

    // 3. 同心细弧，增加空间层次
    ctx.save();
    ctx.lineWidth = Math.max(1, width / 900);
    for (let i = 0; i < 3; i += 1) {
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.10 - i * 0.02})`;
        ctx.beginPath();
        ctx.arc(discX, discY, discR * (0.34 + i * 0.2), 0, Math.PI * 2);
        ctx.stroke();
    }
    ctx.restore();

    // 4. 星点（固定种子，保证每帧一致）
    let seed = 20261105;
    const random = () => {
        seed = (seed * 1664525 + 1013904223) % 4294967296;
        return seed / 4294967296;
    };
    const starCount = Math.max(60, Math.floor((width * height) / 11000));
    for (let i = 0; i < starCount; i += 1) {
        const x = random() * width;
        const y = random() * height * 0.92;
        const r = 0.7 + random() * 1.8 * Math.max(1, width / 1200);
        const alpha = 0.22 + random() * 0.45;
        const tint = random();
        ctx.fillStyle =
            tint < 0.22 ? `rgba(255, 220, 245, ${alpha})` : `rgba(255, 255, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();

        // 少量十字星芒，拉开星空的层次
        if (tint > 0.86 && r > 1.3) {
            const reach = r * 2.8;
            ctx.save();
            ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.9})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(x - reach, y);
            ctx.lineTo(x + reach, y);
            ctx.moveTo(x, y - reach);
            ctx.lineTo(x, y + reach);
            ctx.stroke();
            ctx.restore();
        }
    }

    // 5. 底部深色渐隐，压住画面下沿
    const bottom = ctx.createLinearGradient(0, height * 0.82, 0, height);
    bottom.addColorStop(0, 'rgba(92, 16, 74, 0)');
    bottom.addColorStop(1, 'rgba(78, 10, 62, 0.38)');
    ctx.fillStyle = bottom;
    ctx.fillRect(0, height * 0.82, width, height * 0.18);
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

export const FindDifferentShipGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const renderersRef = useRef<Map<string, FusionPairRenderer> | null>(null);
    const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
    const gameRef = useRef<GameState | null>(null);
    const initializedRef = useRef(false);
    const sizeRef = useRef({ width: 0, height: 0 });
    const directionRef = useRef<FusionDirection>('red-left');

    const [assetsReady, setAssetsReady] = useState(false);
    const [direction, setDirection] = useFusionDirection();
    const [started, setStarted] = useState(false);

    const onScoreRef = useRef(onScore);
    useEffect(() => {
        onScoreRef.current = onScore;
    }, [onScore]);
    useEffect(() => {
        directionRef.current = direction;
    }, [direction]);

    // 渲染器按「船体系列 + 差异变体」惰性缓存：同设计的飞船复用同一套红蓝成品
    useEffect(() => {
        const cache = new Map<string, FusionPairRenderer>();
        renderersRef.current = cache;
        HULL_FAMILIES.forEach((family) => {
            cache.set(
                `${family}:base`,
                new FusionPairRenderer(createShipSprite(family, 'base'), {
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                })
            );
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
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(dpr, dpr);
        }
    }, [width, height]);

    const initGame = useCallback(() => {
        // 融合运动使用独立时钟 + 固定起始相位，与下落、关卡、点击完全无关
        const state: GameState = {
            ships: [],
            oddId: 0,
            motion: new FusionMotion(FUSION_CONFIG, FUSION_PHASE_OFFSET_MS),
            phase: 'playing',
            score: 0,
            finds: 0,
            level: 1,
            mistakes: 0,
            feedbackMs: 0,
            feedbackOk: false,
            roundElapsed: 0,
            floaters: [],
            hintVisible: false,
            initialHint: true,
            lastWrongId: 0,
            nextId: 1,
            lastDesign: '',
            lastVariant: null,
        };
        fillRound(state, getLayout(width, height, 1));
        gameRef.current = state;
    }, [width, height]);

    /** 点击判定流程 */
    const applyShipSelection = useCallback((ship: ShipEntity) => {
        const state = gameRef.current;
        if (!state || state.phase !== 'playing') return;
        const layout = getLayout(width, height, state.level);

        if (ship.isOdd) {
            ship.found = true;
            state.finds += 1;
            state.score += SCORE_PER_FIND;
            onScoreRef.current(SCORE_PER_FIND);
            state.phase = 'feedback';
            state.feedbackMs = 0;
            state.feedbackOk = true;
            state.initialHint = false;
            state.floaters.push({
                x: ship.x,
                y: ship.y - layout.shipH * 0.55,
                text: `找到啦！+${SCORE_PER_FIND}`,
                life: 0,
                duration: CORRECT_FEEDBACK_MS + 200,
                color: '#FFF3A6',
            });
            playSound('correct');
        } else {
            ship.shakeMs = 420;
            state.lastWrongId = ship.id;
            state.mistakes += 1;
            state.phase = 'feedback';
            state.feedbackMs = 0;
            state.feedbackOk = false;
            state.floaters.push({
                x: ship.x,
                y: ship.y - layout.shipH * 0.5,
                text: '不是这艘，再看看',
                life: 0,
                duration: WRONG_FEEDBACK_MS + 260,
                color: '#FFD9EA',
            });
            // 同一轮错两次后，给异类加一层柔光引导
            if (state.mistakes >= 2) state.hintVisible = true;
            playSound('wrong');
        }
    }, [width, height]);

    const update = useCallback((dt: number) => {
        const state = gameRef.current;
        if (!state) return;
        const layout = getLayout(width, height, state.level);

        // 融合时钟始终独立推进
        state.motion.update(dt);

        if (state.phase === 'playing') {
            state.roundElapsed += dt;
            if (state.roundElapsed > HINT_DELAY_MS) state.hintVisible = true;
            if (state.roundElapsed > 6000) state.initialHint = false;

            const fall = (layout.speedPerSec * dt) / 1000;
            state.ships.forEach((ship) => {
                if (ship.shakeMs > 0) ship.shakeMs = Math.max(0, ship.shakeMs - dt);

                // 已排队的飞船：等同列前方飞船让出足够的垂直间距，再从顶部不同位置重新落下
                if (ship.waiting) {
                    const highestY = state.ships.reduce(
                        (min, other) =>
                            other.id !== ship.id && other.col === ship.col && !other.waiting
                                ? Math.min(min, other.y)
                                : min,
                        Number.POSITIVE_INFINITY
                    );
                    if (highestY > layout.fieldTop + layout.shipH * 1.75) {
                        ship.waiting = false;
                        ship.y = layout.fieldTop + layout.shipH * 0.55;
                        ship.x =
                            layout.colCenters[ship.col] +
                            (Math.random() - 0.5) * layout.colW * 0.16;
                    }
                    return;
                }

                ship.y += fall;

                // 落到底部：先移到画面外上方排队，避免半截船卡在顶栏里
                if (ship.y + layout.shipH * 0.5 > height + 4) {
                    ship.waiting = true;
                    ship.y = layout.fieldTop - layout.shipH * 3;
                    ship.x =
                        layout.colCenters[ship.col] +
                        (Math.random() - 0.5) * layout.colW * 0.16;
                }
            });
        } else {
            state.feedbackMs += dt;
            if (state.feedbackMs >= (state.feedbackOk ? CORRECT_FEEDBACK_MS : WRONG_FEEDBACK_MS)) {
                if (state.feedbackOk) {
                    const nextLevel = 1 + Math.floor(state.finds / FINDS_PER_LEVEL);
                    const levelUp = nextLevel > state.level;
                    state.level = nextLevel;
                    fillRound(state, getLayout(width, height, state.level));
                    if (levelUp) {
                        state.floaters.push({
                            x: width / 2,
                            y: height * 0.26,
                            text: `第 ${state.level} 关`,
                            life: 0,
                            duration: 1300,
                            color: '#8CF7FF',
                            big: true,
                        });
                    }
                } else {
                    state.phase = 'playing';
                    state.feedbackMs = 0;
                    state.feedbackOk = false;
                }
            }
        }

        state.floaters.forEach((floater) => {
            floater.life += dt;
        });
        state.floaters = state.floaters.filter((floater) => floater.life < floater.duration);
    }, [width, height]);

    const draw = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = gameRef.current;
            const renderers = renderersRef.current;
            if (!canvas || !ctx || !state || !renderers) return;

            const frameNow: FusionFrame = state.motion.frame;
            const layerKey = `${width}x${height}`;
            const cached = bgCacheRef.current;
            let bgLayer = cached && cached.key === layerKey ? cached.canvas : null;
            if (!bgLayer) {
                const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
                const layer = document.createElement('canvas');
                layer.width = Math.ceil(width * scale);
                layer.height = Math.ceil(height * scale);
                const layerCtx = layer.getContext('2d')!;
                layerCtx.scale(scale, scale);
                drawBackground(layerCtx, width, height);
                bgCacheRef.current = { key: layerKey, canvas: layer };
                bgLayer = layer;
            }
            ctx.drawImage(bgLayer, 0, 0, width, height);

            const now = performance.now();
            const shakeOffset = (ship: ShipEntity) => {
                if (ship.shakeMs <= 0) return 0;
                const progress = 1 - ship.shakeMs / 420;
                return Math.sin(progress * Math.PI * 7) * layout.shipW * 0.09 * (1 - progress);
            };

            const correctFeedback = state.phase === 'feedback' && state.feedbackOk;
            const oddShip = state.ships.find((ship) => ship.isOdd) ?? null;

            state.ships.forEach((ship) => {
                const key = `${ship.family}:${ship.variant}`;
                let renderer = renderers.get(key);
                if (!renderer) {
                    renderer = new FusionPairRenderer(createShipSprite(ship.family, ship.variant), {
                        maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                    });
                    renderers.set(key, renderer);
                }
                renderer.draw(ctx, frameNow, ship.x + shakeOffset(ship), ship.y, {
                    width: layout.shipW,
                    direction: directionRef.current,
                    alpha: correctFeedback && !ship.isOdd ? 0.38 : 1,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                });
            });

            // 提示柔光 / 答对高亮：套在异类飞船外面的脉冲圈
            const drawHalo = (ship: ShipEntity, color: string, strength: number) => {
                const pulse = 0.5 + 0.5 * Math.sin(now * 0.006);
                const radius = layout.shipW * (0.72 + 0.1 * pulse);
                ctx.save();
                ctx.strokeStyle = color;
                ctx.globalAlpha = strength * (0.55 + 0.35 * pulse);
                ctx.lineWidth = Math.max(2, layout.shipW * 0.028);
                ctx.beginPath();
                ctx.arc(ship.x, ship.y, radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            };

            if (state.phase === 'playing' && state.hintVisible && oddShip) {
                drawHalo(oddShip, 'rgba(255, 255, 255, 0.95)', 0.5);
            }
            if (correctFeedback && oddShip) {
                drawHalo(oddShip, 'rgba(140, 255, 190, 0.95)', 0.85);

                // 向外扩散的小星星
                const progress = Math.min(1, state.feedbackMs / CORRECT_FEEDBACK_MS);
                const sparkleR = layout.shipW * (0.6 + progress * 0.85);
                ctx.save();
                for (let i = 0; i < 8; i += 1) {
                    const angle = (i / 8) * Math.PI * 2 + progress * 1.2;
                    const sx = oddShip.x + Math.cos(angle) * sparkleR;
                    const sy = oddShip.y + Math.sin(angle) * sparkleR * 0.8;
                    ctx.globalAlpha = Math.max(0, 1 - progress);
                    ctx.fillStyle = i % 2 === 0 ? '#FFF8B8' : '#FFFFFF';
                    ctx.beginPath();
                    ctx.arc(sx, sy, Math.max(2, layout.shipW * 0.035), 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }
            if (state.phase === 'feedback' && !state.feedbackOk) {
                const wrongShip = state.ships.find((ship) => ship.id === state.lastWrongId);
                if (wrongShip) {
                    ctx.save();
                    ctx.strokeStyle = 'rgba(255, 92, 138, 0.9)';
                    ctx.lineWidth = Math.max(2, layout.shipW * 0.03);
                    ctx.beginPath();
                    ctx.arc(wrongShip.x, wrongShip.y, layout.shipW * 0.72, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }
            }

            // 漂浮文字
            state.floaters.forEach((floater) => {
                const progress = floater.life / floater.duration;
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - progress * progress);
                ctx.font = `bold ${
                    floater.big ? (layout.narrow ? 22 : 30) : layout.narrow ? 16 : 19
                }px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(60, 8, 48, 0.85)';
                ctx.strokeText(floater.text, floater.x, floater.y - progress * 42);
                ctx.fillStyle = floater.color;
                ctx.fillText(floater.text, floater.x, floater.y - progress * 42);
                ctx.restore();
            });

            // 关卡徽标
            const badgeY = layout.narrow ? 60 : 66;
            const foundInLevel = state.finds % FINDS_PER_LEVEL;
            const badgeText = `第 ${state.level} 关 · 已找到 ${foundInLevel}/${FINDS_PER_LEVEL}`;
            ctx.save();
            ctx.font = `bold ${layout.narrow ? 12 : 15}px "Microsoft YaHei", sans-serif`;
            const textW = ctx.measureText(badgeText).width;
            drawRoundRect(ctx, 12, badgeY, textW + 22, 28, 14, 'rgba(60, 8, 52, 0.55)');
            ctx.fillStyle = 'rgba(255, 246, 253, 0.95)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, 23, badgeY + 14);
            ctx.restore();

            // 开局操作提示
            if (state.initialHint && state.phase !== 'feedback') {
                const hintY = height - (layout.narrow ? 104 : 84);
                const line1 = '点击那艘细节不一样的飞船';
                const line2 = '飞船落到底部后会从顶部继续落下';
                ctx.save();
                ctx.font = `${layout.narrow ? 14 : 16}px "Microsoft YaHei", sans-serif`;
                const w1 = ctx.measureText(line1).width;
                const w2 = ctx.measureText(line2).width;
                const boxW = Math.max(w1, w2) + 34;
                drawRoundRect(
                    ctx,
                    width / 2 - boxW / 2,
                    hintY - 18,
                    boxW,
                    58,
                    16,
                    'rgba(60, 8, 52, 0.6)'
                );
                ctx.fillStyle = 'rgba(255, 246, 253, 0.95)';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(line1, width / 2, hintY - 1);
                ctx.fillText(line2, width / 2, hintY + 21);
                ctx.restore();
            }
        },
        [width, height]
    );

    // 命中检测：把两版合起来的宽度都算进去，儿童点到红版或蓝版都算点中
    const findHitShip = useCallback(
        (x: number, y: number, layout: Layout): ShipEntity | null => {
            const state = gameRef.current;
            if (!state) return null;
            const halfW =
                (layout.shipW * (1 + FUSION_CONFIG.maxOffsetRatio)) / 2 + Math.max(3, layout.shipW * 0.03);
            const halfH = layout.shipH * 0.5;
            let best: ShipEntity | null = null;
            let bestDist = Number.POSITIVE_INFINITY;
            state.ships.forEach((ship) => {
                const dx = x - ship.x;
                const dy = y - ship.y;
                if (Math.abs(dx) <= halfW && Math.abs(dy) <= halfH) {
                    const dist = dx * dx + dy * dy;
                    if (dist < bestDist) {
                        best = ship;
                        bestDist = dist;
                    }
                }
            });
            return best;
        },
        []
    );

    const handlePointerDown = useCallback(
        (event: React.PointerEvent<HTMLCanvasElement>) => {
            if (!isPlaying || !started) return;
            const state = gameRef.current;
            if (!state || state.phase !== 'playing') return;
            const canvas = canvasRef.current;
            if (!canvas) return;
            const rect = canvas.getBoundingClientRect();
            const x = event.clientX - rect.left;
            const y = event.clientY - rect.top;
            const layout = getLayout(width, height, state.level);
            const hit = findHitShip(x, y, layout);
            if (hit) applyShipSelection(hit);
        },
        [isPlaying, started, width, height, findHitShip, applyShipSelection]
    );

    // 主循环：暂停/继续保留场上状态，尺寸变化才重建
    useEffect(() => {
        if (!isPlaying || !started || !assetsReady || width <= 0 || height <= 0) return;
        if (
            !initializedRef.current ||
            sizeRef.current.width !== width ||
            sizeRef.current.height !== height
        ) {
            initGame();
            initializedRef.current = true;
            sizeRef.current = { width, height };
        }

        let raf = 0;
        let last = performance.now();
        const tick = (now: number) => {
            const dt = Math.min(now - last, 50);
            last = now;
            update(dt);
            const state = gameRef.current;
            if (state) draw(getLayout(width, height, state.level));
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [isPlaying, started, assetsReady, width, height, initGame, update, draw]);

    // 方向选择阶段先画出粉色场景作为预览（不启动动画）
    useEffect(() => {
        if (started || !assetsReady || width <= 0 || height <= 0) return;
        initGame();
        const state = gameRef.current;
        if (state) draw(getLayout(width, height, state.level));
    }, [started, assetsReady, width, height, initGame, draw]);

    return (
        <div className="relative w-full h-full">
            <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                className="block w-full h-full touch-none"
            />
            {started && (
                <div className="absolute left-3 bottom-3 z-10">
                    <FusionDirectionToggle value={direction} onChange={setDirection} />
                </div>
            )}
            {!started && assetsReady && (
                <FindDifferentShipStartOverlay
                    value={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                />
            )}
        </div>
    );
};

