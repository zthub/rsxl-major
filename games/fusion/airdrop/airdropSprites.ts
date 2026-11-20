/**
 * 空投物资的矢量精灵
 *
 * 只输出白色掩码，运行时由通用融合渲染模块着色成红 / 蓝两版：
 * - 运输机：机身、尾翼、主翼、发动机、舷窗、舱门、条纹；
 * - 空投包：降落伞 + 伞绳 + 物资箱（箱盖、绑带、星标），整包作为一个刚体，
 *   保证同一只眼睛看到的伞与箱始终连贯，不会因为各自视差不同而错位。
 *
 * 空投点（停机坪）不是运动元素，由游戏内直接绘制为中立目标，不参与红蓝分离。
 */

import type { FusionSpriteSource } from '../fusionRenderer';

/** 运输机高 / 宽比 */
export const PLANE_ASPECT = 0.42;
/** 空投包高 / 宽比 */
export const PACKAGE_ASPECT = 0.85;
/** 物资箱水平半宽占空投包精灵宽度的比例（碰撞判定用） */
export const PACKAGE_CRATE_HALF_W = 0.22;
/** 物资箱底边相对精灵中心的垂直偏移（占精灵高度的比例） */
export const PACKAGE_CRATE_BOTTOM = 0.44;

// 源图分辨率取“显示尺寸的 1.3~2.5 倍”，既保证边缘清晰，也把每帧重建的成对画布控制在较小尺寸
const PLANE_SRC_W = 400;
const PLANE_SRC_H = Math.round(PLANE_SRC_W * PLANE_ASPECT);
const PACKAGE_SRC_W = 240;
const PACKAGE_SRC_H = Math.round(PACKAGE_SRC_W * PACKAGE_ASPECT);

type Ctx = CanvasRenderingContext2D;

const makeMaskCanvas = (
    width: number,
    height: number
): { canvas: HTMLCanvasElement; ctx: Ctx } => {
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

const drawStar = (ctx: Ctx, cx: number, cy: number, outer: number, inner: number): void => {
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
        const angle = -Math.PI / 2 + (i * Math.PI) / 5;
        const radius = i % 2 === 0 ? outer : inner;
        const px = cx + Math.cos(angle) * radius;
        const py = cy + Math.sin(angle) * radius;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
};

/** 运输机主体剪影（机头朝右） */
const drawPlaneBody = (ctx: Ctx): void => {
    const X = (v: number) => v * PLANE_SRC_W;
    const Y = (v: number) => v * PLANE_SRC_H;

    // 垂直尾翼
    ctx.beginPath();
    ctx.moveTo(X(0.10), Y(0.34));
    ctx.quadraticCurveTo(X(0.09), Y(0.13), X(0.185), Y(0.055));
    ctx.quadraticCurveTo(X(0.235), Y(0.06), X(0.275), Y(0.135));
    ctx.quadraticCurveTo(X(0.315), Y(0.22), X(0.345), Y(0.345));
    ctx.closePath();
    ctx.fill();

    // 机身
    ctx.beginPath();
    ctx.moveTo(X(0.065), Y(0.42));
    ctx.quadraticCurveTo(X(0.085), Y(0.265), X(0.28), Y(0.27));
    ctx.lineTo(X(0.70), Y(0.27));
    ctx.quadraticCurveTo(X(0.86), Y(0.275), X(0.945), Y(0.355));
    ctx.quadraticCurveTo(X(0.995), Y(0.405), X(0.985), Y(0.465));
    ctx.quadraticCurveTo(X(0.965), Y(0.55), X(0.84), Y(0.585));
    ctx.lineTo(X(0.28), Y(0.585));
    ctx.quadraticCurveTo(X(0.09), Y(0.575), X(0.065), Y(0.48));
    ctx.closePath();
    ctx.fill();

    // 驾驶舱隆起
    ctx.beginPath();
    ctx.ellipse(X(0.735), Y(0.282), X(0.095), Y(0.062), 0, Math.PI, Math.PI * 2);
    ctx.fill();

    // 主翼
    ctx.beginPath();
    ctx.moveTo(X(0.295), Y(0.545));
    ctx.lineTo(X(0.545), Y(0.545));
    ctx.lineTo(X(0.635), Y(0.735));
    ctx.quadraticCurveTo(X(0.625), Y(0.765), X(0.585), Y(0.765));
    ctx.lineTo(X(0.375), Y(0.765));
    ctx.quadraticCurveTo(X(0.34), Y(0.755), X(0.305), Y(0.72));
    ctx.closePath();
    ctx.fill();

    // 尾平翼
    ctx.beginPath();
    ctx.moveTo(X(0.115), Y(0.55));
    ctx.lineTo(X(0.245), Y(0.555));
    ctx.lineTo(X(0.29), Y(0.685));
    ctx.quadraticCurveTo(X(0.285), Y(0.705), X(0.255), Y(0.70));
    ctx.lineTo(X(0.135), Y(0.665));
    ctx.quadraticCurveTo(X(0.115), Y(0.655), X(0.11), Y(0.63));
    ctx.closePath();
    ctx.fill();

    // 发动机短舱
    ctx.beginPath();
    ctx.roundRect(X(0.385), Y(0.665), X(0.115), Y(0.105), X(0.05));
    ctx.fill();
};

/** 运输机内部细节（舷窗、舱门、条纹、发动机） */
const drawPlaneDetail = (ctx: Ctx): void => {
    const X = (v: number) => v * PLANE_SRC_W;
    const Y = (v: number) => v * PLANE_SRC_H;

    // 驾驶舱窗
    ctx.beginPath();
    ctx.roundRect(X(0.755), Y(0.245), X(0.115), Y(0.085), X(0.025));
    ctx.fill();

    // 侧舷窗
    [0.51, 0.60].forEach((x) => {
        ctx.beginPath();
        ctx.roundRect(X(x), Y(0.305), X(0.06), Y(0.065), X(0.016));
        ctx.fill();
    });

    // 舱门
    ctx.lineWidth = X(0.012);
    ctx.beginPath();
    ctx.roundRect(X(0.40), Y(0.315), X(0.075), Y(0.22), X(0.02));
    ctx.stroke();

    // 机腹贯穿色带
    ctx.lineWidth = X(0.028);
    ctx.beginPath();
    ctx.moveTo(X(0.205), Y(0.505));
    ctx.lineTo(X(0.90), Y(0.49));
    ctx.stroke();

    // 色带上的短刻度
    ctx.lineWidth = X(0.010);
    [0.30, 0.42, 0.54].forEach((x) => {
        ctx.beginPath();
        ctx.moveTo(X(x), Y(0.485));
        ctx.lineTo(X(x + 0.012), Y(0.525));
        ctx.stroke();
    });

    // 机翼结构线
    ctx.lineWidth = X(0.012);
    ctx.beginPath();
    ctx.moveTo(X(0.405), Y(0.60));
    ctx.lineTo(X(0.565), Y(0.725));
    ctx.stroke();

    // 发动机风扇
    ctx.beginPath();
    ctx.arc(X(0.442), Y(0.717), X(0.034), 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = X(0.012);
    ctx.beginPath();
    ctx.arc(X(0.442), Y(0.717), X(0.058), 0, Math.PI * 2);
    ctx.stroke();

    // 尾翼装饰条
    ctx.lineWidth = X(0.014);
    ctx.beginPath();
    ctx.moveTo(X(0.145), Y(0.27));
    ctx.lineTo(X(0.215), Y(0.12));
    ctx.stroke();
};

/** 空投包主体剪影：伞衣 + 伞绳 + 物资箱 */
const drawPackageBody = (ctx: Ctx): void => {
    const X = (v: number) => v * PACKAGE_SRC_W;
    const Y = (v: number) => v * PACKAGE_SRC_H;

    // 伞衣（下缘做波浪弧形，像真实的降落伞分幅）
    ctx.beginPath();
    ctx.moveTo(X(0.045), Y(0.315));
    ctx.quadraticCurveTo(X(0.06), Y(0.03), X(0.50), Y(0.02));
    ctx.quadraticCurveTo(X(0.94), Y(0.03), X(0.955), Y(0.315));
    ctx.quadraticCurveTo(X(0.845), Y(0.405), X(0.735), Y(0.315));
    ctx.quadraticCurveTo(X(0.62), Y(0.405), X(0.50), Y(0.315));
    ctx.quadraticCurveTo(X(0.385), Y(0.405), X(0.265), Y(0.315));
    ctx.quadraticCurveTo(X(0.155), Y(0.405), X(0.045), Y(0.315));
    ctx.closePath();
    ctx.fill();

    // 伞绳
    ctx.lineWidth = X(0.021);
    const cords: Array<[number, number, number, number]> = [
        [0.155, 0.335, 0.345, 0.545],
        [0.345, 0.345, 0.405, 0.545],
        [0.655, 0.345, 0.595, 0.545],
        [0.845, 0.335, 0.655, 0.545],
    ];
    cords.forEach(([x1, y1, x2, y2]) => {
        ctx.beginPath();
        ctx.moveTo(X(x1), Y(y1));
        ctx.lineTo(X(x2), Y(y2));
        ctx.stroke();
    });

    // 物资箱
    ctx.beginPath();
    ctx.roundRect(X(0.305), Y(0.55), X(0.39), Y(0.39), X(0.03));
    ctx.fill();

    // 箱盖
    ctx.beginPath();
    ctx.roundRect(X(0.275), Y(0.515), X(0.45), Y(0.10), X(0.025));
    ctx.fill();
};

/** 空投包内部细节：伞布分片、箱体绑带、星标、铆钉 */
const drawPackageDetail = (ctx: Ctx): void => {
    const X = (v: number) => v * PACKAGE_SRC_W;
    const Y = (v: number) => v * PACKAGE_SRC_H;

    // 伞布分片缝线
    ctx.lineWidth = X(0.010);
    [0.25, 0.40, 0.60, 0.75].forEach((x, index) => {
        ctx.beginPath();
        ctx.moveTo(X(x), Y(0.10 + (index === 0 || index === 3 ? 0.035 : 0)));
        ctx.quadraticCurveTo(
            X(x + (index < 2 ? 0.02 : -0.02)),
            Y(0.19),
            X(x + (index < 2 ? 0.045 : -0.045)),
            Y(0.305)
        );
        ctx.stroke();
    });

    // 伞顶横带
    ctx.lineWidth = X(0.012);
    ctx.beginPath();
    ctx.moveTo(X(0.115), Y(0.16));
    ctx.quadraticCurveTo(X(0.5), Y(0.075), X(0.885), Y(0.16));
    ctx.stroke();

    // 伞缘缝点
    [0.155, 0.265, 0.385, 0.62, 0.735, 0.845].forEach((x) => {
        ctx.beginPath();
        ctx.arc(X(x), Y(0.352), X(0.011), 0, Math.PI * 2);
        ctx.fill();
    });

    // 箱体竖向绑带
    ctx.beginPath();
    ctx.roundRect(X(0.468), Y(0.515), X(0.064), Y(0.425), X(0.01));
    ctx.fill();

    // 箱体横向绑带
    ctx.beginPath();
    ctx.roundRect(X(0.275), Y(0.70), X(0.45), Y(0.065), X(0.01));
    ctx.fill();

    // 左下角物资星标
    drawStar(ctx, X(0.395), Y(0.85), X(0.062), X(0.026));

    // 四角铆钉
    [
        [0.335, 0.59],
        [0.665, 0.59],
        [0.335, 0.905],
        [0.665, 0.905],
    ].forEach(([x, y]) => {
        ctx.beginPath();
        ctx.arc(X(x), Y(y), X(0.013), 0, Math.PI * 2);
        ctx.fill();
    });

    // 锁扣
    ctx.beginPath();
    ctx.roundRect(X(0.455), Y(0.645), X(0.09), Y(0.04), X(0.01));
    ctx.fill();
};

export const createPlaneSprite = (): FusionSpriteSource => {
    const body = makeMaskCanvas(PLANE_SRC_W, PLANE_SRC_H);
    drawPlaneBody(body.ctx);

    const detail = makeMaskCanvas(PLANE_SRC_W, PLANE_SRC_H);
    drawPlaneDetail(detail.ctx);

    return { body: body.canvas, detail: detail.canvas };
};

export const createAirdropSprite = (): FusionSpriteSource => {
    const body = makeMaskCanvas(PACKAGE_SRC_W, PACKAGE_SRC_H);
    drawPackageBody(body.ctx);

    const detail = makeMaskCanvas(PACKAGE_SRC_W, PACKAGE_SRC_H);
    drawPackageDetail(detail.ctx);

    return { body: body.canvas, detail: detail.canvas };
};
