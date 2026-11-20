/**
 * 迎击海盗（g4-9）专用轻量红蓝融合渲染器
 *
 * 为什么需要这个独立文件：
 * 通用 `fusionRenderer.ts` 为了兼容所有融合游戏，每次重建都要在「精灵源分辨率」上做
 * 约 10 次全画布合成，并且缓存键包含元素宽度。本游戏同屏有 3 艘宽度不同的海盗船，
 * 加上棕榈树、炮座、炮管、准星和链条小球，实测每帧仅船只就需要 40ms，
 * 软件渲染环境下只有 12~18 FPS。
 *
 * 本渲染器在不修改通用文件的前提下，为本游戏提供等价但轻得多的实现：
 * 1. 红版整层（主体 + 深红细节）与蓝版整层（主体 + 深蓝细节）构造时各烘焙一次；
 * 2. 每帧直接把两张整层画到主画布（不再维护带留白的「成对画布」，省掉约一半空像素）；
 * 3. 重叠纯黑只用一个与元素同大的黑色主体遮罩求交（两次遮罩 + 一次裁切），
 *    且求交结果按「方位 + 分离档位」缓存，同一帧同尺寸元素只算一次；
 * 4. 完全融合时直接画一整块黑色主体（1 次绘制）；
 * 5. 烘焙分辨率取「元素最大显示宽度 × min(2, dpr)」，而不是源图 320 宽。
 *
 * 重叠区仍是纯黑：黑色主体交集盖在红蓝上层，覆盖全部红/蓝像素；
 * 细节都在主体内部，因此不会破坏「重叠 = 纯黑」这条约定。
 *
 * 运动学完全复用 `fusionMotion`（`FusionFrame` + `getFusionPairOffsets`），
 * `draw()` 的参数与 `FusionPairRenderer.draw()` 保持兼容，可直接替换。
 */

import type { FusionDirection, FusionFrame } from './fusionMotion';
import { getFusionPairOffsets } from './fusionMotion';
import type { FusionSpriteSource } from './fusionRenderer';

/** 与通用渲染器一致的配色，保证同一模块内观感统一 */
const BODY_RED = '#FF2A2A';
const BODY_BLUE = '#2C6BFF';
/** 细节取主体色压暗 0.5，与通用渲染器的 DETAIL_DARKEN_FACTOR 等价 */
const DETAIL_RED = '#801515';
const DETAIL_BLUE = '#163680';
/** 分离档位：与通用渲染器的 round(spread * 500) 一致，位移步进 < 0.2px */
const SPREAD_STEPS = 500;

export interface PirateFusionRendererOptions {
    /** 与 FusionMotionConfig.maxOffsetRatio 保持一致 */
    maxOffsetRatio?: number;
    /**
     * 烘焙基准宽度（设备像素）：建议取该元素的最大显示宽度 × min(2, devicePixelRatio)。
     * 实际绘制时会统一缩放到调用方传入的 width。
     */
    bakeWidth: number;
}

export interface PirateFusionDrawOptions {
    /** 元素在屏幕上的主体宽度（CSS px） */
    width: number;
    direction: FusionDirection;
    alpha?: number;
    rotation?: number;
    /** 与 FusionMotionConfig.maxOffsetRatio 保持一致；缺省用构造时的值 */
    maxOffsetRatio?: number;
}

const getSourceSize = (source: CanvasImageSource): { width: number; height: number } => {
    const anySource = source as any;
    if (typeof anySource.naturalWidth === 'number' && anySource.naturalWidth > 0) {
        return { width: anySource.naturalWidth, height: anySource.naturalHeight };
    }
    return { width: anySource.width, height: anySource.height };
};

const makeCanvas = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(width));
    canvas.height = Math.max(1, Math.ceil(height));
    return canvas;
};

export class PirateFusionRenderer {
    /** 烘焙宽度 / 高度（设备像素） */
    readonly bakeW: number;
    readonly bakeH: number;
    private readonly maxOffsetRatio: number;

    private readonly redLayer: HTMLCanvasElement;
    private readonly blueLayer: HTMLCanvasElement;
    private readonly blackBody: HTMLCanvasElement;

    /** 主体交集（重叠纯黑）缓存 */
    private readonly overlapCanvas: HTMLCanvasElement;
    private readonly overlapCtx: CanvasRenderingContext2D;
    private overlapKey = '';
    /** 本次缓存对应的位移（烘焙坐标系），用于判断是否真的需要求交 */
    private overlapDx = 0;
    /** 交集在烘焙坐标系里的列区间；null 表示两版完全不重叠 */
    private overlapRange: { x0: number; x1: number } | null = null;

    constructor(source: FusionSpriteSource, options: PirateFusionRendererOptions) {
        const size = getSourceSize(source.body);
        this.bakeW = Math.max(8, Math.round(options.bakeWidth));
        this.bakeH = Math.max(
            8,
            Math.round(size.height * (this.bakeW / Math.max(1, size.width)))
        );
        this.maxOffsetRatio = Math.max(0.01, options.maxOffsetRatio ?? 0.13);

        const tint = (mask: CanvasImageSource, color: string) => {
            const canvas = makeCanvas(this.bakeW, this.bakeH);
            const ctx = canvas.getContext('2d')!;
            ctx.drawImage(mask, 0, 0, this.bakeW, this.bakeH);
            ctx.globalCompositeOperation = 'source-in';
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, this.bakeW, this.bakeH);
            ctx.globalCompositeOperation = 'source-over';
            return canvas;
        };

        // 整层烘焙：主体 + 细节一次画好，每帧不再做细节剔除运算
        this.redLayer = this.buildLayer(source, tint, BODY_RED, DETAIL_RED);
        this.blueLayer = this.buildLayer(source, tint, BODY_BLUE, DETAIL_BLUE);
        this.blackBody = tint(source.body, '#000000');

        this.overlapCanvas = makeCanvas(this.bakeW, this.bakeH);
        this.overlapCtx = this.overlapCanvas.getContext('2d')!;
    }

    private buildLayer(
        source: FusionSpriteSource,
        tint: (mask: CanvasImageSource, color: string) => HTMLCanvasElement,
        bodyColor: string,
        detailColor: string
    ): HTMLCanvasElement {
        const canvas = makeCanvas(this.bakeW, this.bakeH);
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(tint(source.body, bodyColor), 0, 0);
        if (source.detail) {
            ctx.drawImage(tint(source.detail, detailColor), 0, 0);
        }
        return canvas;
    }

    /**
     * 绘制一组红蓝元素。
     * @param x 元素中心 x（屏幕坐标，CSS px）
     * @param y 元素中心 y（屏幕坐标，CSS px）
     */
    draw(
        ctx: CanvasRenderingContext2D,
        frame: FusionFrame,
        x: number,
        y: number,
        options: PirateFusionDrawOptions
    ): void {
        const ratio = options.maxOffsetRatio ?? this.maxOffsetRatio;
        const width = options.width;
        const height = this.bakeH * (width / this.bakeW);

        ctx.save();
        ctx.globalAlpha = options.alpha ?? 1;
        ctx.translate(x, y);
        if (options.rotation) ctx.rotate(options.rotation);

        const halfW = width / 2;
        const halfH = height / 2;

        // 完全融合：两版重叠成纯黑，直接画一次黑色主体即可
        if (frame.spread <= 0.0005) {
            ctx.drawImage(this.blackBody, -halfW, -halfH, width, height);
            ctx.restore();
            return;
        }

        const offsets = getFusionPairOffsets(frame, width, {
            maxOffsetRatio: ratio,
            direction: options.direction,
        });

        // 红版与蓝版整层（各含细节），蓝版后画，与通用渲染器的顺序一致
        ctx.drawImage(this.redLayer, offsets.red - halfW, -halfH, width, height);
        ctx.drawImage(this.blueLayer, offsets.blue - halfW, -halfH, width, height);

        // 重叠区纯黑：主体交集，按方位 + 分离档位缓存（位移与元素宽度无关，可跨尺寸复用）
        const key = `${options.direction}|${Math.round(frame.spread * SPREAD_STEPS)}`;
        if (key !== this.overlapKey) {
            this.overlapKey = key;
            this.overlapDx = (offsets.blue - offsets.red) * (this.bakeW / width);
            const dx = this.overlapDx;
            // 交集只可能落在两版主体的重叠列区间内，按区间裁剪可省掉一半以上像素
            if (Math.abs(dx) < this.bakeW) {
                const x0 = Math.max(0, dx);
                const x1 = Math.min(this.bakeW, this.bakeW + dx);
                this.overlapRange = { x0, x1 };
                const w = x1 - x0;
                const s = this.overlapCtx;
                s.globalCompositeOperation = 'source-over';
                s.clearRect(x0, 0, w, this.bakeH);
                s.drawImage(this.blackBody, x0, 0, w, this.bakeH, x0, 0, w, this.bakeH);
                s.globalCompositeOperation = 'destination-in';
                s.drawImage(this.blackBody, x0 - dx, 0, w, this.bakeH, x0, 0, w, this.bakeH);
                s.globalCompositeOperation = 'source-over';
            } else {
                this.overlapRange = null;
            }
        }
        if (this.overlapRange) {
            const { x0, x1 } = this.overlapRange;
            const w = x1 - x0;
            const scale = width / this.bakeW;
            ctx.drawImage(
                this.overlapCanvas,
                x0,
                0,
                w,
                this.bakeH,
                offsets.red - halfW + x0 * scale,
                -halfH,
                w * scale,
                height
            );
        }

        ctx.restore();
    }
}
