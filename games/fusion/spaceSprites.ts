/**
 * 太空探密（g4-8）的太空元素精灵 —— 纯线条风
 *
 * 每个元素只用 Canvas 矢量“描边”绘制：轮廓与内部细节都是线条，线内区域完全透明。
 * 通用融合渲染模块（fusionRenderer.ts）把掩码着色成红版 / 蓝版，并只把两者的交集画成纯黑，
 * 因此：
 * - 分离时是红色线稿 + 蓝色线稿；
 * - 线条重叠处变黑；
 * - 完全融合时整幅是黑色线稿（而不是实心黑块）。
 *
 * 分离比例不再手写标定，而是在生成掩码后实测线条的横向跨度，
 * 再加一点空隙得到 maxOffsetRatio，保证 spread = 1 时红蓝线条零重叠。
 */

import type { FusionSpriteSource } from './fusionRenderer';

export type SpaceKind = 'satellite' | 'rocket' | 'planet' | 'astronaut' | 'ufo' | 'meteor';

export const SPACE_KINDS: SpaceKind[] = [
    'satellite',
    'rocket',
    'planet',
    'astronaut',
    'ufo',
    'meteor',
];

export const SPACE_LABELS: Record<SpaceKind, string> = {
    satellite: '人造卫星',
    rocket: '小火箭',
    planet: '土星',
    astronaut: '宇航员',
    ufo: '飞碟',
    meteor: '陨石',
};

/** 元素宽高比（方形画布） */
export const SPACE_ASPECT = 1;

const SPRITE_SIZE = 400;
/** 主体轮廓线宽（源画布像素） */
const MAIN_LINE = 13;
/** 内部细节线宽（舷窗、格栅、坑洞、尾迹等） */
const INNER_LINE = 9;
/** 完全分开时红蓝两版之间额外留出的空隙（占元素宽比例） */
const SEPARATION_GAP_RATIO = 0.06;
/** 选项卡线稿的线宽放大系数：小尺寸下仍要看得清 */
const PREVIEW_LINE_SCALE = 1.45;
/** 选项卡线稿颜色（深棕，配卡片琥珀底色） */
const PREVIEW_COLOR = '#4A2400';

/* ------------------------------------ 描边工具 ------------------------------------ */

const strokeRoundRect = (
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.stroke();
};

const strokeCircle = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    r: number,
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
};

const strokeEllipse = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rotation: number,
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rotation, 0, Math.PI * 2);
    ctx.stroke();
};

const strokeArc = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    start: number,
    end: number,
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, start, end);
    ctx.stroke();
};

const strokeLine = (
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
};

const strokePolygon = (
    ctx: CanvasRenderingContext2D,
    points: number[][],
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    points.forEach(([x, y], index) => {
        if (index === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.stroke();
};

const strokeCurve = (
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    cx: number,
    cy: number,
    x2: number,
    y2: number,
    lineWidth: number,
    color: string
): void => {
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
};

type Painter = (ctx: CanvasRenderingContext2D, color: string, lineScale: number) => void;

/* ------------------------------------- 人造卫星 ------------------------------------- */

const paintSatellite: Painter = (ctx, color, s) => {
    const main = MAIN_LINE * s;
    const inner = INNER_LINE * s;

    // 两侧太阳能板
    strokeRoundRect(ctx, 40, 158, 104, 84, 14, main, color);
    strokeRoundRect(ctx, 256, 158, 104, 84, 14, main, color);
    // 板面格栅
    [40, 256].forEach((x) => {
        strokeLine(ctx, x + 34.7, 164, x + 34.7, 236, inner, color);
        strokeLine(ctx, x + 69.3, 164, x + 69.3, 236, inner, color);
        strokeLine(ctx, x + 7, 200, x + 97, 200, inner, color);
    });
    // 连接杆
    strokeLine(ctx, 144, 200, 160, 200, inner, color);
    strokeLine(ctx, 240, 200, 256, 200, inner, color);
    // 中央舱体
    strokeRoundRect(ctx, 160, 148, 80, 104, 18, main, color);
    // 舷窗
    strokeCircle(ctx, 200, 182, 16, inner, color);
    // 顶部碟形天线
    strokeLine(ctx, 200, 148, 200, 116, inner, color);
    strokeEllipse(ctx, 200, 104, 34, 13, 0, inner, color);
    // 底部推进器
    strokePolygon(
        ctx,
        [
            [176, 252],
            [170, 284],
            [230, 284],
            [224, 252],
        ],
        inner,
        color
    );
};

/* -------------------------------------- 小火箭 -------------------------------------- */

const paintRocket: Painter = (ctx, color, s) => {
    const main = MAIN_LINE * s;
    const inner = INNER_LINE * s;

    // 箭头
    strokePolygon(
        ctx,
        [
            [200, 52],
            [240, 132],
            [160, 132],
        ],
        main,
        color
    );
    // 箭体
    strokeRoundRect(ctx, 162, 132, 76, 170, 18, main, color);
    // 舷窗与腰线
    strokeCircle(ctx, 200, 184, 20, inner, color);
    strokeLine(ctx, 166, 248, 234, 248, inner, color);
    // 尾翼
    strokePolygon(
        ctx,
        [
            [162, 236],
            [116, 326],
            [162, 292],
        ],
        inner,
        color
    );
    strokePolygon(
        ctx,
        [
            [238, 236],
            [284, 326],
            [238, 292],
        ],
        inner,
        color
    );
    // 喷口
    strokeRoundRect(ctx, 176, 302, 48, 22, 7, inner, color);
};

/* --------------------------------------- 土星 --------------------------------------- */

const paintPlanet: Painter = (ctx, color, s) => {
    const main = MAIN_LINE * s;
    const inner = INNER_LINE * s;

    // 星球与星环
    strokeCircle(ctx, 200, 202, 86, main, color);
    strokeEllipse(ctx, 200, 202, 156, 42, -0.15, main, color);
    // 表面条纹
    strokeCurve(ctx, 126, 178, 200, 198, 274, 178, inner, color);
    strokeCurve(ctx, 132, 232, 200, 252, 268, 232, inner, color);
    // 陨石坑
    strokeCircle(ctx, 238, 226, 15, inner, color);
};

/* -------------------------------------- 宇航员 -------------------------------------- */

const paintAstronaut: Painter = (ctx, color, s) => {
    const main = MAIN_LINE * s;
    const inner = INNER_LINE * s;

    // 头盔与面罩
    strokeCircle(ctx, 200, 120, 50, main, color);
    strokeRoundRect(ctx, 166, 94, 68, 46, 18, inner, color);
    // 躯干
    strokeRoundRect(ctx, 158, 166, 84, 110, 24, main, color);
    // 双臂
    strokeRoundRect(ctx, 126, 176, 32, 78, 16, main, color);
    strokeRoundRect(ctx, 242, 176, 32, 78, 16, main, color);
    // 双腿
    strokeRoundRect(ctx, 164, 272, 30, 74, 14, main, color);
    strokeRoundRect(ctx, 206, 272, 30, 74, 14, main, color);
    // 靴子
    strokeRoundRect(ctx, 154, 340, 48, 22, 9, inner, color);
    strokeRoundRect(ctx, 198, 340, 48, 22, 9, inner, color);
    // 胸前控制面板
    strokeRoundRect(ctx, 178, 196, 44, 26, 8, inner, color);
    strokeCircle(ctx, 190, 209, 4.5, inner * 0.9, color);
    strokeCircle(ctx, 210, 209, 4.5, inner * 0.9, color);
    // 腰带与头盔侧灯
    strokeLine(ctx, 162, 262, 238, 262, inner, color);
    strokeCircle(ctx, 247, 100, 7, inner, color);
};

/* --------------------------------------- 飞碟 --------------------------------------- */

const paintUfo: Painter = (ctx, color, s) => {
    const main = MAIN_LINE * s;
    const inner = INNER_LINE * s;

    // 驾驶舱圆顶（上半弧 + 底边）
    strokeArc(ctx, 200, 188, 72, 54, Math.PI, Math.PI * 2, main, color);
    strokeLine(ctx, 128, 188, 272, 188, inner, color);
    // 碟身
    strokeEllipse(ctx, 200, 228, 150, 40, 0, main, color);
    // 边缘灯
    [134, 178, 222, 266].forEach((x) => strokeCircle(ctx, x, 244, 9, inner, color));
    // 起落架
    strokeLine(ctx, 118, 254, 104, 284, inner, color);
    strokeLine(ctx, 282, 254, 296, 284, inner, color);
    strokeLine(ctx, 200, 264, 200, 292, inner, color);
    // 顶部天线
    strokeLine(ctx, 200, 134, 200, 96, inner, color);
    strokeCircle(ctx, 200, 88, 8, inner, color);
};

/* --------------------------------------- 陨石 --------------------------------------- */

const paintMeteor: Painter = (ctx, color, s) => {
    const main = MAIN_LINE * s;
    const inner = INNER_LINE * s;

    // 不规则石块
    strokePolygon(
        ctx,
        [
            [176, 172],
            [236, 154],
            [300, 164],
            [340, 208],
            [346, 268],
            [314, 320],
            [250, 344],
            [188, 328],
            [150, 286],
            [144, 228],
        ],
        main,
        color
    );
    // 表面坑洞
    strokeCircle(ctx, 246, 234, 26, inner, color);
    strokeCircle(ctx, 300, 286, 14, inner, color);
    strokeCircle(ctx, 196, 288, 11, inner, color);
    // 尾迹（三道逐渐变窄的楔形）
    strokePolygon(
        ctx,
        [
            [170, 190],
            [52, 92],
            [104, 200],
        ],
        inner,
        color
    );
    strokePolygon(
        ctx,
        [
            [152, 232],
            [30, 168],
            [148, 262],
        ],
        inner,
        color
    );
    strokePolygon(
        ctx,
        [
            [168, 292],
            [56, 330],
            [180, 316],
        ],
        inner,
        color
    );
};

const PAINTERS: Record<SpaceKind, Painter> = {
    satellite: paintSatellite,
    rocket: paintRocket,
    planet: paintPlanet,
    astronaut: paintAstronaut,
    ufo: paintUfo,
    meteor: paintMeteor,
};

/* ------------------------------------- 生成与测量 ------------------------------------- */

const createMask = (kind: SpaceKind): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    PAINTERS[kind](ctx, '#FFFFFF', 1);
    return canvas;
};

/** 实测线条在画布内的横向跨度（含线宽），作为分离比例的依据 */
const measureContentRatio = (canvas: HTMLCanvasElement): number => {
    const ctx = canvas.getContext('2d')!;
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let minX = canvas.width;
    let maxX = -1;
    for (let y = 0; y < canvas.height; y += 1) {
        const rowStart = y * canvas.width;
        for (let x = 0; x < canvas.width; x += 1) {
            if (data[(rowStart + x) * 4 + 3] > 8) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
            }
        }
    }
    if (maxX < minX) return 0.5;
    return (maxX - minX + 1) / canvas.width;
};

const createPreview = (kind: SpaceKind): string => {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_SIZE;
    canvas.height = SPRITE_SIZE;
    const ctx = canvas.getContext('2d')!;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    PAINTERS[kind](ctx, PREVIEW_COLOR, PREVIEW_LINE_SCALE);
    return canvas.toDataURL('image/png');
};

export interface SpaceAsset {
    /** 交给 FusionPairRenderer 的线条掩码（内部透明） */
    source: FusionSpriteSource;
    /** 该造型的分离比例：实测线条跨度 + 空隙，保证完全分开时零重叠 */
    offsetRatio: number;
    /** 选项卡里的同款线条图标 */
    preview: string;
}

const assetCache = new Map<SpaceKind, SpaceAsset>();

export const getSpaceAsset = (kind: SpaceKind): SpaceAsset => {
    const cached = assetCache.get(kind);
    if (cached) return cached;

    const body = createMask(kind);
    const asset: SpaceAsset = {
        source: { body },
        offsetRatio: measureContentRatio(body) + SEPARATION_GAP_RATIO,
        preview: createPreview(kind),
    };
    assetCache.set(kind, asset);
    return asset;
};
