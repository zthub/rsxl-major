/**
 * 小狗融合的小狗精灵（Public Domain 矢量狗 → 线条掩码）
 *
 * 素材：Openclipart 327437 / 327438，作者 mvolz，CC0 1.0（Public Domain）。
 * 详细来源与许可见 ./assets/DOG_ASSET_SOURCES.md。
 *
 * 取图方式（避免裁切 / 邻图混入）：
 * 1. 每个姿态只给一个“落在这只狗身上”的种子点；
 * 2. 用 SVG 自带的填充轮廓做连通域，取出种子点所在的整只狗；
 * 3. 取图范围 = 该轮廓包围盒 + 少量边距，因此耳朵、四肢、尾巴、口鼻都不会被切；
 * 4. 同框内属于其它狗的轮廓（面积较大）会被擦除，避免残线。
 *
 * 线条转换（亮度阈值）：
 * 白底栅格化 → lum = 0.299r + 0.587g + 0.114b → a = smoothstep(clamp((0.58 − lum) / 0.30))，
 * 浅色填充变透明，只保留深色描边，线内完全透明。
 * 最后在精灵画布上做一次约 1.3px 的加粗，保证移动端 390 宽下线条清楚可辨。
 */

import type { FusionSpriteSource } from './fusionRenderer';
import posesSvgUrl from './assets/shiba-dog-poses.svg?url';
import walkingSvgUrl from './assets/shiba-dog-walking.svg?url';

export type DogPoseId = 'stand' | 'sit' | 'run' | 'lie' | 'jump';

export interface DogPoseInfo {
    id: DogPoseId;
    label: string;
}

export const DOG_POSES: DogPoseInfo[] = [
    { id: 'stand', label: '站立' },
    { id: 'sit', label: '坐下' },
    { id: 'run', label: '奔跑' },
    { id: 'lie', label: '趴下' },
    { id: 'jump', label: '跃起' },
];

/** 精灵画布高 / 宽比；坐标统一以“元素宽度”为单位 */
export const DOG_ASPECT = 300 / 420;

const SPRITE_WIDTH = 420;
const SPRITE_HEIGHT = 300;
/** 轮廓在精灵画布内最多占多少（四周留一点反锯齿余量） */
const FIT_RATIO = 0.9;
/** SVG 栅格化倍率：3× 保证缩小到移动端后线条依旧平滑 */
const SUPERSAMPLE = 3;
/** 亮度阈值：lum 低于 KNEE - RANGE 全不透明，高于 KNEE 全透明 */
const LUMA_KNEE = 0.58;
const LUMA_RANGE = 0.3;
/** 取图范围在轮廓包围盒外再留的边距（原图像素） */
const CROP_MARGIN = 4;
/** 线条加粗半径（精灵画布像素）；桌面约 +3.6px，移动端 390 宽下仍约 2px 可见线宽 */
const LINE_GROW_RADIUS = 1.8;
/** 1× 下面积达到这个值的连通域视为“另一只狗”，会被擦掉 */
const NEIGHBOUR_AREA = 300;
/** 擦邻图时向外多扩几像素，连它外侧的浅灰反锯齿一起清掉 */
const NEIGHBOUR_ERODE_PASSES = 3;
/** 素材 327437 为了露出被画布切掉的爪尖/耳尖，viewBox 已向外扩 80 */
const POSES_PAD = 80;

interface PoseSpec {
    url: string;
    /** 种子点（原图坐标）：必须落在目标狗的身上 */
    seed: [number, number];
    /** 素材里朝左，截取后水平翻转到朝右 */
    flip: boolean;
    /** 素材 viewBox 向左上外扩的像素数 */
    pad: number;
}

/** 五个姿态：站/坐/趴/跃取自 327437，奔跑取自 327438（同作者同画风） */
const POSE_SPECS: Record<DogPoseId, PoseSpec> = {
    // 站立：中排四腿站直、尾巴上翘的那只（完整，且不在画布边缘）
    stand: { url: posesSvgUrl, seed: [275, 320], flip: true, pad: POSES_PAD },
    sit: { url: posesSvgUrl, seed: [130, 380], flip: true, pad: POSES_PAD },
    run: { url: walkingSvgUrl, seed: [406, 413], flip: true, pad: 0 },
    lie: { url: posesSvgUrl, seed: [270, 70], flip: true, pad: POSES_PAD },
    // 跃起：直立扑跳的那只；扩 viewBox 后爪子与耳朵完整
    jump: { url: posesSvgUrl, seed: [85, 138], flip: true, pad: POSES_PAD },
};

export interface DogSpriteBundle {
    /** 五个姿态的线条掩码（白色线条 + 轮廓），用于融合渲染器着色与重叠判黑 */
    sprites: Record<DogPoseId, FusionSpriteSource>;
    /** 纯黑线稿 dataURL，用于下方选项卡片 */
    lineArts: Record<DogPoseId, string>;
    /** 纯黑线稿画布，用于完全融合那一帧 */
    lineArtCanvases: Record<DogPoseId, HTMLCanvasElement>;
    /**
     * 每个姿态各自的最大分离比例：等于该姿态轮廓跨度 + 0.02，
     * spread = 1 时两版刚好错开，spread 减小时重叠区逐步变大。
     */
    ratios: Record<DogPoseId, number>;
    /** 各姿态里的最大值，用于确定组合在屏幕上占多宽 */
    ratio: number;
    span: number;
}

const makeCanvas = (width: number, height: number): HTMLCanvasElement => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    return canvas;
};

const loadSvg = (url: string): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`小狗素材加载失败：${url}`));
        img.src = url;
    });

interface Component {
    id: number;
    area: number;
    minX: number;
    minY: number;
    maxX: number;
    maxY: number;
}

interface SheetData {
    image: HTMLImageElement;
    /** 1× 轮廓标签，-1 表示透明背景 */
    labels: Int32Array;
    components: Component[];
    width: number;
    height: number;
    /** 3× 白底像素，用于亮度阈值 */
    raster: HTMLCanvasElement;
}

/** 把整张素材栅格化，并用原生 alpha 求每只狗的填充轮廓 */
const buildSheet = async (url: string): Promise<SheetData> => {
    const image = await loadSvg(url);
    const width = Math.round(image.naturalWidth);
    const height = Math.round(image.naturalHeight);

    // 1× alpha 连通域：一只狗的填充是一个整体，邻狗彼此分离
    const alpha = makeCanvas(width, height);
    const actx = alpha.getContext('2d')!;
    actx.drawImage(image, 0, 0, width, height);
    const adata = actx.getImageData(0, 0, width, height).data;

    const labels = new Int32Array(width * height).fill(-1);
    const components: Component[] = [];
    const stack: number[] = [];
    for (let start = 0; start < width * height; start += 1) {
        if (labels[start] !== -1 || adata[start * 4 + 3] <= 96) continue;
        const id = components.length;
        labels[start] = id;
        stack.push(start);
        let area = 0;
        let minX = width;
        let minY = height;
        let maxX = -1;
        let maxY = -1;
        while (stack.length > 0) {
            const p = stack.pop()!;
            const x = p % width;
            const y = (p - x) / width;
            area += 1;
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
            const neighbours = [p - 1, p + 1, p - width, p + width];
            for (const q of neighbours) {
                if (q < 0 || q >= width * height) continue;
                const qx = q % width;
                // 同一行的左右邻居才有效，避免跨行串接
                if ((q === p - 1 && qx !== x - 1) || (q === p + 1 && qx !== x + 1)) continue;
                if (labels[q] !== -1 || adata[q * 4 + 3] <= 96) continue;
                labels[q] = id;
                stack.push(q);
            }
        }
        components.push({ id, area, minX, minY, maxX, maxY });
    }

    // 3× 白底栅格：先铺白，透明像素才不会因为亮度 0 被误判成线条
    const raster = makeCanvas(width * SUPERSAMPLE, height * SUPERSAMPLE);
    const rctx = raster.getContext('2d')!;
    rctx.fillStyle = '#FFFFFF';
    rctx.fillRect(0, 0, raster.width, raster.height);
    rctx.drawImage(image, 0, 0, raster.width, raster.height);

    return { image, labels, components, width, height, raster };
};

/** 以“种子点所在轮廓的包围盒”为取图范围，生成线条掩码与填充轮廓掩码 */
const buildMasks = (
    sheet: SheetData,
    spec: PoseSpec
): { ink: HTMLCanvasElement; silhouette: HTMLCanvasElement } => {
    const { labels, components, width, raster } = sheet;
    const seedX = Math.round(spec.seed[0] + spec.pad);
    const seedY = Math.round(spec.seed[1] + spec.pad);
    const ownerId = labels[seedY * width + seedX];
    if (ownerId < 0) {
        throw new Error(`小狗姿态种子点不在图形上：${spec.seed.join(',')}`);
    }
    const owner = components[ownerId];

    const x0 = Math.max(0, owner.minX - CROP_MARGIN);
    const y0 = Math.max(0, owner.minY - CROP_MARGIN);
    const x1 = Math.min(sheet.width, owner.maxX + 1 + CROP_MARGIN);
    const y1 = Math.min(sheet.height, owner.maxY + 1 + CROP_MARGIN);
    const cw = (x1 - x0) * SUPERSAMPLE;
    const ch = (y1 - y0) * SUPERSAMPLE;

    const src = raster.getContext('2d')!.getImageData(
        x0 * SUPERSAMPLE,
        y0 * SUPERSAMPLE,
        cw,
        ch
    ).data;

    const ink = makeCanvas(cw, ch);
    const inkCtx = ink.getContext('2d')!;
    const inkData = inkCtx.createImageData(cw, ch);

    const silhouette = makeCanvas(cw, ch);
    const silCtx = silhouette.getContext('2d')!;
    const silData = silCtx.createImageData(cw, ch);

    const neighbourIds = new Set(
        components.filter((c) => c.area >= NEIGHBOUR_AREA && c.id !== ownerId).map((c) => c.id)
    );
    // 邻图连同它外侧的反锯齿边缘一起屏蔽：边界像素本身的 alpha 很低、不在 labels 里，
    // 但按白底混色后仍会留下浅灰残点，所以把邻图向外膨胀几像素。
    const blocked = new Uint8Array(sheet.width * sheet.height);
    for (let i = 0; i < labels.length; i += 1) {
        if (labels[i] >= 0 && neighbourIds.has(labels[i])) blocked[i] = 1;
    }
    for (let pass = 0; pass < NEIGHBOUR_ERODE_PASSES; pass += 1) {
        const snapshot = blocked.slice();
        for (let y = 0; y < sheet.height; y += 1) {
            for (let x = 0; x < sheet.width; x += 1) {
                const i = y * sheet.width + x;
                if (!snapshot[i]) continue;
                if (x > 0) blocked[i - 1] = 1;
                if (x + 1 < sheet.width) blocked[i + 1] = 1;
                if (y > 0) blocked[i - sheet.width] = 1;
                if (y + 1 < sheet.height) blocked[i + sheet.width] = 1;
            }
        }
    }

    for (let y = 0; y < ch; y += 1) {
        const sy = y0 + Math.floor(y / SUPERSAMPLE);
        for (let x = 0; x < cw; x += 1) {
            const sx = x0 + Math.floor(x / SUPERSAMPLE);
            const p = (y * cw + x) * 4;
            if (blocked[sy * width + sx]) {
                // 同框里的邻图：线条与轮廓都清掉
                inkData.data[p + 3] = 0;
                silData.data[p + 3] = 0;
                continue;
            }
            const label = labels[sy * width + sx];
            // src 已经是 (x0, y0) 起的局部图像，直接用局部坐标取样
            const si = (y * cw + x) * 4;
            const lum =
                0.299 * (src[si] / 255) + 0.587 * (src[si + 1] / 255) + 0.114 * (src[si + 2] / 255);
            let a = Math.max(0, Math.min(1, (LUMA_KNEE - lum) / LUMA_RANGE));
            // smoothstep：线条边缘过渡更自然，缩小后不发毛
            a = a * a * (3 - 2 * a);
            inkData.data[p] = 0;
            inkData.data[p + 1] = 0;
            inkData.data[p + 2] = 0;
            inkData.data[p + 3] = Math.round(a * 255);
            // 轮廓：种子点所在的整只狗（含边缘反锯齿）
            const inside = label === ownerId ? 255 : 0;
            silData.data[p] = 0;
            silData.data[p + 1] = 0;
            silData.data[p + 2] = 0;
            silData.data[p + 3] = inside;
        }
    }
    inkCtx.putImageData(inkData, 0, 0);
    silCtx.putImageData(silData, 0, 0);
    return { ink, silhouette };
};

/** 按比例缩放居中到精灵画布；flip 用于把朝左的素材统一成朝右 */
const composeSprite = (mask: HTMLCanvasElement, flip: boolean): HTMLCanvasElement => {
    const canvas = makeCanvas(SPRITE_WIDTH, SPRITE_HEIGHT);
    const ctx = canvas.getContext('2d')!;
    const fit = Math.min(
        (SPRITE_WIDTH * FIT_RATIO) / mask.width,
        (SPRITE_HEIGHT * FIT_RATIO) / mask.height
    );
    const w = mask.width * fit;
    const h = mask.height * fit;
    ctx.save();
    ctx.translate(SPRITE_WIDTH / 2, SPRITE_HEIGHT / 2);
    if (flip) ctx.scale(-1, 1);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(mask, -w / 2, -h / 2, w, h);
    ctx.restore();
    return canvas;
};

/** 以多方向错位重绘的方式加粗线条（alpha 累加，位置不变） */
const thicken = (source: HTMLCanvasElement, radius: number): HTMLCanvasElement => {
    const canvas = makeCanvas(source.width, source.height);
    const ctx = canvas.getContext('2d')!;
    const steps = 12;
    for (let i = 0; i < steps; i += 1) {
        const angle = (i / steps) * Math.PI * 2;
        ctx.drawImage(source, Math.cos(angle) * radius, Math.sin(angle) * radius);
    }
    ctx.drawImage(source, 0, 0);
    return canvas;
};

/** 把线条掩码整体染成某个颜色（alpha 形状不变） */
const tint = (source: HTMLCanvasElement, color: string): HTMLCanvasElement => {
    const canvas = makeCanvas(source.width, source.height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'source-over';
    return canvas;
};

/**
 * 实测线稿的水平跨度（占元素宽度的比例）。
 * 分离比例必须 ≥ 这个跨度，spread = 1 时红蓝两版才会真正零重叠。
 */
const measureSpan = (canvas: HTMLCanvasElement): number => {
    const ctx = canvas.getContext('2d')!;
    const { width, height } = canvas;
    const pixels = ctx.getImageData(0, 0, width, height).data;

    let minX = width;
    let maxX = -1;
    for (let y = 0; y < height; y += 1) {
        for (let x = 0; x < width; x += 1) {
            if (pixels[(y * width + x) * 4 + 3] > 8) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
            }
        }
    }
    if (maxX < 0) return 1;
    return (maxX - minX + 1) / width;
};

const buildBundle = async (): Promise<DogSpriteBundle> => {
    const sheets = new Map<string, SheetData>();
    await Promise.all(
        [...new Set(Object.values(POSE_SPECS).map((spec) => spec.url))].map(async (url) => {
            sheets.set(url, await buildSheet(url));
        })
    );

    const sprites = {} as Record<DogPoseId, FusionSpriteSource>;
    const lineArts = {} as Record<DogPoseId, string>;
    const lineArtCanvases = {} as Record<DogPoseId, HTMLCanvasElement>;
    const ratios = {} as Record<DogPoseId, number>;
    let maxSpan = 0;

    DOG_POSES.forEach(({ id }) => {
        const spec = POSE_SPECS[id];
        const sheet = sheets.get(spec.url)!;
        const { ink, silhouette } = buildMasks(sheet, spec);

        const inkSprite = thicken(composeSprite(ink, spec.flip), LINE_GROW_RADIUS);
        // 轮廓比加粗后的线条再外扩一点，完全融合时描边外侧不会残留红/蓝细边
        const silSprite = thicken(
            composeSprite(silhouette, spec.flip),
            LINE_GROW_RADIUS + 0.6
        );

        // 白线条版本交给融合渲染器着色；纯黑线稿用于融合帧与选项卡片（同一造型）
        const body = tint(inkSprite, '#FFFFFF');
        const lineArt = tint(inkSprite, '#000000');
        const sprite: FusionSpriteSource = { body, silhouette: silSprite };
        sprites[id] = sprite;
        lineArtCanvases[id] = lineArt;
        lineArts[id] = lineArt.toDataURL('image/png');
        // 每个姿态单独校准：以“轮廓跨度”为基准，spread = 1 时两版刚好错开，
        // 之后随 spread 减小重叠区逐步变大，避免窄姿态要到最后才突然重叠。
        const span = measureSpan(silSprite);
        ratios[id] = Math.min(1, Math.round((span + 0.02) * 1000) / 1000);
        maxSpan = Math.max(maxSpan, span);
    });

    const ratio = Math.min(1, Math.round((maxSpan + 0.02) * 1000) / 1000);
    return { sprites, lineArts, lineArtCanvases, ratios, ratio, span: maxSpan };
};

let bundlePromise: Promise<DogSpriteBundle> | null = null;

/** 异步加载并生成五个姿态的线条掩码；内部缓存，多次调用只加载一次 */
export const loadDogSprites = (): Promise<DogSpriteBundle> => {
    if (!bundlePromise) bundlePromise = buildBundle();
    return bundlePromise;
};
