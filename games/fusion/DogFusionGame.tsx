import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { FusionFrame, FusionMotion, FusionMotionConfig } from './fusionMotion';
import { FusionPairRenderer } from './fusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from './FusionDirectionToggle';
import { DOG_ASPECT, DOG_POSES, DogPoseId, DogSpriteBundle, loadDogSprites } from './dogSprite';
import { FusionDirectionStartOverlay } from './FusionDirectionStartOverlay';

/**
 * 小狗融合
 *
 * 玩法（对齐「融合训练」参考说明）：
 * - 屏幕中央出现一只小狗，由红色版 + 蓝色版组成，先朝分开方向移动、全部分开后融合；
 * - 融合完成的瞬间两版线条完全重合，得到一幅纯黑线稿，短暂停留后消失；
 * - 下方出现 4 个纯黑线稿选项（1 个正确 + 3 个干扰），选刚才看到的形状；
 * - 选对加分并提示，选错也提示并把正确答案圈出来，然后进入下一轮。
 *
 * 融合节奏完全由 FusionMotion 自己的时钟推进，与关卡、计分逻辑无关。
 */

/** 一轮“分开 → 融合”的基准时长；关卡越高略微加快 */
const BASE_CYCLE_MS = 4200;
const MIN_CYCLE_MS = 2900;
const CYCLE_STEP_FACTOR = 0.93;
/** 融合完成后黑色线稿的停留时长 */
const REVEAL_HOLD_MS = 900;
const REVEAL_FADE_MS = 260;
/** 答对 / 答错后的反馈停留时长 */
const FEEDBACK_MS = 1250;
const CORRECT_PER_LEVEL = 3;

const cycleForLevel = (level: number): number =>
    Math.max(MIN_CYCLE_MS, Math.round(BASE_CYCLE_MS * Math.pow(CYCLE_STEP_FACTOR, level - 1)));

const clamp = (value: number, min: number, max: number): number =>
    Math.min(max, Math.max(min, value));

const shuffle = <T,>(list: T[]): T[] => {
    const next = [...list];
    for (let i = next.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [next[i], next[j]] = [next[j], next[i]];
    }
    return next;
};

type RoundPhase = 'watching' | 'reveal' | 'question' | 'feedback';

interface FloatText {
    x: number;
    y: number;
    text: string;
    life: number;
    duration: number;
    color: string;
}

interface GameState {
    motion: FusionMotion;
    phase: RoundPhase;
    target: DogPoseId;
    options: DogPoseId[];
    selected: number | null;
    revealMs: number;
    feedbackMs: number;
    round: number;
    level: number;
    score: number;
    streak: number;
    correctCount: number;
    answeredCount: number;
    lastPoints: number;
    floaters: FloatText[];
    elapsed: number;
    fps: number;
    frameCount: number;
    fpsStamp: number;
    fpsCount: number;
    /** 验证用：强制冻结在某个 spread（null 表示按正常时钟播放） */
    debugSpread: number | null;
    frame: FusionFrame;
}

interface ViewState {
    phase: RoundPhase;
    target: DogPoseId;
    options: DogPoseId[];
    selected: number | null;
    level: number;
    round: number;
    streak: number;
    correctCount: number;
    answeredCount: number;
    lastPoints: number;
}

interface Layout {
    narrow: boolean;
    figureW: number;
    figureH: number;
    centerX: number;
    centerY: number;
}

const buildFusionConfig = (ratio: number, direction: 'red-left' | 'blue-left'): FusionMotionConfig => ({
    cycleMs: BASE_CYCLE_MS,
    maxOffsetRatio: ratio,
    // 本游戏要求“全部分开以后才开始融合”
    reverseAt: 1,
    holdFusedMs: 300,
    holdSpreadMs: 160,
    direction,
});

const getLayout = (width: number, height: number, ratio: number): Layout => {
    const narrow = width < 640;
    // 手机横屏矮屏：缩小题干图并上移，给底部四选项留出空间
    const shortLandscape = height < 480 && !narrow;
    // 两版最远时合计偏移 ratio 个元素宽，整套组合必须留在屏幕内
    const pairLimit = (width * 0.94) / (1 + ratio);
    const figureW = shortLandscape
        ? Math.min(pairLimit, height * 0.34, 240)
        : narrow
            ? Math.min(pairLimit, height * 0.3)
            : Math.min(pairLimit, width * 0.38, height * 0.52, 460);
    return {
        narrow,
        figureW,
        figureH: figureW * DOG_ASPECT,
        centerX: width / 2,
        centerY: shortLandscape ? height * 0.32 : height * (narrow ? 0.3 : 0.38),
    };
};

const snapshot = (state: GameState): ViewState => ({
    phase: state.phase,
    target: state.target,
    options: [...state.options],
    selected: state.selected,
    level: state.level,
    round: state.round,
    streak: state.streak,
    correctCount: state.correctCount,
    answeredCount: state.answeredCount,
    lastPoints: state.lastPoints,
});

const drawBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    layout: Layout
): void => {
    // 粉色主题：顶部保持浅粉，保证顶栏深色文字清晰
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#FFE9F6');
    grad.addColorStop(0.24, '#FFCBE8');
    grad.addColorStop(0.55, '#FF9BD8');
    grad.addColorStop(0.82, '#E466AE');
    grad.addColorStop(1, '#A6357C');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 小狗背后的柔光
    const glowX = layout.centerX;
    const glowY = layout.centerY;
    const glowR = Math.max(width, height) * 0.52;
    const glow = ctx.createRadialGradient(glowX, glowY, 0, glowX, glowY, glowR);
    glow.addColorStop(0, 'rgba(255, 252, 254, 0.62)');
    glow.addColorStop(0.46, 'rgba(255, 210, 238, 0.3)');
    glow.addColorStop(1, 'rgba(255, 140, 200, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // 云朵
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
    cloud(width * 0.16, height * 0.12, Math.max(0.55, width / 1300), 0.45);
    cloud(width * 0.84, height * 0.2, Math.max(0.5, width / 1500), 0.38);
    cloud(width * 0.46, height * 0.07, Math.max(0.4, width / 1800), 0.3);

    // 背景漂浮光点
    for (let i = 0; i < 9; i += 1) {
        const x = width * ((i + 1) / 10) + Math.sin(i * 1.9) * 22;
        const y = height * (0.16 + (i % 4) * 0.17) + Math.cos(i * 1.3) * 16;
        const r = Math.min(width, height) * (0.022 + (i % 3) * 0.012);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }

    // 底部深粉色的柔和地平线，和选项区自然衔接
    const hillY = height * 0.9;
    ctx.fillStyle = 'rgba(120, 20, 84, 0.2)';
    ctx.beginPath();
    ctx.ellipse(width * 0.2, hillY, width * 0.46, height * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(width * 0.82, hillY + height * 0.02, width * 0.44, height * 0.14, 0, 0, Math.PI * 2);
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

export const DogFusionGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const shortLandscape = height < 480 && width >= 640;
    const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
    const gameRef = useRef<GameState | null>(null);
    const renderersRef = useRef<Partial<Record<DogPoseId, FusionPairRenderer>>>({});
    const directionRef = useRef<'red-left' | 'blue-left'>('red-left');
    const layoutRef = useRef<Layout | null>(null);
    const [assetsReady, setAssetsReady] = useState(false);
    const [direction, setDirection] = useFusionDirection();
    const [started, setStarted] = useState(false);
    const [view, setView] = useState<ViewState>({
        phase: 'watching',
        target: 'stand',
        options: [],
        selected: null,
        level: 1,
        round: 0,
        streak: 0,
        correctCount: 0,
        answeredCount: 0,
        lastPoints: 0,
    });

    const onScoreRef = useRef(onScore);
    useEffect(() => {
        onScoreRef.current = onScore;
    }, [onScore]);
    useEffect(() => {
        directionRef.current = direction;
        gameRef.current?.motion.setDirection(direction);
    }, [direction]);

    // Public Domain 矢量狗素材 → 线条掩码，异步加载（带缓存），加载完成前不进入游戏
    const [spriteInfo, setSpriteInfo] = useState<DogSpriteBundle | null>(null);
    useEffect(() => {
        let alive = true;
        loadDogSprites()
            .then((bundle) => {
                if (alive) setSpriteInfo(bundle);
            })
            .catch((error) => {
                console.error('[小狗融合] 小狗素材加载失败', error);
            });
        return () => {
            alive = false;
        };
    }, []);

    const syncView = useCallback((state: GameState) => {
        setView(snapshot(state));
    }, []);

    const beginRound = useCallback(
        (state: GameState) => {
            const nextTargets = DOG_POSES.map((pose) => pose.id).filter(
                (id, index) => id !== state.target || state.round === 0
            );
            const pool = nextTargets.length > 0 ? nextTargets : DOG_POSES.map((pose) => pose.id);
            state.target = pool[Math.floor(Math.random() * pool.length)];

            const distractors = shuffle(pool.filter((id) => id !== state.target)).slice(0, 3);
            state.options = shuffle([state.target, ...distractors]);

            state.round += 1;
            state.selected = null;
            state.phase = 'watching';
            state.revealMs = 0;
            state.feedbackMs = 0;
            state.debugSpread = null;
            state.motion.reset(0);
            state.motion.setCycleMs(cycleForLevel(state.level));
            state.motion.play();
            syncView(state);
        },
        [syncView]
    );

    const initGame = useCallback(() => {
        if (!spriteInfo) return;
        const motion = new FusionMotion(buildFusionConfig(spriteInfo.ratio, directionRef.current));
        const state: GameState = {
            motion,
            phase: 'watching',
            target: 'stand',
            options: [],
            selected: null,
            revealMs: 0,
            feedbackMs: 0,
            round: 0,
            level: 1,
            score: 0,
            streak: 0,
            correctCount: 0,
            answeredCount: 0,
            lastPoints: 0,
            floaters: [],
            elapsed: 0,
            fps: 0,
            frameCount: 0,
            fpsStamp: 0,
            fpsCount: 0,
            debugSpread: null,
            frame: motion.frame,
        };
        gameRef.current = state;
        beginRound(state);
    }, [beginRound, spriteInfo]);

    // 生成 5 个姿态的渲染器（每个姿态独立缓存成对画布）
    useEffect(() => {
        if (!spriteInfo) return;
        const map: Partial<Record<DogPoseId, FusionPairRenderer>> = {};
        DOG_POSES.forEach(({ id }) => {
            map[id] = new FusionPairRenderer(spriteInfo.sprites[id], {
                // 每个姿态用自己的分离比例：spread = 1 时刚好错开，之后逐步重叠
                maxOffsetRatio: spriteInfo.ratios[id],
            });
        });
        renderersRef.current = map;
        setAssetsReady(true);
    }, [spriteInfo]);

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

    const getBackgroundLayer = useCallback(
        (layout: Layout) => {
            const key = `${width}x${height}`;
            const cached = bgCacheRef.current;
            if (cached && cached.key === key) return cached.canvas;

            const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
            const layer = document.createElement('canvas');
            layer.width = Math.ceil(width * scale);
            layer.height = Math.ceil(height * scale);
            const layerCtx = layer.getContext('2d')!;
            layerCtx.scale(scale, scale);
            drawBackground(layerCtx, width, height, layout);
            bgCacheRef.current = { key, canvas: layer };
            return layer;
        },
        [width, height]
    );

    const drawDog = useCallback(
        (ctx: CanvasRenderingContext2D, state: GameState, layout: Layout, alpha: number) => {
            if (!spriteInfo) return;
            // 完全融合时直接用纯黑线稿绘制，避免红蓝两版边缘反锯齿留下彩色细边
            if (state.frame.spread <= 0.005) {
                const lineArt = spriteInfo.lineArtCanvases[state.target];
                if (!lineArt) return;
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.drawImage(
                    lineArt,
                    layout.centerX - layout.figureW / 2,
                    layout.centerY - layout.figureH / 2,
                    layout.figureW,
                    layout.figureH
                );
                ctx.restore();
                return;
            }
            const renderer = renderersRef.current[state.target];
            if (!renderer) return;
            renderer.draw(ctx, state.frame, layout.centerX, layout.centerY, {
                width: layout.figureW,
                direction: directionRef.current,
                alpha,
                maxOffsetRatio: spriteInfo.ratios[state.target],
            });
        },
        [spriteInfo]
    );

    const draw = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (!canvas || !ctx) return;
            const state = gameRef.current;

            ctx.drawImage(getBackgroundLayer(layout), 0, 0, width, height);

            if (!state) return;

            if (state.phase === 'watching' || state.phase === 'reveal') {
                let alpha = 1;
                if (state.phase === 'reveal') {
                    const fadeStart = REVEAL_HOLD_MS - REVEAL_FADE_MS;
                    alpha =
                        state.revealMs <= fadeStart
                            ? 1
                            : clamp(1 - (state.revealMs - fadeStart) / REVEAL_FADE_MS, 0, 1);
                }
                drawDog(ctx, state, layout, alpha);
            } else {
                // 小狗已经融合消失，用虚线圈 + 问号占位
                const radius = Math.max(layout.figureW * 0.34, 54);
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 245, 252, 0.5)';
                ctx.lineWidth = 2;
                ctx.setLineDash([9, 9]);
                ctx.beginPath();
                ctx.arc(layout.centerX, layout.centerY, radius, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.font = `bold ${Math.round(radius * 0.9)}px "Microsoft YaHei", sans-serif`;
                ctx.fillStyle = 'rgba(255, 245, 252, 0.78)';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('?', layout.centerX, layout.centerY);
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
                ctx.strokeText(floater.text, floater.x, floater.y - p * 40);
                ctx.fillStyle = floater.color;
                ctx.fillText(floater.text, floater.x, floater.y - p * 40);
                ctx.restore();
            });

            // 观察阶段的提示
            if (state.phase === 'watching') {
                const hint = '看清小狗的形状：红蓝先分开，再融合成黑色';
                ctx.save();
                ctx.font = `${layout.narrow ? 13 : 15}px "Microsoft YaHei", sans-serif`;
                const textW = ctx.measureText(hint).width;
                const boxW = textW + 32;
                const boxY = height - (layout.narrow ? 58 : 52);
                drawRoundRect(
                    ctx,
                    layout.centerX - boxW / 2,
                    boxY - 16,
                    boxW,
                    32,
                    16,
                    'rgba(24, 4, 36, 0.55)'
                );
                ctx.fillStyle = 'rgba(255, 244, 255, 0.95)';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(hint, layout.centerX, boxY);
                ctx.restore();
            }
        },
        [drawDog, getBackgroundLayer, height, width]
    );

    const update = useCallback(
        (dt: number, layout: Layout) => {
            const state = gameRef.current;
            if (!state) return;

            state.elapsed += dt;
            state.frameCount += 1;
            if (state.elapsed - state.fpsStamp >= 600) {
                state.fps = Math.round((state.fpsCount * 1000) / (state.elapsed - state.fpsStamp));
                state.fpsCount = 0;
                state.fpsStamp = state.elapsed;
            }
            state.fpsCount += 1;

            if (state.debugSpread !== null) {
                const spread = state.debugSpread;
                state.frame = {
                    spread,
                    phase: spread > 0.0001 ? 'spread-hold' : 'fused-hold',
                    cycleProgress: spread,
                    fused: spread <= 0.0001,
                    justFused: false,
                    cycleCompleted: false,
                    cycles: state.motion.frame.cycles,
                };
            } else if (state.phase === 'watching') {
                const frame = state.motion.update(dt);
                state.frame = frame;
                if (frame.justFused) {
                    // 融合完成：冻在纯黑线稿上停留一会，再让小狗消失
                    state.phase = 'reveal';
                    state.revealMs = 0;
                    state.motion.pause();
                    syncView(state);
                }
            }

            if (state.phase === 'reveal') {
                state.revealMs += dt;
                if (state.revealMs >= REVEAL_HOLD_MS) {
                    state.phase = 'question';
                    syncView(state);
                }
            }

            if (state.phase === 'feedback') {
                state.feedbackMs += dt;
                if (state.feedbackMs >= FEEDBACK_MS) {
                    beginRound(state);
                }
            }

            state.floaters.forEach((floater) => {
                floater.life += dt;
            });
            state.floaters = state.floaters.filter((floater) => floater.life < floater.duration);

            layoutRef.current = layout;

            // 供自动化验证读取
            if ((import.meta as any).env?.DEV) {
                const frame = state.frame;
                (window as any).__dogFusionDebug = {
                    phase: state.phase,
                    round: state.round,
                    level: state.level,
                    score: state.score,
                    streak: state.streak,
                    correctCount: state.correctCount,
                    answeredCount: state.answeredCount,
                    target: state.target,
                    options: [...state.options],
                    selected: state.selected,
                    direction: directionRef.current,
                    spread: frame.spread,
                    motionPhase: frame.phase,
                    cycles: frame.cycles,
                    cycleMs: state.motion.config.cycleMs,
                    maxOffsetRatio: spriteInfo?.ratio ?? 0,
                    poseRatios: spriteInfo?.ratios ?? null,
                    reverseAt: state.motion.config.reverseAt,
                    spriteSpan: spriteInfo?.span ?? 0,
                    fps: state.fps,
                    dpr: window.devicePixelRatio || 1,
                    layout: {
                        centerX: layout.centerX,
                        centerY: layout.centerY,
                        figureW: layout.figureW,
                        figureH: layout.figureH,
                    },
                    canvas: { width, height },
                };
            }
        },
        [beginRound, spriteInfo, syncView, width, height]
    );

    // 主循环
    useEffect(() => {
        if (!started || !assetsReady || !spriteInfo || width <= 0 || height <= 0) return;
        if (!gameRef.current) initGame();

        let raf = 0;
        let last = performance.now();
        const layout = getLayout(width, height, spriteInfo.ratio);
        const tick = (now: number) => {
            const dt = Math.min(now - last, 50);
            last = now;
            if (isPlaying) update(dt, layout);
            draw(layout);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);

        return () => cancelAnimationFrame(raf);
    }, [started, assetsReady, isPlaying, width, height, spriteInfo, initGame, update, draw]);

    // 未开始 / 暂停时也画一帧，避免黑屏
    useEffect(() => {
        if (!spriteInfo || width <= 0 || height <= 0 || started) return;
        const layout = getLayout(width, height, spriteInfo.ratio);
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (!canvas || !ctx) return;
        ctx.drawImage(getBackgroundLayer(layout), 0, 0, width, height);
    }, [started, width, height, spriteInfo, getBackgroundLayer]);

    const chooseOption = useCallback(
        (index: number) => {
            const state = gameRef.current;
            if (!state || state.phase !== 'question') return;
            const picked = state.options[index];
            if (!picked) return;

            const isCorrect = picked === state.target;
            state.selected = index;
            state.phase = 'feedback';
            state.feedbackMs = 0;
            state.answeredCount += 1;

            if (isCorrect) {
                state.correctCount += 1;
                state.streak += 1;
                const points = 10 + Math.min(4, state.streak) * 2;
                state.lastPoints = points;
                state.score += points;
                onScoreRef.current(points);
                playSound('correct');

                const layout = layoutRef.current;
                if (layout) {
                    state.floaters.push({
                        x: layout.centerX + layout.figureW * 0.22,
                        y: layout.centerY,
                        text: `+${points}`,
                        life: 0,
                        duration: 1000,
                        color: '#FFF3A8',
                    });
                }

                const nextLevel = 1 + Math.floor(state.correctCount / CORRECT_PER_LEVEL);
                if (nextLevel > state.level) {
                    state.level = nextLevel;
                    if (layout) {
                        state.floaters.push({
                            x: layout.centerX,
                            y: layout.centerY - layout.figureH * 0.55,
                            text: `第 ${nextLevel} 关`,
                            life: 0,
                            duration: 1300,
                            color: '#9FF6FF',
                        });
                    }
                }
            } else {
                state.streak = 0;
                state.lastPoints = 0;
                playSound('wrong');
            }

            syncView(state);
        },
        [syncView]
    );

    // 验证入口：锁定四态帧、直接答题
    useEffect(() => {
        if (!(import.meta as any).env?.DEV) return;
        (window as any).__dogFusionDebugApi = {
            forceSpread: (value: number | null) => {
                const state = gameRef.current;
                if (!state) return;
                if (value === null) {
                    state.debugSpread = null;
                    state.motion.play();
                } else {
                    state.debugSpread = clamp(value, 0, 1);
                    state.phase = 'watching';
                    state.motion.pause();
                    syncView(state);
                }
            },
            answer: (index: number) => chooseOption(index),
            /** 验证用：切到指定姿态并冻结在某个 spread */
            showPose: (pose: DogPoseId, spread = 1) => {
                const state = gameRef.current;
                if (!state) return;
                state.target = pose;
                state.phase = 'watching';
                state.debugSpread = clamp(spread, 0, 1);
                state.motion.pause();
                syncView(state);
            },
            restartRound: () => {
                const state = gameRef.current;
                if (state) beginRound(state);
            },
            nextRoundNow: () => {
                const state = gameRef.current;
                if (state) beginRound(state);
            },
        };
        return () => {
            delete (window as any).__dogFusionDebugApi;
            delete (window as any).__dogFusionDebug;
        };
    }, [beginRound, chooseOption, syncView]);

    const isCorrectPick = view.selected !== null && view.options[view.selected] === view.target;

    return (
        <div className="relative w-full h-full overflow-hidden">
            <canvas ref={canvasRef} className="block w-full h-full touch-none" />

            {started && (
                <>
                    <div className="absolute left-3 top-[64px] z-20">
                        <FusionDirectionToggle value={direction} onChange={setDirection} />
                    </div>
                    <div className="pointer-events-none absolute right-3 top-[64px] z-20 rounded-full bg-black/40 px-3 py-1 text-[11px] font-bold text-white/85 backdrop-blur-sm">
                        第 {view.level} 关 · 正确 {view.correctCount}/{view.answeredCount}
                    </div>
                </>
            )}

            {started && (view.phase === 'question' || view.phase === 'feedback') && (
                <div className="absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 px-3 pb-4 pointer-events-none">
                    <div
                        className={`rounded-full px-4 py-1.5 text-xs font-bold shadow-md ${
                            view.phase === 'feedback'
                                ? isCorrectPick
                                    ? 'bg-emerald-500 text-white'
                                    : 'bg-rose-500 text-white'
                                : 'bg-[#24042F]/60 text-white/90'
                        }`}
                    >
                        {view.phase === 'feedback'
                            ? isCorrectPick
                                ? `答对啦！+${view.lastPoints}`
                                : '不对哦，正确答案已经圈出来'
                            : '刚才融合成黑色的小狗是哪一只？'}
                    </div>

                    <div className="pointer-events-auto grid w-full max-w-3xl grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
                        {view.options.map((pose, index) => {
                            const isSelected = view.selected === index;
                            const isAnswer = pose === view.target;
                            const revealAnswer = view.phase === 'feedback' && isAnswer;
                            const wrongPick = view.phase === 'feedback' && isSelected && !isAnswer;

                            return (
                                <button
                                    key={`${view.round}-${index}-${pose}`}
                                    type="button"
                                    data-testid={`dog-option-${index}`}
                                    aria-label={`选项 ${index + 1}`}
                                    onClick={() => chooseOption(index)}
                                    disabled={view.phase !== 'question'}
                                    className={`relative flex items-center justify-center rounded-2xl border-2 bg-white/90 p-2 shadow-lg transition-all ${shortLandscape ? 'h-[70px]' : 'h-[86px] md:h-[132px]'} ${
                                        revealAnswer
                                            ? 'border-emerald-400 ring-4 ring-emerald-200'
                                            : wrongPick
                                              ? 'border-rose-400 ring-4 ring-rose-200'
                                              : isSelected
                                                ? 'border-pink-400'
                                                : 'border-pink-200 hover:border-pink-400'
                                    }`}
                                >
                                    <img
                                        src={spriteInfo?.lineArts[pose]}
                                        alt=""
                                        draggable={false}
                                        className="max-h-full w-auto select-none object-contain"
                                    />
                                    {revealAnswer && (
                                        <span className="absolute -top-2 right-2 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                            正确
                                        </span>
                                    )}
                                    {wrongPick && (
                                        <span className="absolute -top-2 right-2 rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                                            你的选择
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {!started && assetsReady && (
                <FusionDirectionStartOverlay
                    value={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                    title="选择红蓝方位"
                    subtitle="每只小狗都由红色线条版和蓝色线条版组成，先完全分开、再融合；融合后的黑色线稿会在下方变成 4 个选项。"
                    startLabel="开始观察"
                />
            )}
        </div>
    );
};
