import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { FusionFrame, FusionMotion, FusionMotionConfig } from './fusionMotion';
import { FusionPairRenderer } from './fusionRenderer';
import { FusionDirectionToggle, useFusionDirection } from './FusionDirectionToggle';
import {
    MINE_ASPECT,
    SUBMARINE_ASPECT,
    TORPEDO_ASPECT,
    WARSHIP_ASPECT,
    createMineSprite,
    createSubmarineSprite,
    createTorpedoSprite,
    createWarshipSprite,
} from './submarineSprites';
import { SubmarineDirectionStartOverlay } from './SubmarineDirectionStartOverlay';

/**
 * 潜艇大战（融合视 g4-7）
 *
 * 玩法（限弹闯关制）：
 * - 我方战舰位于海面，左右移动，点击投弹键 / 空格向下投深水炸弹。
 * - 每关敌潜艇数量、弹药数量固定；敌潜艇被击沉后不再生成，弹药也不会补充。
 * - 在弹药耗尽前击沉该关全部敌潜艇即过关；弹药打完仍有敌潜艇存活则挑战失败。
 * - 敌潜艇巡游时周期性向上发射鱼雷，被击中 3 次挑战失败；命中敌潜艇得分。
 * - 关卡之间有一段明显的停顿提示，随后进入下一关（敌船更多、移动更快、弹药更多）。
 * - 所有运动元素都由红色版 + 蓝色版组成，持续做“分开 → 接近完全分开 → 融合”的循环，
 *   重叠区域由共用 fusionRenderer 绘制为纯黑。
 *
 * 融合节奏由 FusionMotion 的独立时钟推进，不读取玩法计时 / 敌人数量 / 关卡。
 */

/**
 * 融合参数标定：
 * - 精灵剪影左右撑满画布（战舰约 0.98 个元素宽，潜艇约 0.95，鱼雷约 0.94，水雷约 0.98）。
 * - maxOffsetRatio = 1.02：spread = 1 时两版合计偏移 1.02 个元素宽，超过所有剪影跨度，
 *   极限帧重叠区为 0 个黑像素。
 * - reverseAt = 0.92：实际最大 spread 只有 0.92，合计偏移 0.938 个元素宽，
 *   与战舰 0.98 的跨度只剩约 0.04 个元素宽的窄黑边，符合“接近完全分开再融合”。
 */
const FUSION_CONFIG: FusionMotionConfig = {
    cycleMs: 5200,
    maxOffsetRatio: 1.02,
    reverseAt: 0.92,
    holdFusedMs: 280,
    holdSpreadMs: 140,
    direction: 'red-left',
};

/** 固定起始相位，避免开局恰好完全融合；与玩法节奏无关 */
const FUSION_PHASE_OFFSET_MS = 1500;

const MAX_LIVES = 3;
const BOMB_COOLDOWN_MS = 430;
const INVULNERABLE_MS = 1500;
const GAME_OVER_DELAY_MS = 1100;
/** 关卡完成后的停顿：本关完成 → 即将进入下一关 */
const LEVEL_CLEAR_MS = 2200;
/** 弹尽失败提示停留时长 */
const LEVEL_FAIL_MS = 1600;
/** 全部关卡通关后停留，再交给父级结算 */
const GAME_WIN_MS = 2000;
/** 新关卡开局横幅 */
const LEVEL_BANNER_MS = 1500;

/**
 * 限弹闯关参数（儿童难度基线）：
 * 弹药数比该关敌船数多 2~5 发，留给儿童瞄准误差；敌船速度逐关 +15%。
 */
interface LevelConfig {
    enemies: number;
    ammo: number;
    speed: number;
}

const LEVELS: LevelConfig[] = [
    { enemies: 3, ammo: 5, speed: 1.0 },
    { enemies: 4, ammo: 7, speed: 1.15 },
    { enemies: 5, ammo: 8, speed: 1.3 },
    { enemies: 6, ammo: 10, speed: 1.45 },
    { enemies: 7, ammo: 12, speed: 1.6 },
];

const MAX_LEVEL = LEVELS.length;
const LANE_COUNT = 3;

type ControlKind = 'left' | 'right' | 'bomb';

interface ControlButton {
    x: number;
    y: number;
    r: number;
}

interface Layout {
    width: number;
    height: number;
    narrow: boolean;
    surfaceY: number;
    playerY: number;
    playerW: number;
    playerH: number;
    subW: number;
    subH: number;
    torpedoW: number;
    torpedoH: number;
    mineW: number;
    mineH: number;
    laneY: number[];
    playerMinX: number;
    playerMaxX: number;
    subMinX: number;
    subMaxX: number;
    playerSpeed: number;
    enemyBaseSpeed: number;
    controlR: number;
    leftBtn: ControlButton;
    rightBtn: ControlButton;
    bombBtn: ControlButton;
}

interface Enemy {
    id: number;
    lane: number;
    baseY: number;
    x: number;
    y: number;
    vx: number;
    phase: number;
    fireTimer: number;
    alive: boolean;
}

interface Bomb {
    id: number;
    x: number;
    y: number;
    vy: number;
}

interface Torpedo {
    id: number;
    x: number;
    y: number;
    vx: number;
    vy: number;
}

interface Explosion {
    x: number;
    y: number;
    life: number;
    duration: number;
    size: number;
}

interface FloatText {
    x: number;
    y: number;
    text: string;
    life: number;
    duration: number;
    color: string;
}

type GamePhase = 'play' | 'clear' | 'fail' | 'win' | 'over';
type GameOutcome = 'sunk' | 'fail' | 'win';

interface SubmarineState {
    motion: FusionMotion;
    playerX: number;
    lives: number;
    score: number;
    kills: number;
    level: number;
    ammo: number;
    combo: number;
    comboTimer: number;
    invulnerableMs: number;
    bombCooldown: number;
    hurtMs: number;
    hintMs: number;
    levelBannerMs: number;
    phaseTimer: number;
    elapsed: number;
    phase: GamePhase;
    outcome: GameOutcome;
    overMs: number;
    overSent: boolean;
    nextId: number;
    enemies: Enemy[];
    bombs: Bomb[];
    torpedoes: Torpedo[];
    explosions: Explosion[];
    floaters: FloatText[];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const randomBetween = (min: number, max: number) => min + Math.random() * (max - min);

const getLayout = (width: number, height: number): Layout => {
    const narrow = width < 640;
    const playerW = clamp(width * (narrow ? 0.27 : 0.175), 92, 258);
    const playerH = playerW * WARSHIP_ASPECT;
    const subW = playerW * (narrow ? 0.72 : 0.78);
    const subH = subW * SUBMARINE_ASPECT;
    const torpedoW = Math.max(32, subW * 0.32);
    const torpedoH = torpedoW * TORPEDO_ASPECT;
    const mineW = Math.max(30, playerW * 0.19);
    const mineH = mineW * MINE_ASPECT;

    const surfaceY = Math.max(126, height * 0.22);
    // 让舰体吃水线正好压在海面上
    const playerY = surfaceY - playerH * 0.27;

    const controlR = narrow ? 31 : 36;
    const bottomRowY = height - controlR - 16;
    const leftBtn = { x: controlR + 14, y: bottomRowY, r: controlR };
    const rightBtn = { x: width - controlR - 14, y: bottomRowY, r: controlR };
    const bombBtn = { x: width - controlR - 14, y: bottomRowY - controlR * 2 - 16, r: controlR };

    const laneTop = surfaceY + subH * 0.75 + (narrow ? 28 : 34);
    const laneBottom = bombBtn.y - controlR - subH * 0.5 - 12;
    const laneSpan = Math.max(40, laneBottom - laneTop);
    const laneY = [0.15, 0.50, 0.85].map((ratio) => laneTop + laneSpan * ratio);

    const pairRatio = FUSION_CONFIG.maxOffsetRatio;
    const playerHalf = playerW * (1 + pairRatio) / 2;
    const subHalf = subW * (1 + pairRatio) / 2;

    return {
        width,
        height,
        narrow,
        surfaceY,
        playerY,
        playerW,
        playerH,
        subW,
        subH,
        torpedoW,
        torpedoH,
        mineW,
        mineH,
        laneY,
        playerMinX: playerHalf + 8,
        playerMaxX: width - playerHalf - 8,
        subMinX: subHalf + 6,
        subMaxX: width - subHalf - 6,
        playerSpeed: clamp(width * 0.38, 175, 470),
        enemyBaseSpeed: Math.max(24, width * 0.042),
        controlR,
        leftBtn,
        rightBtn,
        bombBtn,
    };
};

const enemyFireInterval = (level: number): number => {
    // 儿童节奏：单艇首轮 9.0~10.3 秒，逐关缓慢缩短，最低仍有 6.8 秒以上
    const base = Math.max(5600, 9000 - (level - 1) * 550);
    return base + Math.random() * 1300;
};

/**
 * 生成一只敌潜艇。
 * 同一关的所有敌艇按序号均分横向空间，保证开局互不重叠；
 * 速度按关卡配置逐关提升，仍保留少量随机让巡游不呆板。
 */
const createEnemy = (
    id: number,
    lane: number,
    index: number,
    total: number,
    layout: Layout,
    speedFactor: number
): Enemy => {
    const span = Math.max(20, layout.subMaxX - layout.subMinX);
    const slot = total <= 1 ? 0.5 : index / (total - 1);
    const x = layout.subMinX + span * (0.1 + slot * 0.8);
    const speed = layout.enemyBaseSpeed * speedFactor * randomBetween(0.92, 1.08);
    return {
        id,
        lane,
        baseY: layout.laneY[lane],
        x: clamp(x, layout.subMinX, layout.subMaxX),
        y: layout.laneY[lane],
        vx: (index % 2 === 0 ? 1 : -1) * speed,
        phase: randomBetween(0, Math.PI * 2),
        fireTimer: randomBetween(2500, 4200),
        alive: true,
    };
};

/* -------------------------------------------------------------------------- */
/*                                  背景绘制                                  */
/* -------------------------------------------------------------------------- */

const drawBackground = (ctx: CanvasRenderingContext2D, layout: Layout): void => {
    const { width, height, surfaceY } = layout;

    const sky = ctx.createLinearGradient(0, 0, 0, surfaceY + 8);
    sky.addColorStop(0, '#FFEAF9');
    sky.addColorStop(0.42, '#FFC4EA');
    sky.addColorStop(0.78, '#FF8DD7');
    sky.addColorStop(1, '#FF6ECB');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, surfaceY + 10);

    // 天空柔光
    const sunX = width * 0.2;
    const sunY = surfaceY * 0.16;
    const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, Math.max(width, height) * 0.5);
    sun.addColorStop(0, 'rgba(255, 255, 255, 0.75)');
    sun.addColorStop(0.35, 'rgba(255, 228, 248, 0.35)');
    sun.addColorStop(1, 'rgba(255, 174, 226, 0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, width, surfaceY + 10);

    // 云朵
    const cloud = (cx: number, cy: number, scale: number, alpha: number) => {
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx - 26 * scale, cy + 4 * scale, 18 * scale, 0, Math.PI * 2);
        ctx.arc(cx, cy - 8 * scale, 24 * scale, 0, Math.PI * 2);
        ctx.arc(cx + 26 * scale, cy + 3 * scale, 19 * scale, 0, Math.PI * 2);
        ctx.roundRect(cx - 38 * scale, cy + 2 * scale, 76 * scale, 18 * scale, 9 * scale);
        ctx.fill();
        ctx.restore();
    };
    const cloudScale = Math.max(0.55, width / 1400);
    cloud(width * 0.16, surfaceY * 0.34, cloudScale, 0.5);
    cloud(width * 0.72, surfaceY * 0.2, cloudScale * 0.85, 0.38);
    cloud(width * 0.46, surfaceY * 0.11, cloudScale * 0.65, 0.28);

    // 海面以下的深粉 / 紫色水体
    const water = ctx.createLinearGradient(0, surfaceY, 0, height);
    water.addColorStop(0, '#D62F9B');
    water.addColorStop(0.2, '#B5177F');
    water.addColorStop(0.55, '#8A0F68');
    water.addColorStop(0.82, '#61094F');
    water.addColorStop(1, '#3F0638');
    ctx.fillStyle = water;
    ctx.fillRect(0, surfaceY, width, height - surfaceY);

    // 远处海岛的暗粉剪影（刻意不用纯黑，避免和融合黑混淆）
    ctx.fillStyle = 'rgba(110, 12, 88, 0.35)';
    const islandBase = surfaceY + 4;
    ctx.beginPath();
    ctx.moveTo(0, islandBase);
    ctx.quadraticCurveTo(width * 0.12, islandBase - 38, width * 0.22, islandBase + 2);
    ctx.quadraticCurveTo(width * 0.3, islandBase - 22, width * 0.38, islandBase + 4);
    ctx.lineTo(width * 0.38, islandBase + 30);
    ctx.lineTo(0, islandBase + 30);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(width * 0.62, islandBase + 4);
    ctx.quadraticCurveTo(width * 0.72, islandBase - 30, width * 0.82, islandBase + 2);
    ctx.quadraticCurveTo(width * 0.9, islandBase - 16, width, islandBase + 6);
    ctx.lineTo(width, islandBase + 30);
    ctx.lineTo(width * 0.62, islandBase + 30);
    ctx.closePath();
    ctx.fill();

    // 水下光束
    for (let i = 0; i < 4; i += 1) {
        const originX = width * (0.18 + i * 0.22);
        const spread = width * 0.055;
        const ray = ctx.createLinearGradient(0, surfaceY, 0, height * 0.92);
        ray.addColorStop(0, 'rgba(255, 224, 247, 0.20)');
        ray.addColorStop(0.6, 'rgba(255, 180, 232, 0.05)');
        ray.addColorStop(1, 'rgba(255, 160, 224, 0)');
        ctx.fillStyle = ray;
        ctx.beginPath();
        ctx.moveTo(originX - spread * 0.35, surfaceY);
        ctx.lineTo(originX + spread * 0.35, surfaceY);
        ctx.lineTo(originX + spread * 1.55, height);
        ctx.lineTo(originX + spread * 0.45, height);
        ctx.closePath();
        ctx.fill();
    }

    // 水下静态波纹
    ctx.strokeStyle = 'rgba(255, 196, 236, 0.10)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 6; i += 1) {
        const y = surfaceY + (height - surfaceY) * (0.18 + i * 0.135);
        ctx.beginPath();
        for (let x = 0; x <= width; x += 24) {
            const waveY = y + Math.sin(x * 0.018 + i * 1.6) * (6 + i);
            if (x === 0) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
        }
        ctx.stroke();
    }

    // 海底暗色岩礁
    ctx.fillStyle = 'rgba(48, 4, 42, 0.55)';
    for (let i = 0; i < 5; i += 1) {
        const x = width * (0.1 + i * 0.21);
        const r = Math.max(width, height) * 0.09;
        ctx.beginPath();
        ctx.ellipse(x, height + r * 0.15, r * 0.9, r * 0.5, 0, Math.PI, Math.PI * 2);
        ctx.fill();
    }

    // 底部暗角
    const vignette = ctx.createLinearGradient(0, height * 0.72, 0, height);
    vignette.addColorStop(0, 'rgba(55, 3, 48, 0)');
    vignette.addColorStop(1, 'rgba(42, 2, 38, 0.55)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, height * 0.72, width, height * 0.28);
};

const drawAnimatedWater = (
    ctx: CanvasRenderingContext2D,
    layout: Layout,
    elapsed: number
): void => {
    const { width, height, surfaceY } = layout;
    const t = elapsed / 1000;

    // 海面高光
    const lines = [
        { offset: 0, alpha: 0.62, amp: 5, speed: 1.4 },
        { offset: 7, alpha: 0.32, amp: 7, speed: 1.1 },
        { offset: 14, alpha: 0.18, amp: 9, speed: 0.8 },
    ];
    lines.forEach((line, index) => {
        ctx.save();
        ctx.strokeStyle = `rgba(255, 240, 252, ${line.alpha})`;
        ctx.lineWidth = index === 0 ? 3 : 2;
        ctx.beginPath();
        for (let x = -20; x <= width + 20; x += 14) {
            const y =
                surfaceY +
                line.offset +
                Math.sin(x * 0.028 + t * line.speed + index) * line.amp +
                Math.sin(x * 0.011 - t * 0.6) * 2;
            if (x === -20) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
    });

    // 气泡：从海底缓慢上浮
    for (let i = 0; i < 14; i += 1) {
        const seed = i * 37.7;
        const speed = 10 + (i % 5) * 3;
        const travel = height - surfaceY - 30;
        const y = height - 20 - ((t * speed + seed * 9) % travel);
        const x = width * (0.07 + ((i * 0.173) % 0.88)) + Math.sin(t * 1.2 + i) * 8;
        const r = 2 + (i % 4) * 1.4;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 226, 247, 0.16)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 240, 252, 0.13)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
    }
};

/* -------------------------------------------------------------------------- */
/*                                   HUD 绘制                                 */
/* -------------------------------------------------------------------------- */

const roundedRect = (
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

const drawHeart = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    filled: boolean
): void => {
    const s = size / 18;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy + 7 * s);
    ctx.bezierCurveTo(cx - 13 * s, cy - 4 * s, cx - 9 * s, cy - 13 * s, cx, cy - 6 * s);
    ctx.bezierCurveTo(cx + 9 * s, cy - 13 * s, cx + 13 * s, cy - 4 * s, cx, cy + 7 * s);
    if (filled) {
        ctx.fillStyle = '#D4177A';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.5;
        ctx.stroke();
    } else {
        ctx.strokeStyle = 'rgba(154, 24, 99, 0.38)';
        ctx.lineWidth = 2;
        ctx.stroke();
    }
    ctx.restore();
};

const drawHud = (ctx: CanvasRenderingContext2D, state: SubmarineState, layout: Layout): void => {
    const { narrow } = layout;
    const hudY = 78;

    // 生命值
    roundedRect(ctx, 10, hudY - 17, 78, 34, 17, 'rgba(255, 255, 255, 0.84)');
    for (let i = 0; i < MAX_LIVES; i += 1) {
        drawHeart(ctx, 28 + i * 22, hudY, 18, i < state.lives);
    }

    // 弹药 / 剩余敌船
    const enemiesLeft = state.enemies.filter((enemy) => enemy.alive).length;
    const ammoText = `弹药 ${state.ammo}　敌船 ${enemiesLeft}`;
    ctx.save();
    ctx.font = `bold ${narrow ? 11 : 13}px "Microsoft YaHei", sans-serif`;
    const ammoW = ctx.measureText(ammoText).width + (narrow ? 18 : 26);
    const ammoX = clamp(layout.width / 2 - ammoW / 2, 96, layout.width - ammoW - 96);
    const ammoLow = state.ammo <= 0;
    roundedRect(
        ctx,
        ammoX,
        hudY - 16,
        ammoW,
        32,
        16,
        ammoLow ? 'rgba(160, 24, 24, 0.78)' : 'rgba(72, 6, 52, 0.62)'
    );
    ctx.fillStyle = ammoLow ? '#FFE066' : 'rgba(255, 244, 252, 0.96)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ammoText, ammoX + ammoW / 2, hudY);
    ctx.restore();

    // 关卡
    const levelText = `第 ${state.level} 关`;
    ctx.save();
    ctx.font = `bold ${narrow ? 12 : 13}px "Microsoft YaHei", sans-serif`;
    const levelW = ctx.measureText(levelText).width + 24;
    roundedRect(ctx, layout.width - 10 - levelW, hudY - 16, levelW, 32, 16, 'rgba(72, 6, 52, 0.68)');
    ctx.fillStyle = 'rgba(255, 244, 252, 0.95)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(levelText, layout.width - 10 - levelW / 2, hudY);
    ctx.restore();

    // 操作提示（开局 8 秒内显示，首次投弹后隐藏）
    if (state.hintMs < 8000 && state.phase === 'play') {
        const hintY = layout.height - (narrow ? 164 : 150);
        const boxW = narrow ? 152 : 184;
        const alpha = state.hintMs > 6500 ? Math.max(0, (8000 - state.hintMs) / 1500) : 1;
        ctx.save();
        ctx.globalAlpha = alpha;
        roundedRect(
            ctx,
            layout.width / 2 - boxW / 2,
            hintY - 22,
            boxW,
            44,
            18,
            'rgba(58, 6, 44, 0.64)'
        );
        ctx.fillStyle = 'rgba(255, 244, 252, 0.96)';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `${narrow ? 11 : 12}px "Microsoft YaHei", sans-serif`;
        ctx.fillText('← → 移动战舰', layout.width / 2, hintY - 6);
        ctx.fillText('空格 / 投弹键 投弹', layout.width / 2, hintY + 12);
        ctx.restore();
    }
};

const drawChevron = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number,
    dir: 'left' | 'right'
): void => {
    ctx.save();
    ctx.strokeStyle = '#5A0B3F';
    ctx.lineWidth = size * 0.26;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    if (dir === 'left') {
        ctx.moveTo(cx + size * 0.18, cy - size * 0.34);
        ctx.lineTo(cx - size * 0.2, cy);
        ctx.lineTo(cx + size * 0.18, cy + size * 0.34);
    } else {
        ctx.moveTo(cx - size * 0.18, cy - size * 0.34);
        ctx.lineTo(cx + size * 0.2, cy);
        ctx.lineTo(cx - size * 0.18, cy + size * 0.34);
    }
    ctx.stroke();
    ctx.restore();
};

const drawMineGlyph = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    alpha: number
): void => {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#5A0B3F';
    // 尖刺
    for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const tipX = cx + Math.cos(angle) * radius * 1.22;
        const tipY = cy + Math.sin(angle) * radius * 1.22;
        const baseX = cx + Math.cos(angle) * radius * 0.82;
        const baseY = cy + Math.sin(angle) * radius * 0.82;
        const perpX = Math.cos(angle + Math.PI / 2) * radius * 0.12;
        const perpY = Math.sin(angle + Math.PI / 2) * radius * 0.12;
        ctx.beginPath();
        ctx.moveTo(baseX + perpX, baseY + perpY);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(baseX - perpX, baseY - perpY);
        ctx.closePath();
        ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.84, 0, Math.PI * 2);
    ctx.fill();

    // 阀门轮
    ctx.strokeStyle = 'rgba(255, 245, 253, 0.96)';
    ctx.lineWidth = radius * 0.16;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 0.4, 0, Math.PI * 2);
    ctx.moveTo(cx - radius * 0.52, cy);
    ctx.lineTo(cx + radius * 0.52, cy);
    ctx.moveTo(cx, cy - radius * 0.52);
    ctx.lineTo(cx, cy + radius * 0.52);
    ctx.stroke();
    ctx.restore();
};

const drawControls = (ctx: CanvasRenderingContext2D, layout: Layout, state: SubmarineState, pressed: { left: boolean; right: boolean }): void => {
    const buttons: Array<{ btn: ControlButton; kind: ControlKind; active: boolean }> = [
        { btn: layout.leftBtn, kind: 'left', active: pressed.left },
        { btn: layout.rightBtn, kind: 'right', active: pressed.right },
        { btn: layout.bombBtn, kind: 'bomb', active: false },
    ];

    buttons.forEach(({ btn, kind, active }) => {
        ctx.save();
        // 用一层半透明偏移圆代替 shadowBlur，减少每帧绘制开销
        ctx.fillStyle = 'rgba(70, 4, 50, 0.22)';
        ctx.beginPath();
        ctx.arc(btn.x, btn.y + 3, btn.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = active ? '#FFE2F3' : 'rgba(255, 251, 254, 0.96)';
        ctx.beginPath();
        ctx.arc(btn.x, btn.y, btn.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = active ? '#FF3FA8' : '#E21C8C';
        ctx.lineWidth = active ? 5 : 3;
        ctx.beginPath();
        ctx.arc(btn.x, btn.y, btn.r - 1, 0, Math.PI * 2);
        ctx.stroke();

        if (kind === 'left') drawChevron(ctx, btn.x, btn.y, btn.r * 0.9, 'left');
        if (kind === 'right') drawChevron(ctx, btn.x, btn.y, btn.r * 0.9, 'right');
        if (kind === 'bomb') {
            const ready = state.bombCooldown <= 0 && state.ammo > 0;
            drawMineGlyph(ctx, btn.x, btn.y, btn.r * 0.48, ready ? 1 : 0.3);
            if (!ready && state.ammo > 0) {
                const ratio = state.bombCooldown / BOMB_COOLDOWN_MS;
                ctx.strokeStyle = 'rgba(90, 11, 63, 0.45)';
                ctx.lineWidth = 5;
                ctx.beginPath();
                ctx.arc(btn.x, btn.y, btn.r - 5, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - ratio));
                ctx.stroke();
            }
            // 弹量角标
            ctx.save();
            ctx.font = `bold ${btn.r > 34 ? 12 : 11}px "Microsoft YaHei", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const badgeR = btn.r * 0.36;
            ctx.fillStyle = state.ammo > 0 ? '#E21C8C' : '#8B1A1A';
            ctx.beginPath();
            ctx.arc(btn.x + btn.r * 0.66, btn.y - btn.r * 0.66, badgeR, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(`${state.ammo}`, btn.x + btn.r * 0.66, btn.y - btn.r * 0.66 + 0.5);
            ctx.restore();
        }
        ctx.restore();
    });
};

/* -------------------------------------------------------------------------- */
/*                                   主组件                                   */
/* -------------------------------------------------------------------------- */

export const SubmarineBattleGame: React.FC<GameComponentProps> = ({
    width,
    height,
    isPlaying,
    onScore,
    onGameOver,
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const renderersRef = useRef<{
        warship: FusionPairRenderer;
        submarine: FusionPairRenderer;
        torpedo: FusionPairRenderer;
        mine: FusionPairRenderer;
    } | null>(null);
    const gameRef = useRef<SubmarineState | null>(null);
    const bgCacheRef = useRef<{ key: string; canvas: HTMLCanvasElement } | null>(null);
    const initializedRef = useRef(false);
    const sizeRef = useRef({ width: 0, height: 0 });
    const directionRef = useRef<'red-left' | 'blue-left'>('red-left');
    const inputRef = useRef({
        keyLeft: false,
        keyRight: false,
        pointerLeft: new Set<number>(),
        pointerRight: new Set<number>(),
    });

    const [assetsReady, setAssetsReady] = useState(false);
    const [started, setStarted] = useState(false);
    const [direction, setDirection] = useFusionDirection();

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

    useEffect(() => {
        const detailColors = { red: '#8C1414', blue: '#102A78' };
        renderersRef.current = {
            warship: new FusionPairRenderer(createWarshipSprite(), {
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                detailColors,
            }),
            submarine: new FusionPairRenderer(createSubmarineSprite(), {
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                detailColors,
            }),
            torpedo: new FusionPairRenderer(createTorpedoSprite(), {
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                detailColors,
            }),
            mine: new FusionPairRenderer(createMineSprite(), {
                maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                detailColors,
            }),
        };
        setAssetsReady(true);
    }, []);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas || width <= 0 || height <= 0) return;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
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

    /** 按关卡配置布置敌船与弹药（敌船固定数量、不重生） */
    const setupLevel = useCallback((state: SubmarineState, level: number, layout: Layout) => {
        const config = LEVELS[Math.min(level, MAX_LEVEL) - 1];
        state.level = level;
        state.ammo = config.ammo;
        state.enemies = Array.from({ length: config.enemies }, (_, index) =>
            createEnemy(state.nextId++, index % LANE_COUNT, index, config.enemies, layout, config.speed)
        );
        state.bombs = [];
        state.torpedoes = [];
        state.phase = 'play';
        state.phaseTimer = 0;
        state.levelBannerMs = LEVEL_BANNER_MS;
        state.bombCooldown = 0;
        state.invulnerableMs = Math.max(state.invulnerableMs, 600);
    }, []);

    const initGame = useCallback((layout: Layout) => {
        // 融合运动使用独立时钟 + 固定起始相位，与敌人巡游 / 鱼雷节奏完全无关
        const motion = new FusionMotion(FUSION_CONFIG, FUSION_PHASE_OFFSET_MS);
        const state: SubmarineState = {
            motion,
            playerX: layout.width / 2,
            lives: MAX_LIVES,
            score: 0,
            kills: 0,
            level: 1,
            ammo: 0,
            combo: 0,
            comboTimer: 0,
            invulnerableMs: 0,
            bombCooldown: 0,
            hurtMs: 0,
            hintMs: 0,
            levelBannerMs: 0,
            phaseTimer: 0,
            elapsed: 0,
            phase: 'play',
            outcome: 'sunk',
            overMs: 0,
            overSent: false,
            nextId: 10,
            enemies: [],
            bombs: [],
            torpedoes: [],
            explosions: [],
            floaters: [],
        };
        setupLevel(state, 1, layout);
        gameRef.current = state;
    }, [setupLevel]);

    const spawnTorpedo = useCallback((state: SubmarineState, enemy: Enemy, layout: Layout) => {
        if (state.torpedoes.length >= 8) return;
        // 儿童节奏：鱼雷整体放慢，留出足够反应时间
        const speed = Math.max(82, layout.height * 0.112);
        const noseY = enemy.y - layout.subH * 0.48 - layout.torpedoH * 0.42;
        state.torpedoes.push({
            id: state.nextId++,
            x: enemy.x,
            y: noseY,
            vx: clamp((state.playerX - enemy.x) * 0.16, -52, 52),
            vy: -speed,
        });
        enemy.fireTimer = enemyFireInterval(state.level);
    }, []);

    const spawnExplosion = useCallback((state: SubmarineState, x: number, y: number, size: number) => {
        state.explosions.push({
            x,
            y,
            life: 0,
            duration: 620,
            size,
        });
    }, []);

    const damagePlayer = useCallback((state: SubmarineState, layout: Layout) => {
        if (state.invulnerableMs > 0 || state.phase !== 'play') return;
        state.lives -= 1;
        state.invulnerableMs = INVULNERABLE_MS;
        state.hurtMs = 360;
        playSound('wrong');
        spawnExplosion(state, state.playerX, layout.playerY + layout.playerH * 0.16, layout.playerW * 0.55);
        state.floaters.push({
            x: state.playerX,
            y: layout.playerY + layout.playerH * 0.6,
            text: state.lives > 0 ? '小心鱼雷!' : '战舰被击沉',
            life: 0,
            duration: 1200,
            color: '#FFE066',
        });
        if (state.lives <= 0) {
            state.lives = 0;
            state.phase = 'over';
            state.outcome = 'sunk';
            state.overMs = 0;
            state.torpedoes = [];
        }
    }, [spawnExplosion]);

    const update = useCallback(
        (dt: number, layout: Layout) => {
            const state = gameRef.current;
            if (!state) return;
            state.elapsed += dt;
            state.motion.update(dt);
            if (state.hurtMs > 0) state.hurtMs = Math.max(0, state.hurtMs - dt);
            if (state.invulnerableMs > 0) state.invulnerableMs = Math.max(0, state.invulnerableMs - dt);
            if (state.bombCooldown > 0) state.bombCooldown = Math.max(0, state.bombCooldown - dt);
            if (state.hintMs < 8000) state.hintMs += dt;
            if (state.comboTimer > 0) state.comboTimer = Math.max(0, state.comboTimer - dt);

            if (state.levelBannerMs > 0) state.levelBannerMs = Math.max(0, state.levelBannerMs - dt);

            const tickEffects = () => {
                state.explosions.forEach((explosion) => {
                    explosion.life += dt;
                });
                state.explosions = state.explosions.filter((explosion) => explosion.life < explosion.duration);
                state.floaters.forEach((floater) => {
                    floater.life += dt;
                });
                state.floaters = state.floaters.filter((floater) => floater.life < floater.duration);
            };

            // 融合时钟继续独立推进；玩法在结算 / 关卡停顿阶段停止
            if (state.phase === 'over') {
                state.overMs += dt;
                tickEffects();
                if (state.overMs >= GAME_OVER_DELAY_MS && !state.overSent) {
                    state.overSent = true;
                    onGameOverRef.current();
                }
                return;
            }

            // 本关完成：明显停顿，让玩家看清“本关完成、即将进入下一关”
            if (state.phase === 'clear') {
                state.phaseTimer += dt;
                tickEffects();
                if (state.phaseTimer >= LEVEL_CLEAR_MS) {
                    if (state.level >= MAX_LEVEL) {
                        state.phase = 'win';
                        state.phaseTimer = 0;
                    } else {
                        setupLevel(state, state.level + 1, layout);
                    }
                }
                return;
            }

            // 弹药耗尽仍有敌船：提示失败后再交给父级结算
            if (state.phase === 'fail') {
                state.phaseTimer += dt;
                tickEffects();
                if (state.phaseTimer >= LEVEL_FAIL_MS) {
                    state.phase = 'over';
                    state.outcome = 'fail';
                    state.overMs = 0;
                }
                return;
            }

            if (state.phase === 'win') {
                state.phaseTimer += dt;
                tickEffects();
                if (state.phaseTimer >= GAME_WIN_MS) {
                    state.phase = 'over';
                    state.outcome = 'win';
                    state.overMs = GAME_OVER_DELAY_MS;
                }
                return;
            }

            // 玩家移动
            const input = inputRef.current;
            const movingLeft = input.keyLeft || input.pointerLeft.size > 0;
            const movingRight = input.keyRight || input.pointerRight.size > 0;
            const dir = (movingRight ? 1 : 0) - (movingLeft ? 1 : 0);
            if (dir !== 0) {
                state.playerX = clamp(
                    state.playerX + dir * layout.playerSpeed * dt / 1000,
                    layout.playerMinX,
                    layout.playerMaxX
                );
            }

            // 敌潜艇巡游 / 发射鱼雷（数量固定，被击沉后不再生成）
            state.enemies.forEach((enemy) => {
                if (!enemy.alive) return;

                enemy.x += enemy.vx * dt / 1000;
                if (enemy.x < layout.subMinX) {
                    enemy.x = layout.subMinX;
                    enemy.vx = Math.abs(enemy.vx);
                } else if (enemy.x > layout.subMaxX) {
                    enemy.x = layout.subMaxX;
                    enemy.vx = -Math.abs(enemy.vx);
                }
                enemy.y = enemy.baseY + Math.sin(state.elapsed * 0.0016 + enemy.phase) * layout.subH * 0.09;
                enemy.fireTimer -= dt;
                if (enemy.fireTimer <= 0) {
                    spawnTorpedo(state, enemy, layout);
                }
            });

            // 深水炸弹
            state.bombs.forEach((bomb) => {
                bomb.y += bomb.vy * dt / 1000;
            });

            for (let bi = state.bombs.length - 1; bi >= 0; bi -= 1) {
                const bomb = state.bombs[bi];
                let consumed = false;

                for (let ei = 0; ei < state.enemies.length; ei += 1) {
                    const enemy = state.enemies[ei];
                    if (!enemy.alive) continue;
                    const hitX = Math.abs(bomb.x - enemy.x) < layout.subW * 0.46 + layout.mineW * 0.18;
                    const hitY = Math.abs(bomb.y - enemy.y) < layout.subH * 0.50 + layout.mineW * 0.18;
                    if (hitX && hitY) {
                        consumed = true;
                        enemy.alive = false;
                        spawnExplosion(state, enemy.x, enemy.y, layout.subW * 0.62);
                        state.kills += 1;

                        state.combo = state.comboTimer > 0 ? state.combo + 1 : 1;
                        state.comboTimer = 2400;
                        const points = 10 + Math.min(8, (state.combo - 1) * 2);
                        state.score += points;
                        onScoreRef.current(points);
                        state.floaters.push({
                            x: enemy.x,
                            y: enemy.y - layout.subH * 0.4,
                            text: state.combo > 1 ? `命中 x${state.combo}  +${points}` : `命中! +${points}`,
                            life: 0,
                            duration: 900,
                            color: state.combo > 1 ? '#FFE066' : '#FFFFFF',
                        });
                        playSound('correct');
                        break;
                    }
                }

                if (consumed || bomb.y > layout.height - 12) {
                    state.bombs.splice(bi, 1);
                    if (!consumed) spawnExplosion(state, bomb.x, layout.height - 18, layout.mineW * 0.8);
                }
            }

            // 过关判定：本关敌船全部击沉
            if (state.enemies.length > 0 && state.enemies.every((enemy) => !enemy.alive)) {
                state.phase = 'clear';
                state.phaseTimer = 0;
                state.bombs = [];
                state.torpedoes = [];
                state.floaters.push({
                    x: layout.width / 2,
                    y: layout.surfaceY + 52,
                    text: `第 ${state.level} 关 完成!`,
                    life: 0,
                    duration: 1600,
                    color: '#8CF7FF',
                });
                tickEffects();
                return;
            }

            // 敌方鱼雷
            state.torpedoes.forEach((torpedo) => {
                torpedo.x += torpedo.vx * dt / 1000;
                torpedo.y += torpedo.vy * dt / 1000;
            });

            const hullTop = layout.playerY + layout.playerH * 0.10;
            const hullBottom = layout.playerY + layout.playerH * 0.46;
            for (let ti = state.torpedoes.length - 1; ti >= 0; ti -= 1) {
                const torpedo = state.torpedoes[ti];
                // 命尽时 damagePlayer 会清空鱼雷数组，避免同帧继续读到 undefined
                if (!torpedo) break;
                if (
                    torpedo.y - layout.torpedoH * 0.55 < 0 ||
                    torpedo.x < -layout.torpedoW ||
                    torpedo.x > layout.width + layout.torpedoW
                ) {
                    state.torpedoes.splice(ti, 1);
                    continue;
                }
                const top = torpedo.y - layout.torpedoH * 0.5;
                const bottom = torpedo.y + layout.torpedoH * 0.5;
                const overlapY = bottom > hullTop && top < hullBottom;
                const overlapX =
                    Math.abs(torpedo.x - state.playerX) < layout.playerW * 0.34 + layout.torpedoW * 0.18;
                if (overlapX && overlapY) {
                    state.torpedoes.splice(ti, 1);
                    damagePlayer(state, layout);
                    // 三条命用尽后立即停止处理剩余鱼雷，让结算流程正常推进
                    if (state.phase !== 'play') break;
                }
            }

            // 弹尽判定：弹药打完且没有在途炸弹，仍有敌船存活 → 本关失败
            if (state.phase === 'play' && state.ammo <= 0 && state.bombs.length === 0) {
                state.phase = 'fail';
                state.phaseTimer = 0;
                state.torpedoes = [];
                state.floaters.push({
                    x: layout.width / 2,
                    y: layout.surfaceY + 52,
                    text: '弹药耗尽',
                    life: 0,
                    duration: LEVEL_FAIL_MS,
                    color: '#FFE066',
                });
                playSound('wrong');
                tickEffects();
                return;
            }

            tickEffects();
        },
        [damagePlayer, setupLevel, spawnExplosion, spawnTorpedo]
    );

    const draw = useCallback(
        (layout: Layout) => {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            const state = gameRef.current;
            const renderers = renderersRef.current;
            if (!canvas || !ctx || !state || !renderers) return;

            const frameNow: FusionFrame = state.motion.frame;

            // 静态背景缓存
            const key = `${layout.width}x${layout.height}`;
            if (!bgCacheRef.current || bgCacheRef.current.key !== key) {
                const scale = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
                const layer = document.createElement('canvas');
                layer.width = Math.ceil(layout.width * scale);
                layer.height = Math.ceil(layout.height * scale);
                const layerCtx = layer.getContext('2d')!;
                layerCtx.scale(scale, scale);
                drawBackground(layerCtx, layout);
                bgCacheRef.current = { key, canvas: layer };
            }
            ctx.drawImage(bgCacheRef.current.canvas, 0, 0, layout.width, layout.height);
            drawAnimatedWater(ctx, layout, state.elapsed);

            // 投弹引导线
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 240, 252, 0.14)';
            ctx.lineWidth = 2;
            ctx.setLineDash([8, 10]);
            ctx.beginPath();
            ctx.moveTo(state.playerX, layout.playerY + layout.playerH * 0.48);
            ctx.lineTo(state.playerX, layout.height - 12);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();

            const drawPair = (
                renderer: FusionPairRenderer,
                x: number,
                y: number,
                elementWidth: number,
                alpha = 1
            ) => {
                renderer.draw(ctx, frameNow, x, y, {
                    width: elementWidth,
                    direction: directionRef.current,
                    alpha,
                    maxOffsetRatio: FUSION_CONFIG.maxOffsetRatio,
                });
            };

            // 敌潜艇与发射预警
            state.enemies.forEach((enemy) => {
                if (!enemy.alive) return;
                if (enemy.fireTimer < 420) {
                    ctx.save();
                    ctx.globalAlpha = 0.55 + Math.sin(state.elapsed * 0.02) * 0.25;
                    ctx.strokeStyle = 'rgba(255, 245, 253, 0.9)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(enemy.x, enemy.y - layout.subH * 0.52, layout.subH * 0.34, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.restore();
                }
                drawPair(renderers.submarine, enemy.x, enemy.y, layout.subW);
            });

            // 深水炸弹
            state.bombs.forEach((bomb) => {
                ctx.save();
                ctx.fillStyle = 'rgba(255, 232, 249, 0.25)';
                for (let i = 1; i <= 3; i += 1) {
                    ctx.beginPath();
                    ctx.arc(bomb.x, bomb.y - layout.mineH * (0.5 + i * 0.35), 2.5 + i, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
                drawPair(renderers.mine, bomb.x, bomb.y, layout.mineW);
            });

            // 敌方鱼雷
            state.torpedoes.forEach((torpedo) => {
                ctx.save();
                ctx.fillStyle = 'rgba(255, 226, 247, 0.22)';
                for (let i = 1; i <= 4; i += 1) {
                    ctx.beginPath();
                    ctx.arc(
                        torpedo.x,
                        torpedo.y + layout.torpedoH * (0.35 + i * 0.22),
                        2 + i * 0.6,
                        0,
                        Math.PI * 2
                    );
                    ctx.fill();
                }
                ctx.restore();
                drawPair(renderers.torpedo, torpedo.x, torpedo.y, layout.torpedoW);
            });

            // 我方战舰
            const blink =
                state.invulnerableMs > 0 && Math.floor(state.elapsed / 120) % 2 === 1 ? 0.55 : 1;
            drawPair(renderers.warship, state.playerX, layout.playerY, layout.playerW, blink);

            // 我方标识
            ctx.save();
            ctx.font = 'bold 10px "Microsoft YaHei", sans-serif';
            const tagW = 34;
            roundedRect(
                ctx,
                state.playerX - tagW / 2,
                layout.playerY + layout.playerH * 0.56,
                tagW,
                17,
                8,
                'rgba(72, 6, 52, 0.66)'
            );
            ctx.fillStyle = 'rgba(255, 244, 252, 0.95)';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText('我方', state.playerX, layout.playerY + layout.playerH * 0.56 + 9);
            ctx.restore();

            // 爆炸
            state.explosions.forEach((explosion) => {
                const p = explosion.life / explosion.duration;
                const alpha = Math.max(0, 1 - p);
                ctx.save();
                ctx.globalAlpha = alpha;
                ctx.strokeStyle = '#FFFFFF';
                ctx.lineWidth = 4 * (1 - p) + 1;
                ctx.beginPath();
                ctx.arc(explosion.x, explosion.y, explosion.size * (0.35 + p * 1.25), 0, Math.PI * 2);
                ctx.stroke();
                ctx.strokeStyle = '#FF74C8';
                ctx.lineWidth = 3 * (1 - p) + 1;
                ctx.beginPath();
                ctx.arc(explosion.x, explosion.y, explosion.size * (0.18 + p * 0.95), 0, Math.PI * 2);
                ctx.stroke();
                ctx.fillStyle = 'rgba(255, 240, 252, 0.8)';
                for (let i = 0; i < 6; i += 1) {
                    const angle = (i / 6) * Math.PI * 2 + p * 1.2;
                    const dist = explosion.size * (0.25 + p * 0.9);
                    ctx.beginPath();
                    ctx.arc(
                        explosion.x + Math.cos(angle) * dist,
                        explosion.y + Math.sin(angle) * dist,
                        3 * (1 - p),
                        0,
                        Math.PI * 2
                    );
                    ctx.fill();
                }
                ctx.restore();
            });

            // 漂浮文字
            state.floaters.forEach((floater) => {
                const p = floater.life / floater.duration;
                ctx.save();
                ctx.globalAlpha = Math.max(0, 1 - p * p);
                ctx.font = `bold ${layout.narrow ? 17 : 21}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 4;
                ctx.strokeStyle = 'rgba(54, 4, 42, 0.85)';
                ctx.strokeText(floater.text, floater.x, floater.y - p * 38);
                ctx.fillStyle = floater.color;
                ctx.fillText(floater.text, floater.x, floater.y - p * 38);
                ctx.restore();
            });

            drawHud(ctx, state, layout);
            drawControls(ctx, layout, state, {
                left: inputRef.current.keyLeft || inputRef.current.pointerLeft.size > 0,
                right: inputRef.current.keyRight || inputRef.current.pointerRight.size > 0,
            });

            // 新关卡开局横幅
            if (state.phase === 'play' && state.levelBannerMs > 0) {
                const remain = state.levelBannerMs / LEVEL_BANNER_MS;
                const alpha = remain > 0.8 ? (1 - remain) / 0.2 : Math.min(1, remain / 0.22);
                const config = LEVELS[Math.min(state.level, MAX_LEVEL) - 1];
                const centerY = layout.surfaceY + (layout.narrow ? 74 : 86);
                const cardW = layout.narrow ? 172 : 208;
                const cardH = layout.narrow ? 56 : 64;
                ctx.save();
                ctx.globalAlpha = clamp(alpha, 0, 1);
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                roundedRect(
                    ctx,
                    layout.width / 2 - cardW / 2,
                    centerY - cardH / 2,
                    cardW,
                    cardH,
                    18,
                    'rgba(72, 6, 52, 0.72)'
                );
                ctx.fillStyle = '#FFFFFF';
                ctx.font = `bold ${layout.narrow ? 19 : 22}px "Microsoft YaHei", sans-serif`;
                ctx.fillText(`第 ${state.level} 关`, layout.width / 2, centerY - 8);
                ctx.fillStyle = 'rgba(255, 226, 243, 0.92)';
                ctx.font = `${layout.narrow ? 11 : 12}px "Microsoft YaHei", sans-serif`;
                ctx.fillText(
                    `敌船 ${config.enemies} 艘 · 弹药 ${config.ammo} 发`,
                    layout.width / 2,
                    centerY + 14
                );
                ctx.restore();
            }

            // 关卡完成 / 弹尽失败 / 全部通关 的大字提示
            if (state.phase === 'clear' || state.phase === 'fail' || state.phase === 'win') {
                const cardW = Math.min(layout.width - 40, 380);
                const cardH = layout.narrow ? 150 : 164;
                const cardX = layout.width / 2 - cardW / 2;
                const cardY = layout.height * 0.34;
                ctx.save();
                ctx.fillStyle = 'rgba(40, 2, 32, 0.52)';
                ctx.fillRect(0, 0, layout.width, layout.height);

                roundedRect(ctx, cardX, cardY, cardW, cardH, 24, 'rgba(255, 246, 252, 0.97)');
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';

                let title = '';
                let subtitle = '';
                let titleColor = '#C2187A';
                if (state.phase === 'clear') {
                    title = `第 ${state.level} 关 完成！`;
                    subtitle =
                        state.level >= MAX_LEVEL
                            ? '全部敌船已击沉'
                            : `即将进入第 ${state.level + 1} 关`;
                    if (state.level >= MAX_LEVEL) titleColor = '#0E8A6A';
                } else if (state.phase === 'fail') {
                    title = '弹药耗尽';
                    subtitle = '挑战失败';
                    titleColor = '#B3202A';
                } else {
                    title = '全部通关！';
                    subtitle = `最终得分 ${state.score}`;
                    titleColor = '#0E8A6A';
                }

                ctx.fillStyle = titleColor;
                ctx.font = `bold ${layout.narrow ? 22 : 28}px "Microsoft YaHei", sans-serif`;
                ctx.fillText(title, layout.width / 2, cardY + cardH * 0.38);

                ctx.fillStyle = 'rgba(72, 14, 55, 0.72)';
                ctx.font = `${layout.narrow ? 12 : 14}px "Microsoft YaHei", sans-serif`;
                ctx.fillText(subtitle, layout.width / 2, cardY + cardH * 0.62);

                // 停顿进度条，让等待有明确预期
                const total =
                    state.phase === 'clear'
                        ? LEVEL_CLEAR_MS
                        : state.phase === 'win'
                          ? GAME_WIN_MS
                          : LEVEL_FAIL_MS;
                const ratio = clamp(state.phaseTimer / total, 0, 1);
                const barW = cardW - 72;
                const barY = cardY + cardH - 26;
                roundedRect(
                    ctx,
                    layout.width / 2 - barW / 2,
                    barY,
                    barW,
                    8,
                    4,
                    'rgba(148, 30, 106, 0.18)'
                );
                roundedRect(
                    ctx,
                    layout.width / 2 - barW / 2,
                    barY,
                    Math.max(6, barW * ratio),
                    8,
                    4,
                    titleColor
                );
                ctx.restore();
            }

            if (state.phase === 'over') {
                const text =
                    state.outcome === 'win'
                        ? '全部通关！'
                        : state.outcome === 'fail'
                          ? '弹药耗尽'
                          : '战舰被击沉';
                ctx.save();
                ctx.font = `bold ${layout.narrow ? 24 : 34}px "Microsoft YaHei", sans-serif`;
                ctx.textAlign = 'center';
                ctx.lineWidth = 5;
                ctx.strokeStyle = 'rgba(54, 4, 42, 0.85)';
                ctx.strokeText(text, layout.width / 2, layout.height * 0.42);
                ctx.fillStyle = state.outcome === 'win' ? '#8CF7FF' : '#FFE066';
                ctx.fillText(text, layout.width / 2, layout.height * 0.42);
                ctx.restore();
            }

            if (state.hurtMs > 0) {
                ctx.save();
                ctx.globalAlpha = 0.30 * (state.hurtMs / 360);
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, layout.width, layout.height);
                ctx.restore();
            }
        },
        []
    );

    // 首次进入 / 尺寸变化时重建；暂停恢复时保留现场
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

    // 方向选择阶段先画出粉色海面作为背景预览（不启动玩法）
    useEffect(() => {
        if (started || !assetsReady || width <= 0 || height <= 0) return;
        const layout = getLayout(width, height);
        initGame(layout);
        draw(layout);
    }, [started, assetsReady, width, height, initGame, draw]);

    const dropBomb = useCallback(() => {
        if (!isPlaying || !started) return;
        const state = gameRef.current;
        if (!state || state.phase !== 'play' || state.bombCooldown > 0 || state.ammo <= 0) return;
        const layout = getLayout(width, height);
        state.ammo -= 1;
        state.bombCooldown = BOMB_COOLDOWN_MS;
        state.hintMs = Math.max(state.hintMs, 8000);
        state.bombs.push({
            id: state.nextId++,
            x: state.playerX,
            y: layout.playerY + layout.playerH * 0.5 + layout.mineH * 0.2,
            vy: layout.height * 0.78,
        });
        playSound('shoot');
    }, [isPlaying, started, width, height]);

    useEffect(() => {
        if (!isPlaying || !started) return;
        const onKeyDown = (event: KeyboardEvent) => {
            const input = inputRef.current;
            if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
                input.keyLeft = true;
                event.preventDefault();
            } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
                input.keyRight = true;
                event.preventDefault();
            } else if (event.key === ' ' || event.key === 'Spacebar') {
                event.preventDefault();
                if (!event.repeat) dropBomb();
            }
        };
        const onKeyUp = (event: KeyboardEvent) => {
            const input = inputRef.current;
            if (event.key === 'ArrowLeft' || event.key === 'a' || event.key === 'A') {
                input.keyLeft = false;
            } else if (event.key === 'ArrowRight' || event.key === 'd' || event.key === 'D') {
                input.keyRight = false;
            }
        };
        const onBlur = () => {
            inputRef.current.keyLeft = false;
            inputRef.current.keyRight = false;
            inputRef.current.pointerLeft.clear();
            inputRef.current.pointerRight.clear();
        };
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        window.addEventListener('blur', onBlur);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
            window.removeEventListener('blur', onBlur);
            onBlur();
        };
    }, [isPlaying, started, dropBomb]);

    const hitControl = useCallback(
        (x: number, y: number): ControlKind | null => {
            const layout = getLayout(width, height);
            const buttons: Array<{ btn: ControlButton; kind: ControlKind }> = [
                { btn: layout.leftBtn, kind: 'left' },
                { btn: layout.rightBtn, kind: 'right' },
                { btn: layout.bombBtn, kind: 'bomb' },
            ];
            for (const item of buttons) {
                const dist = Math.hypot(x - item.btn.x, y - item.btn.y);
                if (dist <= item.btn.r) return item.kind;
            }
            return null;
        },
        [width, height]
    );

    const handlePointerDown = useCallback(
        (event: React.PointerEvent<HTMLCanvasElement>) => {
            if (!isPlaying || !started) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const x = event.clientX - rect.left;
            const y = event.clientY - rect.top;
            const control = hitControl(x, y);
            if (!control) return;
            event.preventDefault();
            if (control === 'bomb') {
                dropBomb();
                return;
            }
            const pointerId = event.pointerId;
            if (control === 'left') inputRef.current.pointerLeft.add(pointerId);
            else inputRef.current.pointerRight.add(pointerId);
            try {
                event.currentTarget.setPointerCapture(pointerId);
            } catch {
                // 某些浏览器在 pointerdown 中同步 capture 可能失败，不影响按住逻辑
            }
        },
        [isPlaying, started, hitControl, dropBomb]
    );

    const handlePointerUp = useCallback((event: React.PointerEvent<HTMLCanvasElement>) => {
        inputRef.current.pointerLeft.delete(event.pointerId);
        inputRef.current.pointerRight.delete(event.pointerId);
    }, []);

    // 手指滑出按钮、系统手势取消时兜底释放，避免一直朝一个方向移动
    useEffect(() => {
        const clearPointer = (event: PointerEvent) => {
            inputRef.current.pointerLeft.delete(event.pointerId);
            inputRef.current.pointerRight.delete(event.pointerId);
        };
        window.addEventListener('pointerup', clearPointer);
        window.addEventListener('pointercancel', clearPointer);
        return () => {
            window.removeEventListener('pointerup', clearPointer);
            window.removeEventListener('pointercancel', clearPointer);
        };
    }, []);

    return (
        <div className="relative w-full h-full">
            <canvas
                ref={canvasRef}
                onPointerDown={handlePointerDown}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                className="block w-full h-full touch-none"
            />
            {started && (
                <div className="absolute bottom-2 left-1/2 z-10 -translate-x-1/2">
                    <FusionDirectionToggle value={direction} onChange={setDirection} />
                </div>
            )}
            {!started && assetsReady && (
                <SubmarineDirectionStartOverlay
                    value={direction}
                    onChange={setDirection}
                    onStart={() => setStarted(true)}
                />
            )}
        </div>
    );
};
