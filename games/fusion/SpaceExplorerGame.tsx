import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { FusionDirection, FusionFrame, FusionMotion, FusionMotionConfig } from './fusionMotion';
import { FusionPairRenderer } from './fusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from './FusionDirectionToggle';
import { SpaceStartOverlay } from './SpaceStartOverlay';
import { SPACE_KINDS, SPACE_LABELS, SpaceKind, getSpaceAsset } from './spaceSprites';

/**
 * 太空探密（g4-8）
 *
 * 玩法：
 * - 屏幕中央出现一个太空物体（卫星/火箭/土星/宇航员/飞碟/陨石），
 *   由红色版与蓝色版组成，先向外完全分开，再往回融合，重叠处为纯黑。
 * - 第一次融合完成后物体消失，底部弹出 4 张卡片，选出刚才看到的物体。
 * - 答对得分并升级，答错会提示正确答案，两种结果都会显示提示后进入下一题。
 * - 融合时钟由 FusionMotion 独立推进，与出题/选项/计分节奏无关。
 */

const FUSION_CONFIG: FusionMotionConfig = {
    // 一次完整“分开 → 完全分开 → 融合”的周期
    cycleMs: 3800,
    // 单个元素的实际分离比例由线条实测跨度得出（见 spaceSprites.getSpaceAsset），这里只作基准值
    maxOffsetRatio: 0.95,
    // 需要全部分开后才回头融合
    reverseAt: 1,
    holdFusedMs: 260,
    // 完全分开后停留一小会儿，让“零重叠”的状态看得清
    holdSpreadMs: 220,
    direction: 'red-left',
};

/** 融合完成后到物体消失的淡出时长 */
const HIDE_AFTER_FUSED_MS = 220;
/** 答对/答错提示停留时长 */
const FEEDBACK_MS = 1400;
const CORRECT_POINTS = 10;
/** 每答对几题升一关 */
const ROUNDS_PER_LEVEL = 3;

interface Layout {
    narrow: boolean;
    objectW: number;
    stageY: number;
    hintY: number;
    cardMaxWidth: number;
    badgeY: number;
}

const getLayout = (width: number, height: number): Layout => {
    const narrow = width < 640;
    const objectW = Math.max(
        110,
        Math.min(width * (narrow ? 0.34 : 0.28), height * (narrow ? 0.26 : 0.32), 300)
    );
    const stageY = height * (narrow ? 0.33 : 0.42);
    const hintY = Math.min(
        stageY + objectW * 0.62 + (narrow ? 30 : 36),
        height - (narrow ? 118 : 176)
    );
    return {
        narrow,
        objectW,
        stageY,
        hintY,
        cardMaxWidth: narrow ? 420 : 760,
        badgeY: narrow ? 72 : 74,
    };
};

/* ---------------------------------------- 背景 ---------------------------------------- */

const seeded = (index: number, salt: number): number => {
    const value = Math.sin(index * 127.1 + salt * 311.7) * 43758.5453;
    return value - Math.floor(value);
};

const drawPlanetDecor = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    body: string,
    crater: string,
    alpha = 1
): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = crater;
    ctx.beginPath();
    ctx.arc(x - radius * 0.32, y - radius * 0.24, radius * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + radius * 0.3, y + radius * 0.18, radius * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x + radius * 0.05, y + radius * 0.42, radius * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath();
    ctx.arc(x - radius * 0.28, y - radius * 0.3, radius * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

const drawSaturnDecor = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    alpha = 1
): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#FFD48A';
    ctx.lineWidth = radius * 0.16;
    ctx.beginPath();
    ctx.ellipse(x, y, radius * 1.55, radius * 0.52, -0.22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#F07B42';
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 55, 20, 0.45)';
    ctx.lineWidth = radius * 0.12;
    ctx.beginPath();
    ctx.moveTo(x - radius * 0.8, y - radius * 0.2);
    ctx.lineTo(x + radius * 0.8, y - radius * 0.2);
    ctx.moveTo(x - radius * 0.65, y + radius * 0.22);
    ctx.lineTo(x + radius * 0.65, y + radius * 0.22);
    ctx.stroke();
    ctx.restore();
};

const drawRocketDecor = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number
): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.42);
    ctx.scale(scale, scale);
    // 尾焰
    ctx.fillStyle = 'rgba(255, 224, 120, 0.85)';
    ctx.beginPath();
    ctx.moveTo(-10, 42);
    ctx.lineTo(10, 42);
    ctx.lineTo(0, 70);
    ctx.closePath();
    ctx.fill();
    // 尾翼
    ctx.fillStyle = '#FF8358';
    ctx.beginPath();
    ctx.moveTo(-14, 20);
    ctx.lineTo(-30, 42);
    ctx.lineTo(-12, 36);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 20);
    ctx.lineTo(30, 42);
    ctx.lineTo(12, 36);
    ctx.closePath();
    ctx.fill();
    // 箭体
    ctx.fillStyle = '#FFF6E8';
    ctx.beginPath();
    ctx.roundRect(-14, -34, 28, 70, 12);
    ctx.fill();
    ctx.fillStyle = '#FF6B4A';
    ctx.beginPath();
    ctx.moveTo(0, -62);
    ctx.lineTo(15, -30);
    ctx.lineTo(-15, -30);
    ctx.closePath();
    ctx.fill();
    // 舷窗
    ctx.fillStyle = '#2C9CFF';
    ctx.beginPath();
    ctx.arc(0, -8, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

const drawUfoDecor = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number
): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#9BE7C4';
    ctx.beginPath();
    ctx.ellipse(0, -8, 20, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2BB673';
    ctx.beginPath();
    ctx.ellipse(0, 4, 34, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FFE066';
    [(-22), (-8), 8, 22].forEach((lx) => {
        ctx.beginPath();
        ctx.arc(lx, 5, 2.6, 0, Math.PI * 2);
        ctx.fill();
    });
    ctx.restore();
};

const drawSatelliteDecor = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    scale: number
): void => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(0.25);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#DFF5FF';
    ctx.beginPath();
    ctx.roundRect(-9, -9, 18, 18, 4);
    ctx.fill();
    ctx.fillStyle = '#8FD3FF';
    ctx.beginPath();
    ctx.roundRect(-30, -7, 18, 14, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(12, -7, 18, 14, 3);
    ctx.fill();
    ctx.strokeStyle = '#DFF5FF';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(0, -18);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -21, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

const drawBackground = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number
): void => {
    // 粉色调底：上浅下浓，保持融合视的明亮观感（不做深色夜空）
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#FFE3F6');
    grad.addColorStop(0.2, '#FFA9DF');
    grad.addColorStop(0.52, '#F63BC8');
    grad.addColorStop(0.82, '#E30FAF');
    grad.addColorStop(1, '#C50A92');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // 顶部柔光
    const glow = ctx.createRadialGradient(
        width * 0.5,
        height * 0.12,
        0,
        width * 0.5,
        height * 0.12,
        Math.max(width, height) * 0.6
    );
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
    glow.addColorStop(0.55, 'rgba(255, 210, 240, 0.16)');
    glow.addColorStop(1, 'rgba(255, 150, 220, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    const unit = Math.max(0.5, Math.min(width / 1100, height / 700));

    // 星点
    const starCount = Math.max(40, Math.floor((width * height) / 11500));
    for (let i = 0; i < starCount; i += 1) {
        const x = seeded(i, 1) * width;
        const y = seeded(i, 2) * height;
        const r = 0.9 + seeded(i, 3) * 2.1;
        const alpha = 0.35 + seeded(i, 4) * 0.55;
        ctx.fillStyle =
            i % 7 === 0
                ? `rgba(255, 240, 150, ${alpha})`
                : `rgba(255, 255, 255, ${alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        // 少量十字星光
        if (i % 13 === 0) {
            ctx.strokeStyle = `rgba(255, 255, 220, ${alpha * 0.85})`;
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(x - r * 2.6, y);
            ctx.lineTo(x + r * 2.6, y);
            ctx.moveTo(x, y - r * 2.6);
            ctx.lineTo(x, y + r * 2.6);
            ctx.stroke();
        }
    }

    // 角落与边缘的太空装饰，避开中央演示区
    drawPlanetDecor(ctx, width * 0.075, height * 0.19, 54 * unit, '#F06A33', '#B63E1F', 0.95);
    drawPlanetDecor(ctx, width * 0.3, height * 0.075, 22 * unit, '#2AC7B3', '#168C7E', 0.9);
    drawPlanetDecor(ctx, width * 0.93, height * 0.72, 44 * unit, '#E85A2E', '#A82E15', 0.9);
    drawPlanetDecor(ctx, width * 0.05, height * 0.78, 46 * unit, '#F47A45', '#B94A24', 0.8);

    drawRocketDecor(ctx, width * 0.105, height * 0.43, 0.95 * unit);
    drawUfoDecor(ctx, width * 0.78, height * 0.12, 1.0 * unit);
    drawSaturnDecor(ctx, width * 0.92, height * 0.43, 34 * unit, 0.95);
    drawSatelliteDecor(ctx, width * 0.63, height * 0.07, 0.9 * unit);

    // 底部的粉色云带，给选项卡片留出层次
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#FFC9EC';
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 1.02, width * 0.72, height * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
};

/* ---------------------------------------- 游戏 ---------------------------------------- */

interface RoundState {
    target: SpaceKind;
    options: SpaceKind[];
    phase: 'watching' | 'choosing';
    motion: FusionMotion;
    hideMs: number;
    feedback: 'correct' | 'wrong' | null;
    selected: SpaceKind | null;
    feedbackMs: number;
}

interface UiState {
    phase: 'watching' | 'choosing';
    target: SpaceKind;
    options: SpaceKind[];
    feedback: 'correct' | 'wrong' | null;
    selected: SpaceKind | null;
    correctCount: number;
    level: number;
}

const shuffle = <T,>(items: T[]): T[] => {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i -= 1) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
};

const pickOptions = (target: SpaceKind): SpaceKind[] => {
    const others = shuffle(SPACE_KINDS.filter((kind) => kind !== target)).slice(0, 3);
    return shuffle([target, ...others]);
};

const drawRoundPill = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
    fill: string | CanvasGradient,
    stroke?: string
): void => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fill();
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 2;
        ctx.stroke();
    }
};

export const SpaceExplorerGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const renderersRef = useRef<Map<SpaceKind, FusionPairRenderer>>(new Map());
    const roundRef = useRef<RoundState | null>(null);
    const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
    const initializedRef = useRef(false);
    const sizeRef = useRef({ width: 0, height: 0 });
    const directionRef = useRef<FusionDirection>('red-left');
    const correctCountRef = useRef(0);
    const previousTargetRef = useRef<SpaceKind | null>(null);
    const onScoreRef = useRef(onScore);

    const [previews, setPreviews] = useState<Record<SpaceKind, string> | null>(null);
    const [assetsReady, setAssetsReady] = useState(false);
    const [direction, setDirection] = useFusionDirection();
    const [started, setStarted] = useState(false);
    const [ui, setUi] = useState<UiState>({
        phase: 'watching',
        target: 'satellite',
        options: pickOptions('satellite'),
        feedback: null,
        selected: null,
        correctCount: 0,
        level: 1,
    });

    useEffect(() => {
        onScoreRef.current = onScore;
    }, [onScore]);

    useEffect(() => {
        directionRef.current = direction;
        const state = roundRef.current;
        if (state) state.motion.setDirection(direction);
    }, [direction]);

    // 每个造型各自的渲染器：分离比例取线条实测跨度，保证完全分开时零重叠
    useEffect(() => {
        const map = new Map<SpaceKind, FusionPairRenderer>();
        SPACE_KINDS.forEach((kind) => {
            const asset = getSpaceAsset(kind);
            map.set(
                kind,
                new FusionPairRenderer(asset.source, {
                    maxOffsetRatio: asset.offsetRatio,
                })
            );
        });
        renderersRef.current = map;

        const previewMap = {} as Record<SpaceKind, string>;
        SPACE_KINDS.forEach((kind) => {
            previewMap[kind] = getSpaceAsset(kind).preview;
        });
        setPreviews(previewMap);
        setAssetsReady(true);
    }, []);

    // Canvas 尺寸 / DPR
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || width <= 0 || height <= 0) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        const ctx = canvas.getContext('2d', { alpha: false });
        if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.scale(dpr, dpr);
        }
    }, [width, height]);

    const publishUi = useCallback(() => {
        const state = roundRef.current;
        if (!state) return;
        setUi({
            phase: state.phase,
            target: state.target,
            options: state.options,
            feedback: state.feedback,
            selected: state.selected,
            correctCount: correctCountRef.current,
            level: 1 + Math.floor(correctCountRef.current / ROUNDS_PER_LEVEL),
        });
    }, []);

    const beginRound = useCallback(
        (target?: SpaceKind) => {
            let nextTarget: SpaceKind;
            if (target) {
                nextTarget = target;
            } else {
                const candidates = SPACE_KINDS.filter(
                    (kind) => kind !== previousTargetRef.current
                );
                nextTarget = candidates[Math.floor(Math.random() * candidates.length)];
            }
            previousTargetRef.current = nextTarget;

            const motion = new FusionMotion(FUSION_CONFIG, 0);
            motion.setDirection(directionRef.current);

            roundRef.current = {
                target: nextTarget,
                options: pickOptions(nextTarget),
                phase: 'watching',
                motion,
                hideMs: 0,
                feedback: null,
                selected: null,
                feedbackMs: 0,
            };
            publishUi();
        },
        [publishUi]
    );

    const handleChoose = useCallback(
        (kind: SpaceKind) => {
            const state = roundRef.current;
            if (!state || state.phase !== 'choosing' || state.feedback) return;
            state.selected = kind;
            state.feedbackMs = FEEDBACK_MS;

            if (kind === state.target) {
                state.feedback = 'correct';
                correctCountRef.current += 1;
                onScoreRef.current(CORRECT_POINTS);
                playSound('correct');
            } else {
                state.feedback = 'wrong';
                playSound('wrong');
            }
            publishUi();
        },
        [publishUi]
    );

    const update = useCallback(
        (dt: number) => {
            const state = roundRef.current;
            if (!state) return;

            if (state.phase === 'watching') {
                const frame = state.motion.update(dt);
                if (frame.justFused && state.hideMs <= 0) {
                    state.hideMs = HIDE_AFTER_FUSED_MS;
                }
                if (state.hideMs > 0) {
                    state.hideMs -= dt;
                    if (state.hideMs <= 0) {
                        state.hideMs = 0;
                        state.motion.pause();
                        state.phase = 'choosing';
                        publishUi();
                    }
                }
            } else if (state.feedback) {
                state.feedbackMs -= dt;
                if (state.feedbackMs <= 0) {
                    beginRound();
                }
            }
        },
        [beginRound, publishUi]
    );

    const draw = useCallback(
        (layout: Layout, overrideSpread: number | null = null) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = roundRef.current;
            if (!canvas || !ctx || width <= 0 || height <= 0) return;

            ctx.clearRect(0, 0, width, height);

            // 静态背景层按尺寸缓存，每帧只做一次 drawImage
            const bgKey = `${width}x${height}`;
            const cached = bgCacheRef.current;
            if (!cached || cached.key !== bgKey) {
                const scale = Math.min(2, window.devicePixelRatio || 1);
                const layer = document.createElement('canvas');
                layer.width = Math.round(width * scale);
                layer.height = Math.round(height * scale);
                const layerCtx = layer.getContext('2d')!;
                layerCtx.scale(scale, scale);
                drawBackground(layerCtx, width, height);
                bgCacheRef.current = { key: bgKey, canvas: layer };
            }
            ctx.drawImage(bgCacheRef.current.canvas, 0, 0, width, height);

            // 中央演示区柔光
            const glowR = layout.objectW * 0.82;
            const glow = ctx.createRadialGradient(
                width / 2,
                layout.stageY,
                0,
                width / 2,
                layout.stageY,
                glowR
            );
            glow.addColorStop(0, 'rgba(255, 255, 255, 0.4)');
            glow.addColorStop(0.6, 'rgba(255, 235, 250, 0.18)');
            glow.addColorStop(1, 'rgba(255, 210, 240, 0)');
            ctx.fillStyle = glow;
            ctx.beginPath();
            ctx.arc(width / 2, layout.stageY, glowR, 0, Math.PI * 2);
            ctx.fill();

            const centerX = width / 2;

            if (!state) {
                return;
            }

            const renderer = renderersRef.current.get(state.target);
            if (!renderer) return;

            const baseFrame = state.motion.frame;
            const frame: FusionFrame =
                overrideSpread === null ? baseFrame : { ...baseFrame, spread: overrideSpread };
            const alpha =
                state.phase === 'choosing'
                    ? 0
                    : state.hideMs > 0
                      ? Math.max(0, state.hideMs / HIDE_AFTER_FUSED_MS)
                      : 1;

            if (alpha > 0) {
                renderer.draw(ctx, frame, centerX, layout.stageY, {
                    width: layout.objectW,
                    direction: directionRef.current,
                    alpha,
                });
            } else {
                // 物体消失后留一个虚线圈，提示“刚才的东西不见了”
                ctx.save();
                ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
                ctx.lineWidth = 3;
                ctx.setLineDash([10, 9]);
                ctx.beginPath();
                ctx.arc(centerX, layout.stageY, layout.objectW * 0.52, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
                ctx.font = `bold ${Math.round(layout.objectW * 0.4)}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText('?', centerX, layout.stageY + 2);
                ctx.restore();
            }

            // 关卡徽章（金色，参考截图顶部样式）
            const levelText = `关卡: ${1 + Math.floor(correctCountRef.current / ROUNDS_PER_LEVEL)}`;
            const badgeFont = layout.narrow ? 15 : 17;
            ctx.save();
            ctx.font = `bold ${badgeFont}px "Microsoft YaHei", sans-serif`;
            const badgeW = ctx.measureText(levelText).width + 46;
            const badgeH = layout.narrow ? 32 : 36;
            const badgeX = centerX - badgeW / 2;
            const badgeY = layout.badgeY - badgeH / 2;
            const badgeGrad = ctx.createLinearGradient(0, badgeY, 0, badgeY + badgeH);
            badgeGrad.addColorStop(0, '#FFE075');
            badgeGrad.addColorStop(0.55, '#F5A623');
            badgeGrad.addColorStop(1, '#D97706');
            drawRoundPill(ctx, badgeX, badgeY, badgeW, badgeH, badgeH / 2, badgeGrad, '#A65300');
            ctx.fillStyle = '#FFFFFF';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.shadowColor = 'rgba(120, 45, 0, 0.6)';
            ctx.shadowBlur = 3;
            ctx.fillText(levelText, centerX, badgeY + badgeH / 2 + 1);
            ctx.restore();

            // 提示 / 反馈
            let line1 = '仔细看清它的样子';
            let line2 = '完全分开后会再融合';
            let color = 'rgba(255, 248, 255, 0.96)';
            if (state.phase === 'choosing') {
                if (state.feedback === 'correct') {
                    line1 = '答对啦！';
                    line2 = `+${CORRECT_POINTS} 分`;
                    color = '#B9FFDD';
                } else if (state.feedback === 'wrong') {
                    line1 = '再想想～';
                    line2 = `刚才的是【${SPACE_LABELS[state.target]}】`;
                    color = '#FFE28A';
                } else {
                    line1 = '刚才出现的是哪一个？';
                    line2 = '点下面的卡片选出来';
                }
            }

            ctx.save();
            ctx.font = `${layout.narrow ? 15 : 18}px "Microsoft YaHei", sans-serif`;
            const w1 = ctx.measureText(line1).width;
            const w2 = ctx.measureText(line2).width;
            const boxW = Math.max(w1, w2) + 44;
            const boxH = layout.narrow ? 60 : 68;
            const boxX = centerX - boxW / 2;
            const boxY = layout.hintY - boxH / 2;
            drawRoundPill(
                ctx,
                boxX,
                boxY,
                boxW,
                boxH,
                18,
                'rgba(70, 4, 50, 0.5)'
            );
            ctx.fillStyle = color;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(line1, centerX, layout.hintY - (layout.narrow ? 11 : 12));
            ctx.font = `bold ${layout.narrow ? 17 : 21}px "Microsoft YaHei", sans-serif`;
            ctx.fillText(line2, centerX, layout.hintY + (layout.narrow ? 14 : 16));
            ctx.restore();
        },
        [width, height]
    );

    // 首次进入 / 尺寸变化时开题；暂停恢复不重置进度
    useEffect(() => {
        if (!isPlaying || !started || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        if (
            !initializedRef.current ||
            sizeRef.current.width !== width ||
            sizeRef.current.height !== height
        ) {
            beginRound();
            initializedRef.current = true;
            sizeRef.current = { width, height };
        }

        let raf = 0;
        let last = performance.now();
        const tick = (now: number) => {
            const dt = Math.min(now - last, 50);
            last = now;
            update(dt);
            draw(layout);
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [isPlaying, started, assetsReady, width, height, beginRound, update, draw]);

    // 方向选择阶段先画一张静态预览，遮罩后面能看到粉色场景
    useEffect(() => {
        if (started || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        if (!roundRef.current) beginRound();
        draw(layout, 0.55);
    }, [started, assetsReady, width, height, beginRound, draw]);

    return (
        <div className="relative w-full h-full">
            <canvas ref={canvasRef} className="block w-full h-full touch-none" />

            {started && (
                <div className="absolute right-3 top-16 z-10">
                    <FusionDirectionToggle value={direction} onChange={setDirection} />
                </div>
            )}

            {started && previews && ui.phase === 'choosing' && (
                <div className="absolute bottom-0 left-0 right-0 z-10 px-3 pb-4">
                    <div
                        className="mx-auto grid w-full grid-cols-4 gap-2 sm:gap-4"
                        style={{ maxWidth: getLayout(width, height).cardMaxWidth }}
                    >
                        {ui.options.map((kind) => {
                            const isCorrect = ui.feedback !== null && kind === ui.target;
                            const isSelected = ui.selected === kind;
                            const locked = ui.feedback !== null;
                            let borderClass = 'border-amber-600';
                            if (ui.feedback) {
                                if (isCorrect) {
                                    borderClass =
                                        'border-emerald-400 ring-4 ring-emerald-300/60';
                                } else if (isSelected) {
                                    borderClass = 'border-rose-400 ring-4 ring-rose-300/60';
                                } else {
                                    borderClass = 'border-amber-700 opacity-60';
                                }
                            } else {
                                borderClass =
                                    'border-amber-600 hover:border-amber-300 hover:-translate-y-0.5';
                            }
                            return (
                                <button
                                    key={kind}
                                    type="button"
                                    data-space-kind={kind}
                                    disabled={locked}
                                    onClick={() => handleChoose(kind)}
                                    className={`relative aspect-[1.25] w-full overflow-hidden rounded-2xl border-[3px] bg-gradient-to-b from-amber-200 to-amber-300 shadow-[0_6px_0_#B45309] transition-all duration-150 ${borderClass}`}
                                >
                                    <span
                                        className="pointer-events-none absolute inset-x-0 top-0 h-3 sm:h-4"
                                        style={{
                                            backgroundImage:
                                                'repeating-linear-gradient(45deg, #EA580C, #EA580C 7px, #FBBF24 7px, #FBBF24 14px)',
                                        }}
                                    />
                                    <img
                                        src={previews[kind]}
                                        alt={SPACE_LABELS[kind]}
                                        draggable={false}
                                        className="h-full w-full select-none object-contain p-1 pt-3"
                                    />
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {!started && assetsReady && (
                <SpaceStartOverlay
                    value={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                />
            )}
        </div>
    );
};
