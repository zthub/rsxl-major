import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../../types';
import { playSound } from '../../../utils/gameUtils';
import { FusionFrame, FusionMotion, FusionMotionConfig } from '../fusionMotion';
import { FusionPairRenderer } from '../fusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from '../FusionDirectionToggle';
import { AirdropDirectionOverlay } from './AirdropDirectionOverlay';
import {
    PACKAGE_ASPECT,
    PACKAGE_CRATE_BOTTOM,
    PACKAGE_CRATE_HALF_W,
    PLANE_ASPECT,
    createAirdropSprite,
    createPlaneSprite,
} from './airdropSprites';

/**
 * 空投物资
 *
 * 玩法（按游戏说明）：
 * - 相机跟随运输机持续前进：飞机固定在屏幕前部，远山/近山/地面松林向左滚动；
 * - 空投点在前方随机位置出现，并随场景一起向左移动；
 * - 看准时机点击屏幕任意位置（或空格）投下物资箱，箱子带前冲弧度向前抛出；
 * - 物资箱任意部位碰到空投点即得分，落点越准分数越高；
 * - 三次投放失败则本次训练结束。
 *
 * 融合规则：
 * - 运输机与空投包各自都有红色版和蓝色版，沿水平方向做“分开 → 接近完全分离 → 融合”的循环；
 * - 两版重叠区域由通用融合渲染模块绘制为纯黑；
 * - 融合由 FusionMotion 的独立时钟推进，不跟随飞机移动或投放节奏变化。
 */

const FUSION_CONFIG: FusionMotionConfig = {
    /** 一个完整“分开 → 融合”循环 4.2s，节奏稳定、适合儿童观察 */
    cycleMs: 4200,
    /**
     * 标定依据：两套精灵的主体剪影都占自身画布宽度约 0.91~0.92。
     * spread = 1 时两版合计偏移 0.95 个元素宽，超过剪影跨度，理论上完全错开；
     * 实际折返点取 0.90，回头瞬间只留一条很窄的黑边，符合“接近完全分离再融合”。
     */
    maxOffsetRatio: 0.95,
    reverseAt: 0.9,
    holdFusedMs: 320,
    // 到达接近完全分离后停 140ms，让“回头那一刻”在画面上稳定可见
    holdSpreadMs: 140,
    direction: 'red-left',
};

/** 融合时钟固定从 0 开始：开局直接是纯黑剪影，方便方向选择时预览 */
const FUSION_PHASE_OFFSET_MS = 0;

const MAX_MISSES = 3;
/** 上一包落地后到下一个空投点出现之间的间隔 */
const NEXT_PAD_DELAY_MS = 700;
/** 落地结果展示时长 */
const LAND_HOLD_MS = 720;
const PAD_GROW_MS = 320;

type GamePhase = 'aiming' | 'falling' | 'landing' | 'over';

interface Layout {
    narrow: boolean;
    /** 相机跟随时飞机在屏幕上的固定横坐标 */
    planeX: number;
    planeW: number;
    planeH: number;
    planeY: number;
    packageW: number;
    packageH: number;
    groundY: number;
    padW: number;
    padH: number;
    padY: number;
    crateHalfW: number;
    crateBottomOffset: number;
}

interface PadState {
    /** 世界坐标：屏幕位置 = worldX - scrollX */
    worldX: number;
    growT: number;
    hitFlash: number;
}

interface PackageState {
    /** 世界坐标：投放后与地面一起向左滚动，屏幕上表现为随场景前移的斜向下降 */
    worldX: number;
    /** 前冲速度（世界坐标 px/s），按时间常数衰减，使轨迹呈前抛弧线 */
    vx: number;
    y: number;
    swayPhase: number;
    openT: number;
    landed: boolean;
    landedT: number;
}

interface Floater {
    worldX: number;
    y: number;
    text: string;
    life: number;
    duration: number;
    color: string;
}

interface Ring {
    worldX: number;
    y: number;
    life: number;
    duration: number;
    color: string;
}

interface GameState {
    fusion: FusionMotion;
    phase: GamePhase;
    /** 场景已向左滚动的总距离，所有世界坐标元素都按它换算屏幕位置 */
    scrollX: number;
    /** 当前场景滚动速度（px/s），随游戏推进平滑爬升 */
    scrollSpeed: number;
    pad: PadState | null;
    /** 已经投失、继续随场景向左滑走的空投点（只做展示，不再是目标） */
    driftPads: PadState[];
    nextPadAt: number;
    pkg: PackageState | null;
    score: number;
    hits: number;
    misses: number;
    floaters: Floater[];
    rings: Ring[];
    elapsed: number;
    hintVisible: boolean;
    resultSuccess: boolean | null;
    overAt: number;
    overSent: boolean;
}

const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, value));

const easeOutCubic = (p: number) => 1 - Math.pow(1 - clamp(p, 0, 1), 3);

/** 空投包在屏幕上的横坐标：世界坐标减去场景滚动距离，再叠加轻微摆动 */
const packageScreenX = (pkg: PackageState, scrollX: number, layout: Layout): number =>
    pkg.worldX -
    scrollX +
    (pkg.landed ? 0 : Math.sin(pkg.swayPhase) * Math.min(5, layout.packageW * 0.05));

const getLayout = (width: number, height: number): Layout => {
    const narrow = width < 640;
    // 比上一版缩小约 13~14%：桌面 300 → 258，移动 148 → 129
    const planeW = Math.max(110, Math.min(width * (narrow ? 0.33 : 0.205), 258));
    const planeH = planeW * PLANE_ASPECT;
    // 相机跟随：飞机固定在屏幕前部，前方留出观察空投点的视野
    const planeX = width * (narrow ? 0.34 : 0.32);
    const planeY = Math.max(planeH * 0.55 + 70, height * (narrow ? 0.205 : 0.19));
    const groundY = height * (narrow ? 0.8 : 0.825);
    const padW = Math.max(140, Math.min(width * (narrow ? 0.36 : 0.22), 340));
    const padH = padW * 0.26;
    const padY = groundY + Math.min(height * 0.035, 30);
    const packageW = Math.max(76, Math.min(Math.min(width, height) * 0.13, 132));
    const packageH = packageW * PACKAGE_ASPECT;
    return {
        narrow,
        planeX,
        planeW,
        planeH,
        planeY,
        packageW,
        packageH,
        groundY,
        padW,
        padH,
        padY,
        crateHalfW: packageW * PACKAGE_CRATE_HALF_W,
        crateBottomOffset: packageH * PACKAGE_CRATE_BOTTOM,
    };
};

/** 场景（也就是相机）巡航速度：整屏宽度约 7.2 秒滚动完，两个设备手感一致 */
const worldSpeedFor = (width: number): number => width / 7.2;

/**
 * 速度爬升系数：开局 0.6 倍巡航速度，随着命中（4 次）或对局时间（60s）推进到 1.0 倍。
 * 两项取较大进度，因此命中越快提速越快，久未命中的对局也会缓慢加速。
 */
const speedRampFor = (hits: number, elapsedMs: number): number =>
    0.6 + 0.4 * clamp(Math.max(hits / 4, elapsedMs / 60000), 0, 1);

/**
 * 下落速度按屏幕高度缩放，保证一次投放约 1.2s 落地。
 * 目标点会随场景左移，落地太快会让儿童来不及观察，太慢又会让目标滑出屏幕。
 */
const fallSpeedFor = (height: number): number => clamp(height * 0.38, 260, 340);

/**
 * 前冲速度：按空投点宽度换算，出手后水平速度按 450ms 时间常数衰减。
 * 整段下落累计前冲约 1 个空投点宽，屏幕上能看到明显的向前抛出弧线，
 * 落地后箱子再随场景一起向左后滑。
 */
const THROW_DRAG_TAU_MS = 450;
const throwSpeedFor = (layout: Layout): number => layout.padW * 2.37;

/**
 * 预测投放后空投包的整条飞行轨迹（投放时刻的画面坐标系）。
 * 与 update 使用同一套积分——先按当前前冲速度前进、再按时间常数衰减，
 * 因此曲线终点就是实际落点，而不是示意图。
 */
const buildTrajectory = (layout: Layout, height: number): { x: number; y: number }[] => {
    const launchY = layout.planeY + layout.planeH * 0.3 + layout.packageH * 0.5 + 8;
    const restY = layout.padY - layout.padH * 0.3 - layout.crateBottomOffset;
    const fallSpeed = fallSpeedFor(height);
    const step = 1000 / 60;
    let vx = throwSpeedFor(layout);
    let x = layout.planeX;
    let y = launchY;
    const points = [{ x, y }];
    for (let i = 0; i < 400 && y < restY; i += 1) {
        x += (vx * step) / 1000;
        vx *= Math.exp(-step / THROW_DRAG_TAU_MS);
        y = Math.min(restY, y + (fallSpeed * step) / 1000);
        points.push({ x, y });
    }
    return points;
};

// ---------------------------------------------------------------------------
// 抛物线辅助线：整条轨迹同时绘制红色版与蓝色版，重叠处为纯黑
// ---------------------------------------------------------------------------

/** 与通用融合渲染保持同一组红/蓝 */
const GUIDE_RED = '#FF2A2A';
const GUIDE_BLUE = '#2C6BFF';
/** 融合峰值时红蓝两条线的水平分离距离（CSS px），窄屏按比例缩小 */
const GUIDE_MAX_SEPARATION = 12;

/** 离屏图层复用，避免每帧新建画布；scratch 用于求红蓝交集 */
let guideLayer: HTMLCanvasElement | null = null;
let guideScratch: HTMLCanvasElement | null = null;

const strokeGuide = (
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    dx: number
): void => {
    ctx.beginPath();
    ctx.moveTo(points[0].x + dx, points[0].y);
    for (let i = 1; i < points.length; i += 1) {
        ctx.lineTo(points[i].x + dx, points[i].y);
    }
    ctx.stroke();
};

/**
 * 红蓝融合版轨迹线：
 * 红版先画，蓝版用 multiply 叠加——蓝叠在红上得到纯黑，其余区域保留原色，
 * 与飞机、空投包的“重叠区纯黑”规则一致。
 */
const drawTrajectoryGuide = (
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    frame: FusionFrame,
    direction: 'red-left' | 'blue-left',
    narrow: boolean,
    dpr: number
): void => {
    if (points.length < 2) return;
    const lineW = narrow ? 7 : 9;
    const half = ((narrow ? GUIDE_MAX_SEPARATION * 0.75 : GUIDE_MAX_SEPARATION) * frame.spread) / 2;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    points.forEach((p) => {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
    });
    const margin = lineW + half + 4;
    const bx = minX - margin;
    const by = minY - margin;
    const bw = maxX - minX + margin * 2;
    const bh = maxY - minY + margin * 2;

    if (!guideLayer) guideLayer = document.createElement('canvas');
    if (!guideScratch) guideScratch = document.createElement('canvas');
    const pxW = Math.max(1, Math.ceil(bw * dpr));
    const pxH = Math.max(1, Math.ceil(bh * dpr));
    if (guideLayer.width !== pxW || guideLayer.height !== pxH) {
        guideLayer.width = pxW;
        guideLayer.height = pxH;
    }
    if (guideScratch.width !== pxW || guideScratch.height !== pxH) {
        guideScratch.width = pxW;
        guideScratch.height = pxH;
    }
    const lctx = guideLayer.getContext('2d');
    if (!lctx) return;

    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, pxW, pxH);
    lctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    lctx.translate(-bx, -by);
    lctx.lineWidth = lineW;
    lctx.lineCap = 'round';
    lctx.lineJoin = 'round';

    const redDx = direction === 'red-left' ? -half : half;
    const blueDx = -redDx;

    lctx.globalCompositeOperation = 'source-over';
    lctx.strokeStyle = GUIDE_RED;
    strokeGuide(lctx, points, redDx);

    lctx.globalCompositeOperation = 'multiply';
    lctx.strokeStyle = GUIDE_BLUE;
    strokeGuide(lctx, points, blueDx);
    lctx.globalCompositeOperation = 'source-over';

    // 3. 红蓝交集强制纯黑：与通用融合渲染同一规则（multiply 得到的是深紫，不是纯黑）
    const sctx = guideScratch.getContext('2d');
    if (sctx) {
        sctx.setTransform(1, 0, 0, 1, 0, 0);
        sctx.clearRect(0, 0, pxW, pxH);
        sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        sctx.translate(-bx, -by);
        sctx.lineWidth = lineW;
        sctx.lineCap = 'round';
        sctx.lineJoin = 'round';
        sctx.strokeStyle = '#FFFFFF';
        strokeGuide(sctx, points, redDx);
        sctx.globalCompositeOperation = 'destination-in';
        strokeGuide(sctx, points, blueDx);
        sctx.globalCompositeOperation = 'source-in';
        sctx.fillStyle = '#000000';
        sctx.fillRect(bx, by, bw, bh);
        sctx.globalCompositeOperation = 'source-over';
        lctx.drawImage(guideScratch, bx, by, bw, bh);
    }

    ctx.drawImage(guideLayer, bx, by, bw, bh);
};

/** 空投点出现位置：始终落在飞机前方一段随机区间内 */
const pickPadScreenX = (width: number, layout: Layout): number => {
    const minX = layout.planeX + width * 0.3;
    const maxX = width - layout.padW * 0.5 - 12;
    if (maxX <= minX) return Math.max(layout.padW * 0.5 + 10, Math.min(width * 0.6, maxX));
    return minX + Math.random() * (maxX - minX);
};

// ---------------------------------------------------------------------------
// 背景：粉色分层（天空 + 远山 + 近山 + 地面松林）
// 相机跟随飞机前进，各层以不同视差速度向左滚动，贴图首尾可无缝循环
// ---------------------------------------------------------------------------

const drawMountain = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    baseY: number,
    peakH: number,
    halfW: number,
    fill: string,
    light: string
): void => {
    // 山体用竖向渐变表现受光，避免硬边高光在起伏山脊上变成突兀白线
    const body = ctx.createLinearGradient(0, baseY - peakH, 0, baseY);
    body.addColorStop(0, light);
    body.addColorStop(0.62, fill);
    body.addColorStop(1, fill);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(cx - halfW, baseY);
    ctx.bezierCurveTo(
        cx - halfW * 0.55,
        baseY - peakH * 0.4,
        cx - halfW * 0.3,
        baseY - peakH * 0.92,
        cx,
        baseY - peakH
    );
    ctx.bezierCurveTo(
        cx + halfW * 0.3,
        baseY - peakH * 0.92,
        cx + halfW * 0.55,
        baseY - peakH * 0.4,
        cx + halfW,
        baseY
    );
    ctx.closePath();
    ctx.fill();

    // 山脚薄雾，柔化与地面的衔接
    ctx.fillStyle = 'rgba(255, 214, 245, 0.12)';
    ctx.beginPath();
    ctx.ellipse(cx, baseY - peakH * 0.04, halfW * 0.9, peakH * 0.1, 0, 0, Math.PI * 2);
    ctx.fill();
};

const drawPine = (
    ctx: CanvasRenderingContext2D,
    x: number,
    baseY: number,
    height: number,
    color: string,
    alpha: number
): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;

    // 树干
    ctx.fillRect(x - height * 0.035, baseY - height * 0.2, height * 0.07, height * 0.2);

    const tiers = [
        { bottom: 0.34, top: 0.92, half: 0.2 },
        { bottom: 0.6, top: 1.12, half: 0.16 },
        { bottom: 0.84, top: 1.3, half: 0.12 },
    ];
    tiers.forEach((tier) => {
        ctx.beginPath();
        ctx.moveTo(x - height * tier.half, baseY - height * tier.bottom);
        ctx.lineTo(x, baseY - height * Math.min(1, tier.top));
        ctx.lineTo(x + height * tier.half, baseY - height * tier.bottom);
        ctx.closePath();
        ctx.fill();
    });
    ctx.restore();
};

const drawCloud = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    scale: number,
    alpha: number
): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx - 34 * scale, cy + 6 * scale, 22 * scale, 0, Math.PI * 2);
    ctx.arc(cx, cy - 8 * scale, 30 * scale, 0, Math.PI * 2);
    ctx.arc(cx + 34 * scale, cy + 6 * scale, 22 * scale, 0, Math.PI * 2);
    ctx.roundRect(cx - 52 * scale, cy + 4 * scale, 104 * scale, 24 * scale, 12 * scale);
    ctx.fill();
    ctx.restore();
};

/** 稳定的伪随机：同一个索引永远得到同一个值，保证循环贴图每圈完全一致 */
const hash1 = (n: number): number => {
    const v = Math.sin(n) * 43758.5453;
    return v - Math.floor(v);
};

/** 天空层（渐变 + 柔光 + 云 + 星点），相机前进时保持不动 */
const paintSky = (ctx: CanvasRenderingContext2D, width: number, height: number): void => {
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#FFEAF8');
    sky.addColorStop(0.18, '#FFBFED');
    sky.addColorStop(0.42, '#FF7AD8');
    sky.addColorStop(0.64, '#DE3FB5');
    sky.addColorStop(0.82, '#A31C86');
    sky.addColorStop(1, '#520C45');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);

    // 顶部柔光
    const glow = ctx.createRadialGradient(
        width * 0.72,
        -height * 0.1,
        0,
        width * 0.72,
        -height * 0.1,
        Math.max(width, height) * 0.9
    );
    glow.addColorStop(0, 'rgba(255, 255, 255, 0.5)');
    glow.addColorStop(0.45, 'rgba(255, 240, 252, 0.16)');
    glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // 云
    drawCloud(ctx, width * 0.18, height * 0.13, Math.max(0.55, width / 1500), 0.3);
    drawCloud(ctx, width * 0.78, height * 0.21, Math.max(0.45, width / 1800), 0.22);
    drawCloud(ctx, width * 0.5, height * 0.085, Math.max(0.4, width / 2000), 0.18);

    // 星点
    for (let i = 0; i < 7; i += 1) {
        const x = width * (0.1 + i * 0.12) + Math.sin(i * 2.1) * 12;
        const y = height * (0.12 + (i % 3) * 0.08);
        const r = 2.2 + (i % 2);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
    }
};

/**
 * 每一个图案在贴图区间 [0, tileW] 之外再各补画一份（x - tileW / x + tileW），
 * 于是这块贴图左右平移循环时，跨越边界的图案能首尾咬合，不会出现接缝。
 */
const paintFarMountains = (
    ctx: CanvasRenderingContext2D,
    tileW: number,
    width: number,
    height: number,
    groundY: number
): void => {
    const count = Math.max(4, Math.round(tileW / Math.max(180, width * 0.22)));
    const spacing = tileW / count;
    const halfW = width * 0.17;
    for (let i = 0; i < count; i += 1) {
        const peakH = height * (0.09 + hash1(i * 3.7 + 1.3) * 0.1);
        const cx = i * spacing + (hash1(i * 5.1 + 2.7) - 0.5) * spacing * 0.6;
        [0, -tileW, tileW].forEach((offset) => {
            drawMountain(ctx, cx + offset, groundY + 2, peakH, halfW, '#FF9EE1', '#FFD3F1');
        });
    }
};

const paintNearMountains = (
    ctx: CanvasRenderingContext2D,
    tileW: number,
    width: number,
    height: number,
    groundY: number
): void => {
    const count = Math.max(4, Math.round(tileW / Math.max(200, width * 0.3)));
    const spacing = tileW / count;
    const halfW = width * 0.14;
    for (let i = 0; i < count; i += 1) {
        const peakH = height * (0.08 + hash1(i * 2.3 + 7.7) * 0.08);
        const cx = i * spacing + (hash1(i * 4.9 + 1.9) - 0.5) * spacing * 0.5;
        [0, -tileW, tileW].forEach((offset) => {
            drawMountain(ctx, cx + offset, groundY + 10, peakH, halfW, '#CB3DA5', '#E070C2');
        });
    }
};

const paintGround = (
    ctx: CanvasRenderingContext2D,
    tileW: number,
    width: number,
    height: number,
    groundY: number
): void => {
    // 地面
    const ground = ctx.createLinearGradient(0, groundY, 0, height);
    ground.addColorStop(0, '#84186D');
    ground.addColorStop(0.35, '#6C1159');
    ground.addColorStop(1, '#43073A');
    ctx.fillStyle = ground;
    ctx.fillRect(0, groundY, tileW, height - groundY);

    // 地面顶端的亮边
    ctx.fillStyle = 'rgba(255, 186, 238, 0.45)';
    ctx.fillRect(0, groundY - 2, tileW, 4);

    // 后排松树
    const backCount = Math.max(1, Math.round(tileW / Math.max(24, width / 34)));
    const backStep = tileW / backCount;
    for (let i = 0; i < backCount; i += 1) {
        const x = i * backStep + hash1(i * 2.9 + 4.1) * 8;
        const h = 26 + (10 + Math.floor(hash1(i * 1.7 + 0.9) * 10)) * 1.2;
        [0, -tileW, tileW].forEach((offset) => {
            drawPine(ctx, x + offset, groundY + 10, h, '#9E2483', 0.55);
        });
    }

    // 前排松树
    const frontCount = Math.max(1, Math.round(tileW / Math.max(38, width / 16)));
    const frontStep = tileW / frontCount;
    for (let i = 0; i < frontCount; i += 1) {
        const x = i * frontStep + hash1(i * 3.3 + 8.3) * 14;
        const h = 34 + (8 + Math.floor(hash1(i * 6.1 + 2.1) * 8)) * 2;
        [0, -tileW, tileW].forEach((offset) => {
            drawPine(ctx, x + offset, groundY + 30, h, '#560E48', 0.85);
        });
    }

    // 少量灌木，贴近参考图的丛状剪影
    const bushCount = Math.max(4, Math.round(tileW / Math.max(70, width * 0.105)));
    const bushStep = tileW / bushCount;
    for (let i = 0; i < bushCount; i += 1) {
        const x = i * bushStep + hash1(i * 1.9 + 5.5) * 8;
        const y = groundY + Math.min(46, height * 0.055);
        const r = 8 + (i % 3) * 2.5;
        [0, -tileW, tileW].forEach((offset) => {
            ctx.fillStyle = 'rgba(60, 9, 51, 0.7)';
            ctx.beginPath();
            ctx.arc(x + offset - r, y, r * 0.7, 0, Math.PI * 2);
            ctx.arc(x + offset, y - r * 0.35, r * 0.85, 0, Math.PI * 2);
            ctx.arc(x + offset + r, y, r * 0.7, 0, Math.PI * 2);
            ctx.fill();
        });
    }
};

/** 把某一层画进独立贴图；y0 为贴图顶部的屏幕坐标 */
const buildTile = (
    tileW: number,
    y0: number,
    y1: number,
    scale: number,
    paint: (ctx: CanvasRenderingContext2D) => void
): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(tileW * scale);
    canvas.height = Math.max(1, Math.ceil((y1 - y0) * scale));
    const c = canvas.getContext('2d')!;
    c.scale(scale, scale);
    c.translate(0, -y0);
    paint(c);
    return canvas;
};

/** 按视差速度把一层贴图重复铺满屏幕（tileW >= width 时每帧最多两次 drawImage） */
const drawTiled = (
    ctx: CanvasRenderingContext2D,
    tile: HTMLCanvasElement,
    tileW: number,
    offset: number,
    y: number,
    h: number,
    width: number
): void => {
    const shift = -(((offset % tileW) + tileW) % tileW);
    for (let x = shift; x < width; x += tileW) {
        ctx.drawImage(tile, x, y, tileW, h);
    }
};

interface SceneLayer {
    canvas: HTMLCanvasElement;
    /** 贴图顶部在屏幕上的 y */
    y: number;
    h: number;
    /** 视差速度：1 = 与地面同速 */
    speed: number;
}

interface SceneLayers {
    key: string;
    sky: HTMLCanvasElement;
    tileW: number;
    layers: SceneLayer[];
}

// ---------------------------------------------------------------------------
// 空投点绘制
// ---------------------------------------------------------------------------
const drawPad = (
    ctx: CanvasRenderingContext2D,
    layout: Layout,
    padX: number,
    padW: number,
    growT: number,
    hitFlash: number,
    elapsedMs: number,
    showLabel = true
): void => {
    const padH = padW * 0.26;
    const rw = padW / 2;
    const rh = padH / 2;
    const scale = 0.72 + 0.28 * easeOutCubic(growT);
    const pulse = 1 + Math.sin(elapsedMs * 0.0035) * 0.035;

    ctx.save();
    ctx.translate(padX, layout.padY);
    ctx.scale(scale * pulse, scale * pulse);

    // 外发光
    for (let i = 3; i >= 1; i -= 1) {
        ctx.fillStyle = `rgba(255, 116, 220, ${0.09 + (3 - i) * 0.03})`;
        ctx.beginPath();
        ctx.ellipse(0, 0, rw * (1 + i * 0.16), rh * (1 + i * 0.2), 0, 0, Math.PI * 2);
        ctx.fill();
    }

    // 地面投影
    ctx.fillStyle = 'rgba(48, 6, 42, 0.35)';
    ctx.beginPath();
    ctx.ellipse(0, rh * 0.3, rw, rh * 0.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // 外圈
    ctx.fillStyle = '#7C115F';
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 222, 249, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, rw, rh, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 内圈
    ctx.fillStyle = '#CE1CA4';
    ctx.beginPath();
    ctx.ellipse(0, 0, rw * 0.8, rh * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#FF7BDD';
    ctx.beginPath();
    ctx.ellipse(0, 0, rw * 0.48, rh * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 虚线内环
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, rw * 0.66, rh * 0.64, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // 中心星标（落点目标）
    ctx.fillStyle = '#FFF4FD';
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 === 0 ? rh * 0.52 : rh * 0.22;
        const px = Math.cos(angle) * radius;
        const py = Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // 命中闪光
    if (hitFlash > 0) {
        ctx.globalAlpha = hitFlash;
        ctx.strokeStyle = '#9CFFC6';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, 0, rw * (1.02 + (1 - hitFlash) * 0.3), rh * (1.02 + (1 - hitFlash) * 0.3), 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
    }

    ctx.restore();

    if (!showLabel) return;

    // 目标文字
    ctx.save();
    ctx.font = `bold ${layout.narrow ? 12 : 14}px "Microsoft YaHei", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(60, 8, 50, 0.75)';
    ctx.strokeText('空投点', padX, layout.padY - padH * 0.75);
    ctx.fillStyle = 'rgba(255, 245, 253, 0.95)';
    ctx.fillText('空投点', padX, layout.padY - padH * 0.75);
    ctx.restore();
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

export const AirdropGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
    onGameOver,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const planeRendererRef = useRef<FusionPairRenderer | null>(null);
    const packageRendererRef = useRef<FusionPairRenderer | null>(null);
    const gameRef = useRef<GameState | null>(null);
    const sceneCacheRef = useRef<SceneLayers | null>(null);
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

    // 矢量精灵：绘制阶段同步生成白色掩码，不依赖任何网络素材
    useEffect(() => {
        planeRendererRef.current = new FusionPairRenderer(createPlaneSprite(), {
            maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
        });
        packageRendererRef.current = new FusionPairRenderer(createAirdropSprite(), {
            maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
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

    /**
     * 构建三层可循环场景贴图并缓存。
     * 贴图宽度 tileW >= 屏幕宽，且所有图案都在边界外补画了一份，
     * 因此按 scroll 取模平移时不会出现空白、跳帧或接缝。
     */
    const getSceneLayers = useCallback(
        (layout: Layout): SceneLayers => {
            const key = `${width}x${height}`;
            const cached = sceneCacheRef.current;
            if (cached && cached.key === key) return cached;

            const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
            const tileW = Math.max(width * 1.6, 720);

            const sky = document.createElement('canvas');
            sky.width = Math.ceil(width * scale);
            sky.height = Math.ceil(height * scale);
            const skyCtx = sky.getContext('2d')!;
            skyCtx.scale(scale, scale);
            paintSky(skyCtx, width, height);

            // 远山：只覆盖地面以上需要的高度，降低显存占用
            const farTop = Math.max(0, layout.groundY - height * 0.24);
            const farY = farTop;
            const farH = layout.groundY + 6 - farTop;
            const far = buildTile(tileW, farY, farY + farH, scale, (c) =>
                paintFarMountains(c, tileW, width, height, layout.groundY)
            );

            const nearTop = Math.max(0, layout.groundY - height * 0.2);
            const nearY = nearTop;
            const nearH = layout.groundY + 22 - nearTop;
            const near = buildTile(tileW, nearY, nearY + nearH, scale, (c) =>
                paintNearMountains(c, tileW, width, height, layout.groundY)
            );

            // 地面层要完整包含松树树冠，所以从地面线往上留出 84px
            const groundTop = Math.max(0, layout.groundY - 84);
            const groundY0 = groundTop;
            const groundH = height - groundTop;
            const ground = buildTile(tileW, groundY0, height, scale, (c) =>
                paintGround(c, tileW, width, height, layout.groundY)
            );

            const result: SceneLayers = {
                key,
                sky,
                tileW,
                layers: [
                    { canvas: far, y: farY, h: farH, speed: 0.32 },
                    { canvas: near, y: nearY, h: nearH, speed: 0.55 },
                    { canvas: ground, y: groundY0, h: groundH, speed: 1 },
                ],
            };
            sceneCacheRef.current = result;
            return result;
        },
        [width, height]
    );

    const initGame = useCallback((layout: Layout) => {
        // 融合运动拥有独立时钟，与飞机位置、投放节奏完全无关
        const fusion = new FusionMotion(FUSION_CONFIG, FUSION_PHASE_OFFSET_MS);
        gameRef.current = {
            fusion,
            phase: 'aiming',
            scrollX: 0,
            scrollSpeed: worldSpeedFor(width) * speedRampFor(0, 0),
            pad: {
                worldX: pickPadScreenX(width, layout),
                growT: 1,
                hitFlash: 0,
            },
            driftPads: [],
            nextPadAt: 0,
            pkg: null,
            score: 0,
            hits: 0,
            misses: 0,
            floaters: [],
            rings: [],
            elapsed: 0,
            hintVisible: true,
            resultSuccess: null,
            overAt: 0,
            overSent: false,
        };
    }, [width]);

    // 空投点总是出现在飞机前方一段随机区间，然后随场景一起向左滚动
    const spawnPad = useCallback((state: GameState, layout: Layout) => {
        state.pad = {
            worldX: state.scrollX + pickPadScreenX(width, layout),
            growT: 0,
            hitFlash: 0,
        };
        state.nextPadAt = 0;
    }, [width]);

    const resolveLanding = useCallback((state: GameState, layout: Layout) => {
        const pkg = state.pkg;
        if (!pkg) return;
        const padW = layout.padW;
        const pkgScreenX = packageScreenX(pkg, state.scrollX, layout);
        // 箱体与空投点都在随场景左移，滚动量彼此抵消，判定与原来完全一致
        const padScreenX = state.pad ? state.pad.worldX - state.scrollX : pkgScreenX;
        const padWorldX = state.pad ? state.pad.worldX : pkg.worldX;
        const dx = pkgScreenX - padScreenX;
        // “箱子任意部位挨着空投点”即判定成功，因此把箱体半宽也算进容差
        const success = !!state.pad && Math.abs(dx) <= padW / 2 + layout.crateHalfW;
        state.resultSuccess = success;

        if (success) {
            state.hits += 1;
            const accuracy = clamp(1 - Math.abs(dx) / (padW / 2), 0, 1);
            const points = 10 + Math.round(10 * accuracy);
            state.score += points;
            onScoreRef.current(points);

            state.floaters.push({
                worldX: padWorldX,
                y: layout.padY - layout.padH * 0.9,
                text: accuracy > 0.86 ? '完美空投! +' + points : `命中 +${points}`,
                life: 0,
                duration: 1100,
                color: accuracy > 0.86 ? '#FFE066' : '#FFFFFF',
            });
            state.rings.push({
                worldX: padWorldX,
                y: layout.padY,
                life: 0,
                duration: 620,
                color: '#9CFFC6',
            });
            if (state.pad) state.pad.hitFlash = 1;
            playSound('correct');
        } else {
            state.misses += 1;
            state.floaters.push({
                worldX: pkg.worldX,
                y: layout.padY - layout.padH * 0.9,
                text: '错过啦',
                life: 0,
                duration: 1000,
                color: '#FFD1E6',
            });
            state.rings.push({
                worldX: pkg.worldX,
                y: layout.padY,
                life: 0,
                duration: 520,
                color: '#FF8FB8',
            });
            playSound('wrong');
        }
    }, [width]);

    const update = useCallback(
        (dt: number, layout: Layout) => {
            const state = gameRef.current;
            if (!state) return;
            state.elapsed += dt;

            // 融合时钟独立推进：只受暂停影响，不受玩法节奏影响
            state.fusion.update(dt);

            // 相机跟随：飞机位置固定，改为推进场景向左滚动
            // 速度从开局的 0.6 倍平滑爬升到巡航速度，避免命中瞬间跳变
            if (state.phase !== 'over') {
                const targetSpeed = worldSpeedFor(width) * speedRampFor(state.hits, state.elapsed);
                state.scrollSpeed += (targetSpeed - state.scrollSpeed) * Math.min(1, dt / 900);
                state.scrollX += (state.scrollSpeed * dt) / 1000;
            }

            if (state.pad) {
                state.pad.growT = Math.min(1, state.pad.growT + dt / PAD_GROW_MS);
                state.pad.hitFlash = Math.max(0, state.pad.hitFlash - dt / 520);
            }

            // 投失的空投点留在场上继续向左滑走，完全出屏后再回收
            state.driftPads.forEach((pad) => {
                pad.growT = Math.min(1, pad.growT + dt / PAD_GROW_MS);
                pad.hitFlash = Math.max(0, pad.hitFlash - dt / 520);
            });
            state.driftPads = state.driftPads.filter(
                (pad) => pad.worldX - state.scrollX > -layout.padW
            );

            // 空投点滚出左侧且尚未投放：直接换成前方的新目标，不算失误
            if (
                state.pad &&
                !state.pkg &&
                state.pad.worldX - state.scrollX < -layout.padW
            ) {
                state.pad = null;
                state.nextPadAt = state.elapsed + 220;
            }

            // 空投点按间隔出现
            if (
                state.phase === 'aiming' &&
                !state.pad &&
                state.elapsed >= state.nextPadAt
            ) {
                spawnPad(state, layout);
            }

            const pkg = state.pkg;
            if (pkg) {
                pkg.openT = Math.min(1, pkg.openT + dt / 260);
                pkg.swayPhase += dt * 0.0024;

                if (!pkg.landed) {
                    const fallSpeed = fallSpeedFor(height);
                    pkg.y += (fallSpeed * dt) / 1000;
                    // 前冲速度指数衰减：出手时最猛，落地时几乎停住，轨迹呈前抛弧线
                    pkg.worldX += (pkg.vx * dt) / 1000;
                    pkg.vx *= Math.exp(-dt / THROW_DRAG_TAU_MS);
                    const padSurfaceY = layout.padY - layout.padH * 0.3;
                    const restY = padSurfaceY - layout.crateBottomOffset;
                    if (pkg.y >= restY) {
                        pkg.y = restY;
                        pkg.landed = true;
                        pkg.landedT = 0;
                        resolveLanding(state, layout);
                    }
                }

                if (pkg.landed) {
                    pkg.landedT += dt;
                    state.phase = 'landing';
                    if (pkg.landedT >= LAND_HOLD_MS) {
                        state.pkg = null;
                        if (state.pad) {
                            if (state.resultSuccess) {
                                state.pad = null;
                            } else {
                                // 投失：空投点不消失，留在场上随场景继续左移
                                state.driftPads.push({ ...state.pad, hitFlash: 0 });
                                state.pad = null;
                            }
                        }
                        state.resultSuccess = null;
                        state.nextPadAt = state.elapsed + NEXT_PAD_DELAY_MS;
                        if (state.misses >= MAX_MISSES) {
                            state.phase = 'over';
                            state.overAt = state.elapsed;
                        } else {
                            state.phase = 'aiming';
                        }
                    }
                } else {
                    state.phase = 'falling';
                }
            }

            if (state.phase === 'over' && !state.overSent) {
                if (state.elapsed - state.overAt >= 900) {
                    state.overSent = true;
                    onGameOverRef.current();
                }
            }

            state.floaters.forEach((floater) => {
                floater.life += dt;
            });
            state.floaters = state.floaters.filter((floater) => floater.life < floater.duration);

            state.rings.forEach((ring) => {
                ring.life += dt;
            });
            state.rings = state.rings.filter((ring) => ring.life < ring.duration);
        },
        [width, height, spawnPad, resolveLanding]
    );

    const draw = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = gameRef.current;
            const planeRenderer = planeRendererRef.current;
            const packageRenderer = packageRendererRef.current;
            if (!canvas || !ctx || !state || !planeRenderer || !packageRenderer) return;

            // 天空之下是三层可循环的视差贴图：远山慢、近山中、地面松林最快
            const layers = getSceneLayers(layout);
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(layers.sky, 0, 0, canvas.width, canvas.height);
            ctx.restore();
            layers.layers.forEach((layer) => {
                drawTiled(
                    ctx,
                    layer.canvas,
                    layers.tileW,
                    state.scrollX * layer.speed,
                    layer.y,
                    layer.h,
                    width
                );
            });

            const frameNow: FusionFrame = state.fusion.frame;
            const padW = layout.padW;

            // 抛物线辅助线：画在飞机 / 空投点 / 空投包下层，避免遮挡本体；
            // 线与空投包共用同一套积分，终点就是实际落点
            if (state.phase === 'aiming' && state.pad) {
                drawTrajectoryGuide(
                    ctx,
                    buildTrajectory(layout, height),
                    frameNow,
                    directionRef.current,
                    layout.narrow,
                    canvas.width / width
                );
            }

            // 投失后继续后滑的空投点：不标文字、稍作淡化，与新目标区分
            state.driftPads.forEach((pad) => {
                ctx.save();
                ctx.globalAlpha = 0.8;
                drawPad(
                    ctx,
                    layout,
                    pad.worldX - state.scrollX,
                    padW,
                    pad.growT,
                    0,
                    state.elapsed,
                    false
                );
                ctx.restore();
            });

            // 空投点（随场景左移）
            if (state.pad) {
                drawPad(
                    ctx,
                    layout,
                    state.pad.worldX - state.scrollX,
                    padW,
                    state.pad.growT,
                    state.pad.hitFlash,
                    state.elapsed
                );
            }

            // 空投包
            const pkg = state.pkg;
            if (pkg) {
                const grow = 0.62 + 0.38 * easeOutCubic(pkg.openT);
                const rotation = pkg.landed ? 0 : Math.sin(pkg.swayPhase) * 0.05;
                packageRenderer.draw(ctx, frameNow, packageScreenX(pkg, state.scrollX, layout), pkg.y, {
                    width: layout.packageW * grow,
                    direction: directionRef.current,
                    rotation,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                });
            }

            // 运输机（相机跟随，屏幕位置固定）
            planeRenderer.draw(ctx, frameNow, layout.planeX, layout.planeY, {
                width: layout.planeW,
                direction: directionRef.current,
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
            });

            // 地面命中光环
            state.rings.forEach((ring) => {
                const p = clamp(ring.life / ring.duration, 0, 1);
                ctx.save();
                ctx.globalAlpha = 0.85 * (1 - p);
                ctx.strokeStyle = ring.color;
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.ellipse(
                    ring.worldX - state.scrollX,
                    ring.y,
                    padW * 0.18 + padW * 0.5 * p,
                    padW * 0.06 + padW * 0.16 * p,
                    0,
                    0,
                    Math.PI * 2
                );
                ctx.stroke();
                ctx.restore();
            });

            // 漂浮文字
            state.floaters.forEach((floater) => {
                const p = clamp(floater.life / floater.duration, 0, 1);
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - p * p);
                ctx.font = `bold ${layout.narrow ? 17 : 21}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(45, 6, 40, 0.85)';
                // 文字随地面一起左移；按自身宽度收边，保证窄屏也能完整显示
                const textW = ctx.measureText(floater.text).width;
                const margin = Math.min(textW / 2 + 8, width / 2);
                const floaterX = clamp(
                    floater.worldX - state.scrollX,
                    margin,
                    width - margin
                );
                ctx.strokeText(floater.text, floaterX, floater.y - p * 42);
                ctx.fillStyle = floater.color;
                ctx.fillText(floater.text, floaterX, floater.y - p * 42);
                ctx.restore();
            });

            // 命中 / 失误
            const badgeY = layout.narrow ? 78 : 82;
            ctx.save();
            ctx.font = `bold ${layout.narrow ? 12.5 : 14.5}px "Microsoft YaHei", sans-serif`;
            const badgeText = `命中 ${state.hits}  ·  失误 ${state.misses}/${MAX_MISSES}`;
            const textW = ctx.measureText(badgeText).width;
            drawRoundRect(ctx, 14, badgeY, textW + 24, 28, 14, 'rgba(30, 6, 28, 0.55)');
            ctx.fillStyle = 'rgba(255, 245, 253, 0.94)';
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(badgeText, 26, badgeY + 14);
            ctx.restore();

            // 空投点准备中的提示
            if (state.phase === 'aiming' && !state.pad) {
                ctx.save();
                ctx.font = `${layout.narrow ? 14 : 16}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 3;
                ctx.strokeStyle = 'rgba(45, 6, 40, 0.7)';
                ctx.strokeText('空投点马上出现…', width / 2, layout.groundY + 8);
                ctx.fillStyle = 'rgba(255, 240, 252, 0.9)';
                ctx.fillText('空投点马上出现…', width / 2, layout.groundY + 8);
                ctx.restore();
            }

            // 操作提示
            if (state.hintVisible && state.phase !== 'over') {
                const hintY = height - (layout.narrow ? 106 : 78);
                const line1 = '等空投点滑到弧线落点';
                const line2 = layout.narrow ? '点击屏幕投下物资（也可按空格）' : '点击屏幕任意位置投下物资（空格键同效）';
                ctx.save();
                ctx.font = `${layout.narrow ? 14 : 16}px "Microsoft YaHei", sans-serif`;
                const w1 = ctx.measureText(line1).width;
                const w2 = ctx.measureText(line2).width;
                const boxW = Math.max(w1, w2) + 36;
                drawRoundRect(
                    ctx,
                    width / 2 - boxW / 2,
                    hintY - 18,
                    boxW,
                    62,
                    18,
                    'rgba(30, 6, 28, 0.6)'
                );
                ctx.fillStyle = 'rgba(255, 245, 253, 0.95)';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(line1, width / 2, hintY);
                ctx.fillText(line2, width / 2, hintY + 24);
                ctx.restore();
            }

            if (state.phase === 'over') {
                ctx.save();
                ctx.font = `bold ${layout.narrow ? 24 : 34}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 5;
                ctx.strokeStyle = 'rgba(45, 6, 40, 0.85)';
                ctx.strokeText('三次失误，训练结束', width / 2, height * 0.4);
                ctx.fillStyle = '#FFE066';
                ctx.fillText('三次失误，训练结束', width / 2, height * 0.4);
                ctx.font = `${layout.narrow ? 16 : 19}px "Microsoft YaHei", sans-serif`;
                ctx.strokeText(`本局命中 ${state.hits} 次`, width / 2, height * 0.4 + (layout.narrow ? 40 : 52));
                ctx.fillStyle = 'rgba(255, 244, 253, 0.95)';
                ctx.fillText(`本局命中 ${state.hits} 次`, width / 2, height * 0.4 + (layout.narrow ? 40 : 52));
                ctx.restore();
            }
        },
        [width, height, getSceneLayers]
    );

    // 方向选择阶段：先画一张完全融合的纯黑预览
    const drawPreview = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = gameRef.current;
            const planeRenderer = planeRendererRef.current;
            const packageRenderer = packageRendererRef.current;
            if (!canvas || !ctx || !state || !planeRenderer || !packageRenderer) return;

            const layers = getSceneLayers(layout);
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.drawImage(layers.sky, 0, 0, canvas.width, canvas.height);
            ctx.restore();
            drawTiled(ctx, layers.layers[0].canvas, layers.tileW, 0, layers.layers[0].y, layers.layers[0].h, width);
            drawTiled(ctx, layers.layers[1].canvas, layers.tileW, 0, layers.layers[1].y, layers.layers[1].h, width);
            drawTiled(ctx, layers.layers[2].canvas, layers.tileW, 0, layers.layers[2].y, layers.layers[2].h, width);

            const frameNow = state.fusion.frame;
            drawPad(ctx, layout, width / 2, layout.padW, 1, 0, 0);

            packageRenderer.draw(ctx, frameNow, width / 2, height * 0.46, {
                width: layout.packageW,
                direction: directionRef.current,
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
            });
            planeRenderer.draw(ctx, frameNow, width / 2, layout.planeY, {
                width: layout.planeW,
                direction: directionRef.current,
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
            });
        },
        [width, height, getSceneLayers]
    );

    const handleDrop = useCallback(() => {
        if (!isPlaying || !started) return;
        const state = gameRef.current;
        if (!state || state.phase !== 'aiming' || state.pkg || !state.pad) return;
        const layout = getLayout(width, height);
        const launchY = layout.planeY + layout.planeH * 0.3 + layout.packageH * 0.5 + 8;
        // 从飞机当前位置投下：世界坐标 + 前冲速度，落点比投放时刻更靠前一段距离
        state.pkg = {
            worldX: state.scrollX + layout.planeX,
            vx: throwSpeedFor(layout),
            y: launchY,
            swayPhase: 0,
            openT: 0,
            landed: false,
            landedT: 0,
        };
        state.phase = 'falling';
        state.hintVisible = false;
        playSound('shoot');
    }, [isPlaying, started, width, height]);

    // 游戏主循环：暂停 / 继续时保留场上状态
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

    // 方向选择时先铺好场景预览（不启动动画）
    useEffect(() => {
        if (started || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        initGame(layout);
        drawPreview(layout);
    }, [started, assetsReady, width, height, initGame, drawPreview]);

    // 键盘投弹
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
                <AirdropDirectionOverlay
                    value={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                />
            )}
        </div>
    );
};
