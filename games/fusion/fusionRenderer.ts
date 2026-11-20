/**
 * 融合视通用 Canvas 渲染入口
 *
 * 输入两张白色掩码（主体 + 可选内部细节），运行时着色成红色版与蓝色版：
 * - 红色版与蓝色版分别绘制在元素中心两侧；
 * - 两者的重叠区域用独立的交集图层绘制为纯黑，避免 multiply 产生深紫/深红。
 *
 * 所有临时画布都在实例内复用，不会每帧新建，适用于多元素同屏。
 */

import type { FusionDirection, FusionFrame } from './fusionMotion';
import { getFusionPairOffsets } from './fusionMotion';

export interface FusionSpriteSource {
    /** 白色不透明主体，其余区域透明 */
    body: CanvasImageSource;
    /** 白色不透明内部细节（眼睛、花纹等），可选 */
    detail?: CanvasImageSource | null;
    /** 可选的高亮细节（眼睛/鼻子/嘴），开启 highlightDetails 时以纯白画在最上层 */
    highlight?: CanvasImageSource | null;
    /**
     * 可选：整只元素的填充轮廓（与 body 同尺寸）。
     * 提供后，两版轮廓重叠区域内的线条（红 ∪ 蓝）实时变成纯黑，
     * 黑色面积随两版靠近而增加；未提供时退回“线条交集才变黑”的旧行为。
     */
    silhouette?: CanvasImageSource | null;
}

export interface FusionDrawOptions {
    /** 元素在屏幕上的主体宽度（px） */
    width: number;
    direction: FusionDirection;
    alpha?: number;
    rotation?: number;
    /** 水平翻转，用于让元素左右朝向不同 */
    flip?: boolean;
    /** 最大分离距离占元素宽度的比例，应与 FusionMotionConfig.maxOffsetRatio 保持一致 */
    maxOffsetRatio?: number;
}

export interface FusionRendererOptions {
    /** 预设的最大分离比例：画布留白按它计算，draw 时也作为默认值 */
    maxOffsetRatio?: number;
    /**
     * 可选：分离状态下细节层（眼睛/鼻子/嘴/胡须/花纹）的着色。
     * 缺省时自动取主体色的深色版本，保证红蓝错开时五官仍可辨认；
     * 只在构造时烘焙一次，不影响 draw 的调用方式。
     */
    detailColors?: { red?: string; blue?: string };
    /**
     * 可选：把 sprite.highlight 以纯白盖在主体（含纯黑交集）之上，
     * 用于“完全融合成全黑时仍能看清五官”。默认 false = 现有行为不变。
     * 仅当 sprite 提供了 highlight 时才生效。
     */
    highlightDetails?: boolean;
}

const DEFAULT_RED = '#FF2A2A';
const DEFAULT_BLUE = '#2C6BFF';
/** 细节默认取主体色的这个倍率，既保证可见又不会比主体更亮 */
const DETAIL_DARKEN_FACTOR = 0.5;
/** 未显式指定时的最大分离比例，与 DEFAULT_FUSION_CONFIG 保持一致 */
const DEFAULT_MAX_OFFSET_RATIO = 0.13;
/** 两侧额外留白比例，避免极限分离时边缘被裁切 */
const PAD_MARGIN_RATIO = 0.03;

/** 把 #RRGGBB 按倍率压暗，用于生成默认的细节色 */
const darkenHex = (hex: string, factor: number): string => {
    const matched = /^#([0-9a-f]{6})$/i.exec(hex);
    if (!matched) return hex;
    const value = parseInt(matched[1], 16);
    const channel = (shift: number) =>
        Math.min(255, Math.round(((value >> shift) & 0xff) * factor))
            .toString(16)
            .padStart(2, '0');
    return `#${channel(16)}${channel(8)}${channel(0)}`;
};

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

const tintMask = (
    source: CanvasImageSource,
    width: number,
    height: number,
    color: string
): HTMLCanvasElement => {
    const canvas = makeCanvas(width, height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(source, 0, 0, width, height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
};



export class FusionPairRenderer {
    private readonly srcW: number;
    private readonly srcH: number;
    private readonly pad: number;
    private readonly maxOffsetRatio: number;
    /** 成对画布的缓存键：同帧内多只元素复用同一张结果 */
    private cacheKey = '';
    private readonly pairCanvas: HTMLCanvasElement;
    private readonly pairCtx: CanvasRenderingContext2D;
    private readonly scratchCanvas: HTMLCanvasElement;
    private readonly scratchCtx: CanvasRenderingContext2D;

    private readonly redBody: HTMLCanvasElement;
    private readonly blueBody: HTMLCanvasElement;
    private readonly blackBody: HTMLCanvasElement;
    private readonly redDetail: HTMLCanvasElement | null;
    private readonly blueDetail: HTMLCanvasElement | null;
    private readonly blackDetail: HTMLCanvasElement | null;
    private readonly whiteHighlight: HTMLCanvasElement | null;
    private readonly highlightDetails: boolean;
    /** 填充轮廓（黑），非空时启用“轮廓重叠区域内线条实时变黑” */
    private readonly blackSil: HTMLCanvasElement | null;
    /** 两版线条并集，用于把黑色限制在真实存在的描边上 */
    private readonly unionCanvas: HTMLCanvasElement;
    private readonly unionCtx: CanvasRenderingContext2D;

    constructor(source: FusionSpriteSource, options: FusionRendererOptions = {}) {
        const size = getSourceSize(source.body);
        this.srcW = size.width;
        this.srcH = size.height;
        this.maxOffsetRatio = Math.max(0.01, options.maxOffsetRatio ?? DEFAULT_MAX_OFFSET_RATIO);
        // 两版最远时各偏移 maxOffsetRatio/2 个元素宽度，留白必须容下这个位移；
        // 例如 maxOffsetRatio = 0.95 时每侧偏移 0.475 个元素宽，pad 需约 0.505 个元素宽。
        this.pad = Math.ceil(this.srcW * (this.maxOffsetRatio / 2 + PAD_MARGIN_RATIO)) + 2;

        this.pairCanvas = makeCanvas(this.srcW + this.pad * 2, this.srcH);
        this.pairCtx = this.pairCanvas.getContext('2d')!;
        this.scratchCanvas = makeCanvas(this.srcW + this.pad * 2, this.srcH);
        this.scratchCtx = this.scratchCanvas.getContext('2d')!;
        this.unionCanvas = makeCanvas(this.srcW + this.pad * 2, this.srcH);
        this.unionCtx = this.unionCanvas.getContext('2d')!;

        this.redBody = tintMask(source.body, this.srcW, this.srcH, DEFAULT_RED);
        this.blueBody = tintMask(source.body, this.srcW, this.srcH, DEFAULT_BLUE);
        this.blackBody = tintMask(source.body, this.srcW, this.srcH, '#000000');
        this.blackSil = source.silhouette
            ? tintMask(source.silhouette, this.srcW, this.srcH, '#000000')
            : null;

        if (source.detail) {
            const redDetailColor = options.detailColors?.red ?? darkenHex(DEFAULT_RED, DETAIL_DARKEN_FACTOR);
            const blueDetailColor =
                options.detailColors?.blue ?? darkenHex(DEFAULT_BLUE, DETAIL_DARKEN_FACTOR);
            this.redDetail = tintMask(source.detail, this.srcW, this.srcH, redDetailColor);
            this.blueDetail = tintMask(source.detail, this.srcW, this.srcH, blueDetailColor);
            this.blackDetail = tintMask(source.detail, this.srcW, this.srcH, '#000000');
        } else {
            this.redDetail = null;
            this.blueDetail = null;
            this.blackDetail = null;
        }

        this.highlightDetails = options.highlightDetails === true;
        this.whiteHighlight =
            this.highlightDetails && source.highlight
                ? tintMask(source.highlight, this.srcW, this.srcH, '#FFFFFF')
                : null;
    }

    /**
     * 绘制一组红蓝元素。
     * @param x 元素中心 x（屏幕坐标）
     * @param y 元素中心 y（屏幕坐标）
     */
    draw(
        ctx: CanvasRenderingContext2D,
        frame: FusionFrame,
        x: number,
        y: number,
        options: FusionDrawOptions
    ): void {
        const ratio = options.maxOffsetRatio ?? this.maxOffsetRatio;
        // 同一帧里多只元素的红蓝组合完全相同，只重建一次，其余直接复用成品画布
        const key = `${options.direction}|${options.width}|${ratio}|${Math.round(frame.spread * 500)}`;
        if (key !== this.cacheKey) {
            this.buildPair(frame, options.width, ratio, options.direction);
            this.cacheKey = key;
        }

        const scale = options.width / this.srcW;

        // 输出到主画布
        const drawW = this.pairCanvas.width * scale;
        const drawH = this.pairCanvas.height * scale;
        const offX = (this.pad + this.srcW / 2) * scale;
        const offY = (this.srcH / 2) * scale;

        ctx.save();
        ctx.globalAlpha = options.alpha ?? 1;
        ctx.translate(x, y);
        if (options.rotation) ctx.rotate(options.rotation);
        if (options.flip) ctx.scale(-1, 1);
        ctx.drawImage(this.pairCanvas, -offX, -offY, drawW, drawH);
        ctx.restore();
    }

    /** 重建“红 + 蓝 + 交集纯黑”的成对画布 */
    private buildPair(
        frame: FusionFrame,
        elementWidth: number,
        ratio: number,
        direction: FusionDirection
    ): void {
        const scale = elementWidth / this.srcW;
        const offsets = getFusionPairOffsets(frame, elementWidth, {
            maxOffsetRatio: ratio,
            direction,
        });
        // 偏移量从屏幕像素换算回源画布像素，最终统一缩放输出
        const srcOffsetRed = offsets.red / scale;
        const srcOffsetBlue = offsets.blue / scale;

        const localCenterX = this.pad + this.srcW / 2;
        const redX = localCenterX + srcOffsetRed - this.srcW / 2;
        const blueX = localCenterX + srcOffsetBlue - this.srcW / 2;

        const pair = this.pairCtx;
        pair.clearRect(0, 0, this.pairCanvas.width, this.pairCanvas.height);

        // 1. 红色主体
        pair.globalCompositeOperation = 'source-over';
        pair.drawImage(this.redBody, redX, 0);

        // 2. 蓝色主体
        pair.globalCompositeOperation = 'multiply';
        pair.drawImage(this.blueBody, blueX, 0);

        // 3. 重叠区强制纯黑：
        //    有填充轮廓时，两版轮廓重叠区域内的所有线条（红 ∪ 蓝）立即变黑，
        //    黑像素随 spread 减小而单调增加；没有轮廓时退回旧的“线条交集”语义。
        pair.globalCompositeOperation = 'source-over';
        if (this.blackSil) {
            this.drawOverlapInk(pair, this.blackSil, redX, blueX);
        } else {
            this.drawIntersection(pair, this.blackBody, redX, blueX);
        }

        // 4. 内部细节：
        //    各自版本的细节先按“自己的色”绘制，但要把“对方主体覆盖的区域”挖掉，
        //    这样重叠区不会残留红/蓝细节，保证“重叠区 = 纯黑”这条约定不被破坏；
        //    最后再叠一层细节交集（纯黑），完全融合时整只元素依旧是黑色。
        if (this.redDetail && this.blueDetail && this.blackDetail) {
            pair.globalCompositeOperation = 'source-over';
            // 完全融合时整只元素已被纯黑覆盖，彩色细节没有意义，跳过以省一次重建
            if (frame.spread > 0.0001) {
                this.drawDetailOutside(pair, this.redDetail, redX, this.blueBody, blueX);
                this.drawDetailOutside(pair, this.blueDetail, blueX, this.redBody, redX);
            }
            this.drawIntersection(pair, this.blackDetail, redX, blueX);
        }

        // 5. 高亮细节（纯白，画在主体与纯黑交集之上）：
        //    主体轮廓重叠处仍然是黑，只有眼睛/鼻子/嘴这一小块变成白色，
        //    所以完全融合时呈现“黑猫 + 白眼睛”。
        if (this.whiteHighlight) {
            pair.globalCompositeOperation = 'source-over';
            pair.drawImage(this.whiteHighlight, redX, 0);
            pair.drawImage(this.whiteHighlight, blueX, 0);
        }

        pair.globalCompositeOperation = 'source-over';
    }

    /**
     * 绘制“只属于自己这一版”的细节：细节图层减去对方主体的覆盖区域。
     * 这样分离时这一版的五官可见，重合处仍然交给交集纯黑处理。
     * 中间运算限制在源图尺寸内（而不是整张成对画布），减少每帧的像素填充量。
     */
    private drawDetailOutside(
        target: CanvasRenderingContext2D,
        detailMask: HTMLCanvasElement,
        detailX: number,
        otherBody: HTMLCanvasElement,
        otherX: number
    ): void {
        const s = this.scratchCtx;
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, this.srcW, this.srcH);
        s.drawImage(detailMask, 0, 0);
        s.globalCompositeOperation = 'destination-out';
        s.drawImage(otherBody, otherX - detailX, 0);
        s.globalCompositeOperation = 'source-over';
        target.drawImage(
            this.scratchCanvas,
            0,
            0,
            this.srcW,
            this.srcH,
            detailX,
            0,
            this.srcW,
            this.srcH
        );
    }

    /**
     * 绘制“落在两版轮廓重叠区域内的线条”（纯黑）：
     * 黑色 = (红版线条 ∪ 蓝版线条) ∩ (红版轮廓 ∩ 蓝版轮廓)。
     * 这样即使线条很细、两版描边没有逐像素重合，只要两只狗的身体已经重叠，
     * 该区域里的线条就会立刻变黑，且黑色面积随重叠增大而单调增加。
     */
    private drawOverlapInk(
        target: CanvasRenderingContext2D,
        blackSil: HTMLCanvasElement,
        redX: number,
        blueX: number
    ): void {
        // 线条并集：红版与蓝版的全部描边
        const u = this.unionCtx;
        u.globalCompositeOperation = 'source-over';
        u.clearRect(0, 0, this.unionCanvas.width, this.unionCanvas.height);
        u.drawImage(this.redBody, redX, 0);
        u.drawImage(this.blueBody, blueX, 0);

        // 轮廓交集，再与线条并集取交
        const s = this.scratchCtx;
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, this.scratchCanvas.width, this.scratchCanvas.height);
        s.drawImage(blackSil, redX, 0);
        s.globalCompositeOperation = 'destination-in';
        s.drawImage(blackSil, blueX, 0);
        s.drawImage(this.unionCanvas, 0, 0);
        s.globalCompositeOperation = 'source-over';

        target.drawImage(this.scratchCanvas, 0, 0);
    }

    /** 得到当前元素在给定宽度下的实际显示高度 */
    getDisplaySize(width: number): { width: number; height: number } {
        return { width, height: this.srcH * (width / this.srcW) };
    }

    private drawIntersection(
        target: CanvasRenderingContext2D,
        blackMask: HTMLCanvasElement,
        redX: number,
        blueX: number
    ): void {
        const s = this.scratchCtx;
        s.globalCompositeOperation = 'source-over';
        s.clearRect(0, 0, this.scratchCanvas.width, this.scratchCanvas.height);
        s.drawImage(blackMask, redX, 0);
        s.globalCompositeOperation = 'destination-in';
        s.drawImage(blackMask, blueX, 0);
        s.globalCompositeOperation = 'source-over';

        target.drawImage(this.scratchCanvas, 0, 0);
    }
}
