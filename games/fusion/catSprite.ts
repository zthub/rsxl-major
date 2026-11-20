/**
 * 叠猫猫的猫精灵（矢量路径绘制）
 *
 * 不再从参考图提取剪影，而是用 Canvas 矢量路径重新绘制一只侧卧的猫：
 * 身体、头、两只尖耳、尾巴、四条腿、大眼睛、鼻子、嘴、胡须、花纹。
 *
 * 输出两张纯白掩码：
 * - body：完整剪影，运行时着色为红色版 / 蓝色版；
 * - detail：眼睛、内耳、鼻子、嘴、胡须、花纹，跟随同一套红蓝偏移，
 *   重叠处仍由渲染模块压成纯黑。
 *
 * 因为掩码是矢量栅格化得到的，放大 / 移动端高 DPR 下依然清晰。
 */

import type { FusionSpriteSource } from './fusionRenderer';

/** 猫精灵的高 / 宽比（侧卧姿态） */
export const CAT_ASPECT = 0.72;

/** 栅格化宽度，越大细节越足；运行时按屏幕尺寸缩放 */
const SPRITE_WIDTH = 380;
const UNIT = SPRITE_WIDTH;
const SPRITE_HEIGHT = Math.round(UNIT * CAT_ASPECT);

const makeMaskCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_WIDTH;
    canvas.height = SPRITE_HEIGHT;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineJoin = 'round';
    return { canvas, ctx };
};

/** 归一化坐标 → 画布像素 */
const u = (value: number) => value * UNIT;

/** 主体剪影：尾巴、身体、胸颈、头、耳朵、四条腿 */
const drawCatBody = (ctx: CanvasRenderingContext2D): void => {
    // 尾巴：从臀部向上卷起
    ctx.lineCap = 'round';
    ctx.lineWidth = u(0.048);
    ctx.beginPath();
    ctx.moveTo(u(0.13), u(0.56));
    ctx.quadraticCurveTo(u(-0.005), u(0.47), u(0.028), u(0.27));
    ctx.quadraticCurveTo(u(0.048), u(0.13), u(0.132), u(0.16));
    ctx.stroke();

    // 身体（侧卧的椭圆）
    ctx.beginPath();
    ctx.ellipse(u(0.37), u(0.475), u(0.30), u(0.175), 0, 0, Math.PI * 2);
    ctx.fill();

    // 胸颈连接
    ctx.beginPath();
    ctx.ellipse(u(0.635), u(0.455), u(0.145), u(0.15), 0, 0, Math.PI * 2);
    ctx.fill();

    // 头
    ctx.beginPath();
    ctx.arc(u(0.755), u(0.375), u(0.155), 0, Math.PI * 2);
    ctx.fill();

    // 左耳
    ctx.beginPath();
    ctx.moveTo(u(0.630), u(0.300));
    ctx.quadraticCurveTo(u(0.655), u(0.165), u(0.688), u(0.132));
    ctx.quadraticCurveTo(u(0.722), u(0.160), u(0.760), u(0.270));
    ctx.closePath();
    ctx.fill();

    // 右耳
    ctx.beginPath();
    ctx.moveTo(u(0.800), u(0.270));
    ctx.quadraticCurveTo(u(0.846), u(0.150), u(0.878), u(0.132));
    ctx.quadraticCurveTo(u(0.912), u(0.180), u(0.910), u(0.300));
    ctx.closePath();
    ctx.fill();

    // 四条腿
    [0.180, 0.320, 0.460, 0.600].forEach((x) => {
        ctx.beginPath();
        ctx.roundRect(u(x), u(0.575), u(0.078), u(0.130), u(0.036));
        ctx.fill();
    });
};

/** 细节掩码：眼睛、内耳、鼻子、嘴、胡须、身体花纹 */
const drawCatDetail = (ctx: CanvasRenderingContext2D): void => {
    // 眼睛：外圈 + 瞳孔点（两只大眼睛让猫脸一眼可辨）
    const drawEye = (cx: number, cy: number, radius: number) => {
        ctx.lineWidth = u(0.016);
        ctx.beginPath();
        ctx.arc(u(cx), u(cy), u(radius), 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(u(cx), u(cy), u(radius * 0.42), 0, Math.PI * 2);
        ctx.fill();
    };
    drawEye(0.700, 0.368, 0.043);
    drawEye(0.812, 0.368, 0.038);

    // 内耳
    ctx.beginPath();
    ctx.moveTo(u(0.668), u(0.196));
    ctx.lineTo(u(0.690), u(0.242));
    ctx.lineTo(u(0.712), u(0.262));
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(u(0.836), u(0.190));
    ctx.lineTo(u(0.860), u(0.232));
    ctx.lineTo(u(0.878), u(0.262));
    ctx.closePath();
    ctx.fill();

    // 鼻子
    ctx.beginPath();
    ctx.moveTo(u(0.755), u(0.470));
    ctx.lineTo(u(0.735), u(0.445));
    ctx.lineTo(u(0.775), u(0.445));
    ctx.closePath();
    ctx.fill();

    // 嘴（两段小弧线）
    ctx.lineWidth = u(0.010);
    ctx.beginPath();
    ctx.moveTo(u(0.755), u(0.478));
    ctx.quadraticCurveTo(u(0.744), u(0.500), u(0.730), u(0.486));
    ctx.moveTo(u(0.755), u(0.478));
    ctx.quadraticCurveTo(u(0.766), u(0.500), u(0.780), u(0.486));
    ctx.stroke();

    // 胡须：右侧伸出头部轮廓，融合成黑猫时依然可辨
    ctx.lineWidth = u(0.008);
    ctx.lineCap = 'round';
    [0.440, 0.468, 0.496].forEach((y, index) => {
        ctx.beginPath();
        ctx.moveTo(u(0.842), u(y));
        ctx.lineTo(u(0.982 - index * 0.012), u(y - 0.030 + index * 0.028));
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(u(0.668), u(y));
        ctx.lineTo(u(0.528 + index * 0.012), u(y - 0.030 + index * 0.028));
        ctx.stroke();
    });

    // 身体花纹
    ctx.lineWidth = u(0.014);
    [0.255, 0.320].forEach((x, index) => {
        ctx.beginPath();
        ctx.moveTo(u(x), u(0.360 + index * 0.020));
        ctx.quadraticCurveTo(u(x + 0.035), u(0.430 + index * 0.020), u(x), u(0.500 + index * 0.020));
        ctx.stroke();
    });
};

/** 高亮细节掩码：白眼睛、鼻子、嘴。融合成黑猫时仍能看清表情 */
const drawCatHighlight = (ctx: CanvasRenderingContext2D): void => {
    // 眼睛只画外圈，瞳孔留空让主体色透出来（黑猫上就是白色眼圈 + 黑色瞳孔）
    const drawEyeRing = (cx: number, cy: number, radius: number) => {
        ctx.lineWidth = u(0.018);
        ctx.beginPath();
        ctx.arc(u(cx), u(cy), u(radius), 0, Math.PI * 2);
        ctx.stroke();
    };
    drawEyeRing(0.700, 0.368, 0.043);
    drawEyeRing(0.812, 0.368, 0.038);

    // 鼻子
    ctx.beginPath();
    ctx.moveTo(u(0.755), u(0.470));
    ctx.lineTo(u(0.735), u(0.445));
    ctx.lineTo(u(0.775), u(0.445));
    ctx.closePath();
    ctx.fill();

    // 嘴（两段小弧线）
    ctx.lineWidth = u(0.010);
    ctx.beginPath();
    ctx.moveTo(u(0.755), u(0.478));
    ctx.quadraticCurveTo(u(0.744), u(0.500), u(0.730), u(0.486));
    ctx.moveTo(u(0.755), u(0.478));
    ctx.quadraticCurveTo(u(0.766), u(0.500), u(0.780), u(0.486));
    ctx.stroke();
};

/** 生成渲染模块需要的白色掩码：主体、常规细节、高亮细节 */
export const createCatSprite = (): FusionSpriteSource => {
    const body = makeMaskCanvas();
    drawCatBody(body.ctx);

    const detail = makeMaskCanvas();
    drawCatDetail(detail.ctx);

    const highlight = makeMaskCanvas();
    drawCatHighlight(highlight.ctx);

    return { body: body.canvas, detail: detail.canvas, highlight: highlight.canvas };
};
