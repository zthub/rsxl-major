/**
 * 找不同-飞船的飞船精灵（矢量线条绘制）
 *
 * 输出纯白掩码，由通用 FusionPairRenderer 着色为红色版 / 蓝色版，
 * 两版线条重叠处压成纯黑；完全融合时整幅图为黑色线稿。
 * 所有图形只描线、不填充，因此线内透明。
 *
 * 造型分两个「船体系列」，每轮随机：
 * - rocket：朝上的火箭飞船（机头 / 舱体 / 左右尾翼 / 双推进器 / 尾焰）；
 * - saucer：圆盘飞船（圆盘 / 内圈 / 圆顶 / 舷窗环 / 左右着陆腿 / 底部推进器 / 尾焰）。
 *
 * 找不同差异全部落在形体结构上（部件有无、数量、位置），与红蓝颜色无关：
 * fewer-portholes 少一扇舷窗 / more-portholes 多一扇舷窗 /
 * antenna 多一根天线 / missing-left-wing 左尾翼（或左着陆腿）缺失 /
 * no-flame 尾焰缺失 / extra-engine 多一台推进器 /
 * no-cockpit 座舱盖（或圆顶）缺失 / hatch 多一个舱门。
 */

import type { FusionSpriteSource } from './fusionRenderer';

/** 精灵高 / 宽比（含天线与尾焰预留空间） */
export const SHIP_ASPECT = 440 / 360;

/** 船体系列 */
export type HullFamily = 'rocket' | 'saucer';

/** 差异变体（base 为普通飞船，其余均为「异类」差异） */
export type ShipVariantId =
    | 'base'
    | 'fewer-portholes'
    | 'more-portholes'
    | 'antenna'
    | 'missing-left-wing'
    | 'no-flame'
    | 'extra-engine'
    | 'no-cockpit'
    | 'hatch';

/** 除 base 之外的差异变体，供每轮随机挑选异类 */
export const DIFF_VARIANTS: ShipVariantId[] = [
    'fewer-portholes',
    'more-portholes',
    'antenna',
    'missing-left-wing',
    'no-flame',
    'extra-engine',
    'no-cockpit',
    'hatch',
];

export const HULL_FAMILIES: HullFamily[] = ['rocket', 'saucer'];

/** 栅格化基准宽度；运行时按屏幕尺寸缩放，移动端高 DPR 下仍清晰 */
const SPRITE_WIDTH = 360;
const SPRITE_HEIGHT = 440;
const UNIT = SPRITE_WIDTH;

/** 归一化坐标 → 画布像素 */
const u = (value: number) => value * UNIT;

/** 线宽（归一化）：外轮廓最粗，结构线次之，细节最细 */
const OUTLINE_WIDTH = 0.030;
const STRUCTURE_WIDTH = 0.020;
const FINE_WIDTH = 0.014;

const makeMaskCanvas = (): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } => {
    const canvas = document.createElement('canvas');
    canvas.width = SPRITE_WIDTH;
    canvas.height = SPRITE_HEIGHT;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    return { canvas, ctx };
};

const strokePath = (ctx: CanvasRenderingContext2D, width: number, build: () => void) => {
    ctx.lineWidth = u(width);
    ctx.beginPath();
    build();
    ctx.stroke();
};

/** 尾焰：每台推进器出口下方一簇火苗 */
const drawFlame = (ctx: CanvasRenderingContext2D, left: number, right: number, top: number) => {
    const inset = 0.008;
    const center = (left + right) / 2;
    strokePath(ctx, STRUCTURE_WIDTH, () => {
        ctx.moveTo(u(left + inset), u(top));
        ctx.quadraticCurveTo(u(left + inset - 0.006), u(top + 0.05), u(center), u(top + 0.072));
        ctx.quadraticCurveTo(u(right - inset + 0.006), u(top + 0.05), u(right - inset), u(top));
    });
    strokePath(ctx, FINE_WIDTH, () => {
        ctx.moveTo(u(center), u(top + 0.014));
        ctx.lineTo(u(center), u(top + 0.05));
    });
};

/** 舱门：圆角矩形轮廓 */
const drawHatch = (
    ctx: CanvasRenderingContext2D,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    radius: number
) => {
    strokePath(ctx, FINE_WIDTH, () => {
        ctx.roundRect(u(x1), u(y1), u(x2 - x1), u(y2 - y1), u(radius));
    });
};

// ---------------------------------------------------------------------------
// rocket：火箭飞船
// ---------------------------------------------------------------------------

interface RocketStyle {
    portholes: number;
    antenna: boolean;
    missingLeftWing: boolean;
    noFlame: boolean;
    threeEngines: boolean;
    noCockpit: boolean;
    hatch: boolean;
}

const PORTHOLE_ROWS: Record<number, { xs: number[]; r: number }> = {
    2: { xs: [0.42, 0.58], r: 0.05 },
    3: { xs: [0.405, 0.5, 0.595], r: 0.05 },
    4: { xs: [0.385, 0.46, 0.54, 0.615], r: 0.034 },
};

const NOZZLES_2 = [
    { left: 0.372, right: 0.462, top: 0.795, bottom: 0.9 },
    { left: 0.538, right: 0.628, top: 0.795, bottom: 0.9 },
];
const NOZZLES_3 = [
    { left: 0.35, right: 0.428, top: 0.795, bottom: 0.9 },
    { left: 0.466, right: 0.534, top: 0.795, bottom: 0.9 },
    { left: 0.572, right: 0.65, top: 0.795, bottom: 0.9 },
];

const drawRocket = (ctx: CanvasRenderingContext2D, style: RocketStyle): void => {
    const nozzles = style.threeEngines ? NOZZLES_3 : NOZZLES_2;

    // 1. 舱体 + 机头外轮廓（一条闭合线）
    strokePath(ctx, OUTLINE_WIDTH, () => {
        ctx.moveTo(u(0.5), u(0.078));
        ctx.bezierCurveTo(u(0.575), u(0.115), u(0.648), u(0.215), u(0.66), u(0.345));
        ctx.lineTo(u(0.66), u(0.76));
        ctx.quadraticCurveTo(u(0.66), u(0.805), u(0.615), u(0.805));
        ctx.lineTo(u(0.385), u(0.805));
        ctx.quadraticCurveTo(u(0.34), u(0.805), u(0.34), u(0.76));
        ctx.lineTo(u(0.34), u(0.345));
        ctx.bezierCurveTo(u(0.352), u(0.215), u(0.425), u(0.115), u(0.5), u(0.078));
        ctx.closePath();
    });

    // 2. 左尾翼（missing-left-wing 变体整片缺失）
    if (!style.missingLeftWing) {
        strokePath(ctx, OUTLINE_WIDTH, () => {
            ctx.moveTo(u(0.345), u(0.52));
            ctx.bezierCurveTo(u(0.25), u(0.605), u(0.115), u(0.7), u(0.07), u(0.838));
            ctx.lineTo(u(0.2), u(0.805));
            ctx.bezierCurveTo(u(0.27), u(0.782), u(0.32), u(0.762), u(0.358), u(0.73));
            ctx.closePath();
        });
    }

    // 3. 右尾翼（以中线镜像）
    strokePath(ctx, OUTLINE_WIDTH, () => {
        ctx.moveTo(u(0.655), u(0.52));
        ctx.bezierCurveTo(u(0.75), u(0.605), u(0.885), u(0.7), u(0.93), u(0.838));
        ctx.lineTo(u(0.8), u(0.805));
        ctx.bezierCurveTo(u(0.73), u(0.782), u(0.68), u(0.762), u(0.642), u(0.73));
        ctx.closePath();
    });

    // 4. 推进器（2 台 / 3 台）
    nozzles.forEach((nozzle) => {
        strokePath(ctx, OUTLINE_WIDTH, () => {
            ctx.moveTo(u(nozzle.left), u(nozzle.top));
            ctx.lineTo(u(nozzle.right), u(nozzle.top));
            ctx.lineTo(u(nozzle.right + 0.012), u(nozzle.bottom));
            ctx.lineTo(u(nozzle.left - 0.012), u(nozzle.bottom));
            ctx.closePath();
        });
        strokePath(ctx, FINE_WIDTH, () => {
            ctx.ellipse(
                u((nozzle.left + nozzle.right) / 2),
                u(nozzle.top + 0.077),
                u((nozzle.right - nozzle.left) / 2 - 0.012),
                u(0.012),
                0,
                0,
                Math.PI * 2
            );
        });
        if (!style.noFlame) drawFlame(ctx, nozzle.left - 0.012, nozzle.right + 0.012, nozzle.bottom + 0.005);
    });

    // 5. 座舱盖
    if (!style.noCockpit) {
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.ellipse(u(0.5), u(0.302), u(0.075), u(0.05), 0, 0, Math.PI * 2);
        });
    }

    // 6. 舷窗（2 / 3 / 4 扇）
    const row = PORTHOLE_ROWS[style.portholes];
    row.xs.forEach((x) => {
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.arc(u(x), u(0.56), u(row.r), 0, Math.PI * 2);
        });
    });

    // 7. 舱体接缝：机头下沿、舷窗上沿
    strokePath(ctx, FINE_WIDTH, () => {
        ctx.moveTo(u(0.352), u(0.425));
        ctx.lineTo(u(0.648), u(0.425));
        ctx.moveTo(u(0.35), u(0.492));
        ctx.lineTo(u(0.65), u(0.492));
    });

    // 8. 机头中线短缝
    strokePath(ctx, FINE_WIDTH, () => {
        ctx.moveTo(u(0.5), u(0.14));
        ctx.lineTo(u(0.5), u(0.2));
    });

    // 9. 尾翼肋线（左翼缺失时只画右侧）
    strokePath(ctx, FINE_WIDTH, () => {
        if (!style.missingLeftWing) {
            ctx.moveTo(u(0.155), u(0.8));
            ctx.lineTo(u(0.205), u(0.735));
            ctx.moveTo(u(0.255), u(0.785));
            ctx.lineTo(u(0.3), u(0.72));
        }
        ctx.moveTo(u(0.845), u(0.8));
        ctx.lineTo(u(0.795), u(0.735));
        ctx.moveTo(u(0.745), u(0.785));
        ctx.lineTo(u(0.7), u(0.72));
    });

    // 10. 舱门
    if (style.hatch) drawHatch(ctx, 0.425, 0.645, 0.575, 0.725, 0.024);

    // 11. 天线
    if (style.antenna) {
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.moveTo(u(0.5), u(0.125));
            ctx.lineTo(u(0.5), u(0.058));
        });
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.arc(u(0.5), u(0.048), u(0.028), 0, Math.PI * 2);
        });
    }
};

// ---------------------------------------------------------------------------
// saucer：圆盘飞船
// ---------------------------------------------------------------------------

interface SaucerStyle {
    portholes: number;
    antenna: boolean;
    missingLeftWing: boolean;
    noFlame: boolean;
    threeEngines: boolean;
    noCockpit: boolean;
    hatch: boolean;
}

const SAUCER_PORTHOLES: Record<number, { xs: number[]; r: number }> = {
    3: { xs: [0.35, 0.5, 0.65], r: 0.038 },
    5: { xs: [0.3, 0.4, 0.5, 0.6, 0.7], r: 0.033 },
    7: { xs: [0.25, 0.327, 0.404, 0.5, 0.596, 0.673, 0.75], r: 0.026 },
};

const SAUCER_THRUSTERS_2 = [
    { left: 0.405, right: 0.465, top: 0.655, bottom: 0.78 },
    { left: 0.535, right: 0.595, top: 0.655, bottom: 0.78 },
];
const SAUCER_THRUSTERS_3 = [
    { left: 0.378, right: 0.438, top: 0.655, bottom: 0.78 },
    { left: 0.47, right: 0.53, top: 0.655, bottom: 0.78 },
    { left: 0.562, right: 0.622, top: 0.655, bottom: 0.78 },
];

const drawSaucer = (ctx: CanvasRenderingContext2D, style: SaucerStyle): void => {
    const thrusters = style.threeEngines ? SAUCER_THRUSTERS_3 : SAUCER_THRUSTERS_2;

    // 1. 圆盘外轮廓 + 内圈
    strokePath(ctx, OUTLINE_WIDTH, () => {
        ctx.ellipse(u(0.5), u(0.5), u(0.455), u(0.19), 0, 0, Math.PI * 2);
    });
    strokePath(ctx, FINE_WIDTH, () => {
        ctx.ellipse(u(0.5), u(0.5), u(0.402), u(0.144), 0, 0, Math.PI * 2);
    });

    // 2. 顶部圆顶（no-cockpit 变体缺失）
    if (!style.noCockpit) {
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.ellipse(u(0.5), u(0.32), u(0.16), u(0.125), 0, 0, Math.PI * 2);
        });
    }

    // 3. 左右着陆腿（missing-left-wing 变体左腿缺失）
    const drawLeg = (mirror: boolean) => {
        const mx = (x: number) => (mirror ? 1 - x : x);
        strokePath(ctx, OUTLINE_WIDTH, () => {
            ctx.moveTo(u(mx(0.3)), u(0.655));
            ctx.lineTo(u(mx(0.215)), u(0.845));
        });
        strokePath(ctx, OUTLINE_WIDTH, () => {
            ctx.moveTo(u(mx(0.145)), u(0.852));
            ctx.lineTo(u(mx(0.268)), u(0.852));
        });
    };
    if (!style.missingLeftWing) drawLeg(false);
    drawLeg(true);

    // 4. 底部推进器（2 台 / 3 台）
    thrusters.forEach((thruster) => {
        strokePath(ctx, OUTLINE_WIDTH, () => {
            ctx.moveTo(u(thruster.left), u(thruster.top));
            ctx.lineTo(u(thruster.right), u(thruster.top));
            ctx.lineTo(u(thruster.right + 0.008), u(thruster.bottom));
            ctx.lineTo(u(thruster.left - 0.008), u(thruster.bottom));
            ctx.closePath();
        });
        if (!style.noFlame) drawFlame(ctx, thruster.left - 0.008, thruster.right + 0.008, thruster.bottom + 0.004);
    });

    // 5. 舷窗环（3 / 5 / 7 扇）
    const row = SAUCER_PORTHOLES[style.portholes];
    row.xs.forEach((x) => {
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.arc(u(x), u(0.505), u(row.r), 0, Math.PI * 2);
        });
    });

    // 6. 舱门
    if (style.hatch) drawHatch(ctx, 0.43, 0.57, 0.57, 0.632, 0.018);

    // 7. 圆顶天线
    if (style.antenna) {
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.moveTo(u(0.5), u(0.2));
            ctx.lineTo(u(0.5), u(0.128));
        });
        strokePath(ctx, STRUCTURE_WIDTH, () => {
            ctx.arc(u(0.5), u(0.114), u(0.026), 0, Math.PI * 2);
        });
    }
};

// ---------------------------------------------------------------------------

/**
 * 生成指定「船体系列 + 差异变体」的线条画掩码。
 * 所有轮廓与结构线都画在 body 上，detail 留空，
 * 红版 / 蓝版 / 重叠纯黑都按同一套线走。
 */
export const createShipSprite = (
    family: HullFamily = 'rocket',
    variant: ShipVariantId = 'base'
): FusionSpriteSource => {
    const body = makeMaskCanvas();
    const ctx = body.ctx;

    const style = {
        portholes: 0,
        antenna: variant === 'antenna',
        missingLeftWing: variant === 'missing-left-wing',
        noFlame: variant === 'no-flame',
        threeEngines: variant === 'extra-engine',
        noCockpit: variant === 'no-cockpit',
        hatch: variant === 'hatch',
    };

    if (family === 'rocket') {
        style.portholes =
            variant === 'fewer-portholes' ? 2 : variant === 'more-portholes' ? 4 : 3;
        drawRocket(ctx, style);
    } else {
        style.portholes =
            variant === 'fewer-portholes' ? 3 : variant === 'more-portholes' ? 7 : 5;
        drawSaucer(ctx, style);
    }

    return { body: body.canvas, detail: null };
};
