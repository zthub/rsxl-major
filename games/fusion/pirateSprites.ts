/**
 * 迎击海盗的融合精灵（矢量路径绘制）
 *
 * 每个元素都输出两张尺寸一致的纯白掩码：
 * - body：完整剪影，运行时被通用融合渲染模块着色成红色版 / 蓝色版；
 * - detail：船帆条纹、友好星标、舷窗、船舵辐条、树叶叶脉等内部细节，
 *   分离状态下用各自版本的深色绘制，保证不是只剩轮廓；重叠处仍由渲染模块压成纯黑。
 *
 * 造型参考 temp/迎击海盗 的示例图，但全部重绘为儿童友好的卡通样式：
 * 没有骷髅、没有炮火伤害表现，船帆用星星与爱心作为友好标识。
 */

import type { FusionSpriteSource } from './fusionRenderer';

/** 元素高 / 宽比（供布局计算） */
export const SHIP_ASPECT = 0.62;
export const TREE_ASPECT = 1.28;
export const CANNON_BASE_ASPECT = 0.58;
export const CANNON_BARREL_ASPECT = 0.62;

const makeMask = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    return { canvas, ctx };
};

const starPath = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    radius: number,
    points = 5,
    innerRatio = 0.44
) => {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
        const r = i % 2 === 0 ? radius : radius * innerRatio;
        const angle = -Math.PI / 2 + (i * Math.PI) / points;
        const x = cx + Math.cos(angle) * r;
        const y = cy + Math.sin(angle) * r;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
    }
    ctx.closePath();
};

const heartPath = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    size: number
) => {
    ctx.beginPath();
    ctx.moveTo(cx, cy + size * 0.62);
    ctx.bezierCurveTo(
        cx - size * 1.05,
        cy - size * 0.12,
        cx - size * 0.62,
        cy - size * 0.95,
        cx,
        cy - size * 0.34
    );
    ctx.bezierCurveTo(
        cx + size * 0.62,
        cy - size * 0.95,
        cx + size * 1.05,
        cy - size * 0.12,
        cx,
        cy + size * 0.62
    );
    ctx.closePath();
};

/** 海盗船：弧形船体 + 上翘船首 + 艉楼 + 两根桅杆的大帆 + 爱心旗 + 船舵 */
const createShipSprite = (): FusionSpriteSource => {
    const W = 320;
    const H = Math.round(W * SHIP_ASPECT);
    const X = (v: number) => v * W;
    const Y = (v: number) => v * H;

    const body = makeMask(W, H);
    const detail = makeMask(W, H);

    const ctx = body.ctx;
    // 主体剪影横向跨度约 0.90 个元素宽，配合 0.95 的最大分离比例，
    // 达到最大分离时红蓝两版几乎完全错开，回头时只剩一条窄黑边。
    ctx.beginPath();
    ctx.moveTo(X(0.05), Y(0.63));
    // 船尾（左）侧向下收
    ctx.quadraticCurveTo(X(0.035), Y(0.88), X(0.22), Y(0.945));
    // 船底
    ctx.quadraticCurveTo(X(0.5), Y(0.965), X(0.78), Y(0.945));
    // 船首（右）侧上收
    ctx.quadraticCurveTo(X(0.945), Y(0.87), X(0.93), Y(0.63));
    // 船首上翘的舷墙
    ctx.lineTo(X(0.905), Y(0.55));
    ctx.lineTo(X(0.7), Y(0.55));
    ctx.lineTo(X(0.65), Y(0.63));
    // 甲板
    ctx.lineTo(X(0.11), Y(0.63));
    // 船尾艉楼
    ctx.lineTo(X(0.09), Y(0.5));
    ctx.lineTo(X(0.045), Y(0.5));
    ctx.closePath();
    ctx.fill();

    // 艉楼的小窗框
    ctx.fillRect(X(0.075), Y(0.45), W * 0.14, H * 0.03);

    // 船首斜桁：指向右侧的细长斜杆，是“帆船”的强识别特征
    ctx.lineCap = 'round';
    ctx.lineWidth = W * 0.016;
    ctx.beginPath();
    ctx.moveTo(X(0.86), Y(0.64));
    ctx.lineTo(X(0.945), Y(0.42));
    ctx.stroke();

    // 两根桅杆
    ctx.lineWidth = 1;
    ctx.fillRect(X(0.333), Y(0.07), W * 0.018, H * 0.55);
    ctx.fillRect(X(0.702), Y(0.16), W * 0.017, H * 0.46);

    // 横桁（帆顶的横杆）
    ctx.fillRect(X(0.168), Y(0.128), W * 0.345, H * 0.018);
    ctx.fillRect(X(0.54), Y(0.215), W * 0.345, H * 0.017);

    // 船帆：上缘微鼓、两侧略内收、下缘鼓起的“肚帆”
    const sail = (x0: number, x1: number, yTop: number, yBottom: number) => {
        const cx = (x0 + x1) / 2;
        const inset = (x1 - x0) * 0.06;
        ctx.beginPath();
        ctx.moveTo(X(x0), Y(yTop));
        ctx.quadraticCurveTo(X(cx), Y(yTop - 0.014), X(x1), Y(yTop));
        ctx.quadraticCurveTo(X(x1 - inset * 0.2), Y((yTop + yBottom) / 2), X(x1 - inset), Y(yBottom));
        ctx.quadraticCurveTo(X(cx), Y(yBottom + 0.1), X(x0 + inset), Y(yBottom));
        ctx.quadraticCurveTo(X(x0 + inset * 0.2), Y((yTop + yBottom) / 2), X(x0), Y(yTop));
        ctx.closePath();
        ctx.fill();
    };
    sail(0.2, 0.48, 0.14, 0.6);
    sail(0.567, 0.855, 0.23, 0.62);

    // 主桅顶的小旗（爱心旗，友好标识）
    ctx.beginPath();
    ctx.moveTo(X(0.342), Y(0.015));
    ctx.lineTo(X(0.5), Y(0.07));
    ctx.lineTo(X(0.342), Y(0.132));
    ctx.closePath();
    ctx.fill();

    // 船舵：外圈
    ctx.lineWidth = W * 0.02;
    ctx.beginPath();
    ctx.arc(X(0.845), Y(0.79), W * 0.048, 0, Math.PI * 2);
    ctx.stroke();

    // ---------- 细节层 ----------
    const dctx = detail.ctx;
    // 船帆条纹
    const stripes = (x0: number, x1: number, ys: number[]) => {
        const inset = (x1 - x0) * 0.06;
        dctx.lineWidth = H * 0.032;
        ys.forEach((y) => {
            dctx.beginPath();
            dctx.moveTo(X(x0 + inset * 0.9), Y(y));
            dctx.quadraticCurveTo(X((x0 + x1) / 2), Y(y + 0.022), X(x1 - inset * 1.3), Y(y + 0.006));
            dctx.stroke();
        });
    };
    stripes(0.2, 0.48, [0.26, 0.36, 0.46]);
    stripes(0.567, 0.855, [0.34, 0.44, 0.54]);

    // 船帆上的星标（比骷髅更适合儿童）
    starPath(dctx, X(0.29), Y(0.33), W * 0.04);
    dctx.fill();
    starPath(dctx, X(0.7), Y(0.4), W * 0.032);
    dctx.fill();

    // 舷窗
    [0.3, 0.45, 0.6].forEach((x) => {
        dctx.beginPath();
        dctx.arc(X(x), Y(0.8), W * 0.03, 0, Math.PI * 2);
        dctx.fill();
    });

    // 船舵辐条与轮心
    const wheelCx = X(0.845);
    const wheelCy = Y(0.79);
    dctx.lineWidth = W * 0.011;
    for (let i = 0; i < 8; i += 1) {
        const angle = (i * Math.PI) / 4;
        dctx.beginPath();
        dctx.moveTo(wheelCx, wheelCy);
        dctx.lineTo(
            wheelCx + Math.cos(angle) * W * 0.041,
            wheelCy + Math.sin(angle) * W * 0.041
        );
        dctx.stroke();
    }
    dctx.beginPath();
    dctx.arc(wheelCx, wheelCy, W * 0.014, 0, Math.PI * 2);
    dctx.fill();

    // 旗面上的爱心
    heartPath(dctx, X(0.385), Y(0.066), W * 0.02);
    dctx.fill();

    return { body: body.canvas, detail: detail.canvas };
};

/** 炮旁的棕榈树：树干 + 八片棕榈叶 + 椰果 */
const createTreeSprite = (): FusionSpriteSource => {
    const W = 190;
    const H = Math.round(W * TREE_ASPECT);
    const body = makeMask(W, H);
    const detail = makeMask(W, H);

    const ctx = body.ctx;
    // 树干
    ctx.lineWidth = W * 0.072;
    ctx.beginPath();
    ctx.moveTo(W * 0.52, H * 0.97);
    ctx.quadraticCurveTo(W * 0.47, H * 0.74, W * 0.49, H * 0.55);
    ctx.quadraticCurveTo(W * 0.505, H * 0.46, W * 0.5, H * 0.41);
    ctx.stroke();
    // 根部
    ctx.beginPath();
    ctx.ellipse(W * 0.5, H * 0.965, W * 0.1, H * 0.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // 棕榈叶：叶尖接近画布左右边缘，保证极限分离时两版几乎完全错开
    const cx = W * 0.5;
    const cy = H * 0.4;
    const len = W * 0.46;
    const angles = [-172, -150, -126, -102, -78, -54, -30, -8];
    angles.forEach((deg) => {
        const a = (deg * Math.PI) / 180;
        const tipX = cx + Math.cos(a) * len;
        const tipY = cy + Math.sin(a) * len;
        const spread = 0.34;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.quadraticCurveTo(
            cx + Math.cos(a - spread) * len * 0.62,
            cy + Math.sin(a - spread) * len * 0.62,
            tipX,
            tipY
        );
        ctx.quadraticCurveTo(
            cx + Math.cos(a + spread) * len * 0.62,
            cy + Math.sin(a + spread) * len * 0.62,
            cx,
            cy
        );
        ctx.closePath();
        ctx.fill();
    });

    // 椰果
    ctx.beginPath();
    ctx.arc(W * 0.455, H * 0.445, W * 0.036, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W * 0.55, H * 0.455, W * 0.032, 0, Math.PI * 2);
    ctx.fill();

    // ---------- 细节层 ----------
    const dctx = detail.ctx;
    // 叶脉
    angles.forEach((deg) => {
        const a = (deg * Math.PI) / 180;
        dctx.lineWidth = W * 0.012;
        dctx.beginPath();
        dctx.moveTo(cx, cy);
        dctx.lineTo(cx + Math.cos(a) * len * 0.86, cy + Math.sin(a) * len * 0.86);
        dctx.stroke();
    });
    // 树干环纹
    [0.56, 0.66, 0.76, 0.86].forEach((y) => {
        dctx.lineWidth = W * 0.012;
        dctx.beginPath();
        dctx.moveTo(W * 0.455, H * y);
        dctx.quadraticCurveTo(W * 0.5, H * (y + 0.012), W * 0.545, H * y);
        dctx.stroke();
    });
    // 椰果的小蒂
    dctx.beginPath();
    dctx.arc(W * 0.455, H * 0.43, W * 0.012, 0, Math.PI * 2);
    dctx.fill();
    dctx.beginPath();
    dctx.arc(W * 0.55, H * 0.44, W * 0.011, 0, Math.PI * 2);
    dctx.fill();

    return { body: body.canvas, detail: detail.canvas };
};

/** 大炮炮身：指向右侧 +x，渲染时按瞄准角旋转 */
const createCannonBarrelSprite = (): FusionSpriteSource => {
    const W = 170;
    const H = Math.round(W * CANNON_BARREL_ASPECT);
    const body = makeMask(W, H);
    const detail = makeMask(W, H);

    const ctx = body.ctx;
    // 炮管
    ctx.beginPath();
    ctx.roundRect(W * 0.3, H * 0.3, W * 0.52, H * 0.4, W * 0.05);
    ctx.fill();
    // 炮口
    ctx.beginPath();
    ctx.roundRect(W * 0.8, H * 0.2, W * 0.14, H * 0.6, W * 0.04);
    ctx.fill();
    // 炮尾
    ctx.beginPath();
    ctx.arc(W * 0.3, H * 0.5, H * 0.2, Math.PI / 2, Math.PI * 1.5);
    ctx.fill();

    // ---------- 细节层 ----------
    const dctx = detail.ctx;
    [0.52, 0.68].forEach((x) => {
        dctx.fillRect(W * x, H * 0.3, W * 0.02, H * 0.4);
    });
    dctx.beginPath();
    dctx.ellipse(W * 0.87, H * 0.5, W * 0.02, H * 0.1, 0, 0, Math.PI * 2);
    dctx.fill();
    dctx.beginPath();
    dctx.arc(W * 0.3, H * 0.5, H * 0.1, 0, Math.PI * 2);
    dctx.fill();

    return { body: body.canvas, detail: detail.canvas };
};

/** 大炮底座：木质炮架 + 两只带辐条的轮子 */
const createCannonBaseSprite = (): FusionSpriteSource => {
    const W = 200;
    const H = Math.round(W * CANNON_BASE_ASPECT);
    const body = makeMask(W, H);
    const detail = makeMask(W, H);

    const ctx = body.ctx;
    ctx.beginPath();
    ctx.moveTo(W * 0.09, H * 0.44);
    ctx.lineTo(W * 0.91, H * 0.44);
    ctx.lineTo(W * 0.84, H * 0.74);
    ctx.lineTo(W * 0.16, H * 0.74);
    ctx.closePath();
    ctx.fill();
    // 车轮
    ctx.beginPath();
    ctx.arc(W * 0.2, H * 0.82, H * 0.17, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(W * 0.8, H * 0.82, H * 0.17, 0, Math.PI * 2);
    ctx.fill();
    // 车轴
    ctx.fillRect(W * 0.16, H * 0.77, W * 0.68, H * 0.05);

    // ---------- 细节层 ----------
    const dctx = detail.ctx;
    // 炮架木板纹
    [0.52, 0.62].forEach((y) => {
        dctx.fillRect(W * 0.18, H * y, W * 0.64, H * 0.022);
    });
    // 车轮辐条与轮心
    [0.2, 0.8].forEach((cxRatio) => {
        const cx = W * cxRatio;
        const cy = H * 0.82;
        dctx.lineWidth = W * 0.012;
        for (let i = 0; i < 6; i += 1) {
            const angle = (i * Math.PI) / 3;
            dctx.beginPath();
            dctx.moveTo(cx, cy);
            dctx.lineTo(
                cx + Math.cos(angle) * W * 0.085,
                cy + Math.sin(angle) * W * 0.085
            );
            dctx.stroke();
        }
        dctx.beginPath();
        dctx.arc(cx, cy, W * 0.022, 0, Math.PI * 2);
        dctx.fill();
    });

    return { body: body.canvas, detail: detail.canvas };
};

/** 准星：外圈 + 四个刻度 + 中心点，内部再叠一圈虚线 */
const createCrosshairSprite = (): FusionSpriteSource => {
    const W = 96;
    const H = W;
    const body = makeMask(W, H);
    const detail = makeMask(W, H);

    const ctx = body.ctx;
    const c = W / 2;
    ctx.lineWidth = W * 0.05;
    ctx.beginPath();
    ctx.arc(c, c, W * 0.33, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = W * 0.032;
    for (let i = 0; i < 4; i += 1) {
        const angle = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(
            c + Math.cos(angle) * W * 0.33,
            c + Math.sin(angle) * W * 0.33
        );
        ctx.lineTo(
            c + Math.cos(angle) * W * 0.47,
            c + Math.sin(angle) * W * 0.47
        );
        ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(c, c, W * 0.05, 0, Math.PI * 2);
    ctx.fill();

    // ---------- 细节层 ----------
    const dctx = detail.ctx;
    dctx.lineWidth = W * 0.022;
    dctx.setLineDash([W * 0.055, W * 0.05]);
    dctx.beginPath();
    dctx.arc(c, c, W * 0.2, 0, Math.PI * 2);
    dctx.stroke();
    dctx.setLineDash([]);

    return { body: body.canvas, detail: detail.canvas };
};

/** 链条上的小球 */
const createBeadSprite = (): FusionSpriteSource => {
    const W = 16;
    const body = makeMask(W, W);
    body.ctx.beginPath();
    body.ctx.arc(W / 2, W / 2, W * 0.36, 0, Math.PI * 2);
    body.ctx.fill();
    return { body: body.canvas };
};

/** 飞行中的炮弹 */
const createBallSprite = (): FusionSpriteSource => {
    const W = 32;
    const body = makeMask(W, W);
    const detail = makeMask(W, W);
    body.ctx.beginPath();
    body.ctx.arc(W / 2, W / 2, W * 0.45, 0, Math.PI * 2);
    body.ctx.fill();

    detail.ctx.beginPath();
    detail.ctx.arc(W * 0.36, W * 0.35, W * 0.14, 0, Math.PI * 2);
    detail.ctx.fill();
    detail.ctx.lineWidth = W * 0.02;
    detail.ctx.beginPath();
    detail.ctx.arc(W / 2, W / 2, W * 0.3, 0, Math.PI * 2);
    detail.ctx.stroke();
    return { body: body.canvas, detail: detail.canvas };
};

export interface PirateSprites {
    ship: FusionSpriteSource;
    tree: FusionSpriteSource;
    cannonBase: FusionSpriteSource;
    cannonBarrel: FusionSpriteSource;
    crosshair: FusionSpriteSource;
    bead: FusionSpriteSource;
    ball: FusionSpriteSource;
}

export const createPirateSprites = (): PirateSprites => ({
    ship: createShipSprite(),
    tree: createTreeSprite(),
    cannonBase: createCannonBaseSprite(),
    cannonBarrel: createCannonBarrelSprite(),
    crosshair: createCrosshairSprite(),
    bead: createBeadSprite(),
    ball: createBallSprite(),
});
