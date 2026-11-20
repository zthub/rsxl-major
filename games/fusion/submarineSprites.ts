/**
 * 潜艇大战的矢量精灵（红蓝融合专用）
 *
 * 所有精灵都输出两张纯白掩码：
 * - body：完整剪影，运行时由 fusionRenderer 着色为红色版 / 蓝色版；
 * - detail：舷窗、螺旋桨、阀门、舷侧条纹等内部细节，随同一套红蓝偏移绘制，
 *   红蓝分离时细节仍然可见，重叠区域仍由渲染模块压成纯黑。
 *
 * 精灵刻意画得“左右撑满画布”，这样 spread = 1 时红蓝两版能够完全错开，
 * 便于按项目约定校准 maxOffsetRatio 与 reverseAt。
 * 横向坐标以宽度为基准（X），纵向坐标以高度为基准（Y），避免非方形画布被拉偏。
 * 所有图形均为侧视、朝右，不使用 flip / rotation，避免红蓝左右方位被镜像打乱。
 */

import type { FusionSpriteSource } from './fusionRenderer';

/** 精灵高 / 宽比，供布局与碰撞盒使用 */
export const WARSHIP_ASPECT = 0.459;
export const SUBMARINE_ASPECT = 0.379;
export const TORPEDO_ASPECT = 1.755;
export const MINE_ASPECT = 1.0;

const makeMask = (width: number, height: number) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    return { canvas, ctx };
};

/** 我方战舰（侧视，朝右） */
export const createWarshipSprite = (): FusionSpriteSource => {
    const width = 340;
    const height = Math.round(width * WARSHIP_ASPECT);
    const X = (value: number) => value * width;
    const Y = (value: number) => value * height;

    const body = makeMask(width, height);
    const ctx = body.ctx;

    // 舰体：方尾 + 尖艏 + 弧形舰底
    ctx.beginPath();
    ctx.moveTo(X(0.030), Y(0.640));
    ctx.lineTo(X(0.880), Y(0.640));
    ctx.quadraticCurveTo(X(0.965), Y(0.665), X(0.995), Y(0.745));
    ctx.lineTo(X(0.962), Y(0.815));
    ctx.quadraticCurveTo(X(0.600), Y(0.905), X(0.120), Y(0.840));
    ctx.quadraticCurveTo(X(0.014), Y(0.800), X(0.030), Y(0.640));
    ctx.fill();

    // 主甲板舱室
    ctx.beginPath();
    ctx.roundRect(X(0.295), Y(0.470), X(0.370), Y(0.170), X(0.030));
    ctx.fill();

    // 舰桥（前倾上层建筑）
    ctx.beginPath();
    ctx.moveTo(X(0.360), Y(0.475));
    ctx.lineTo(X(0.382), Y(0.338));
    ctx.lineTo(X(0.498), Y(0.338));
    ctx.lineTo(X(0.522), Y(0.475));
    ctx.closePath();
    ctx.fill();

    // 烟囱
    ctx.beginPath();
    ctx.roundRect(X(0.552), Y(0.342), X(0.088), Y(0.132), X(0.028));
    ctx.fill();
    ctx.fillRect(X(0.546), Y(0.332), X(0.100), Y(0.016));

    // 桅杆与横桁
    ctx.fillRect(X(0.438), Y(0.103), X(0.012), Y(0.240));
    ctx.fillRect(X(0.378), Y(0.158), X(0.132), Y(0.008));
    ctx.lineWidth = X(0.006);
    ctx.beginPath();
    ctx.moveTo(X(0.444), Y(0.112));
    ctx.lineTo(X(0.512), Y(0.158));
    ctx.moveTo(X(0.444), Y(0.112));
    ctx.lineTo(X(0.378), Y(0.158));
    ctx.stroke();

    // 艏部主炮塔与炮管
    ctx.beginPath();
    ctx.roundRect(X(0.755), Y(0.535), X(0.110), Y(0.105), X(0.028));
    ctx.fill();
    ctx.fillRect(X(0.855), Y(0.562), X(0.142), Y(0.022));

    // 艉部副炮塔
    ctx.beginPath();
    ctx.roundRect(X(0.132), Y(0.545), X(0.080), Y(0.092), X(0.024));
    ctx.fill();

    // 舰艏防浪板与舰艉舵
    ctx.beginPath();
    ctx.moveTo(X(0.912), Y(0.700));
    ctx.lineTo(X(0.992), Y(0.775));
    ctx.lineTo(X(0.948), Y(0.795));
    ctx.closePath();
    ctx.fill();

    const detail = makeMask(width, height);
    const d = detail.ctx;

    // 舰桥舷窗
    [0.397, 0.437, 0.477].forEach((x) => {
        d.beginPath();
        d.roundRect(X(x), Y(0.368), X(0.022), Y(0.024), X(0.006));
        d.fill();
    });

    // 烟囱色带
    d.fillRect(X(0.552), Y(0.366), X(0.088), Y(0.008));
    d.fillRect(X(0.552), Y(0.394), X(0.088), Y(0.008));

    // 舰体舷窗
    [0.182, 0.258, 0.334, 0.410].forEach((x) => {
        d.beginPath();
        d.arc(X(x), Y(0.742), X(0.017), 0, Math.PI * 2);
        d.fill();
    });

    // 吃水线
    d.fillRect(X(0.072), Y(0.792), X(0.816), Y(0.012));

    // 锚与救生圈
    d.lineWidth = X(0.010);
    d.beginPath();
    d.arc(X(0.126), Y(0.706), X(0.017), 0, Math.PI * 2);
    d.moveTo(X(0.126), Y(0.686));
    d.lineTo(X(0.126), Y(0.730));
    d.moveTo(X(0.112), Y(0.700));
    d.lineTo(X(0.140), Y(0.700));
    d.stroke();

    d.lineWidth = X(0.008);
    d.beginPath();
    d.arc(X(0.244), Y(0.718), X(0.026), 0, Math.PI * 2);
    d.moveTo(X(0.218), Y(0.718));
    d.lineTo(X(0.270), Y(0.718));
    d.moveTo(X(0.244), Y(0.692));
    d.lineTo(X(0.244), Y(0.744));
    d.stroke();

    // 甲板栏杆
    d.lineWidth = X(0.006);
    [0.320, 0.380, 0.440, 0.500, 0.560].forEach((x) => {
        d.beginPath();
        d.moveTo(X(x), Y(0.618));
        d.lineTo(X(x), Y(0.642));
        d.stroke();
    });
    d.beginPath();
    d.moveTo(X(0.300), Y(0.620));
    d.lineTo(X(0.580), Y(0.620));
    d.stroke();

    // 炮管细节线
    d.lineWidth = X(0.005);
    d.beginPath();
    d.moveTo(X(0.862), Y(0.573));
    d.lineTo(X(0.992), Y(0.573));
    d.stroke();

    return { body: body.canvas, detail: detail.canvas };
};

/** 敌方潜艇（侧视，朝右） */
export const createSubmarineSprite = (): FusionSpriteSource => {
    const width = 280;
    const height = Math.round(width * SUBMARINE_ASPECT);
    const X = (value: number) => value * width;
    const Y = (value: number) => value * height;

    const body = makeMask(width, height);
    const ctx = body.ctx;

    // 艇体：长椭圆 + 艇艉收窄
    ctx.beginPath();
    ctx.ellipse(X(0.475), Y(0.588), X(0.425), Y(0.156), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(X(0.870), Y(0.445));
    ctx.quadraticCurveTo(X(0.958), Y(0.520), X(0.958), Y(0.590));
    ctx.quadraticCurveTo(X(0.958), Y(0.665), X(0.870), Y(0.735));
    ctx.fill();

    // 指挥塔（围壳）
    ctx.beginPath();
    ctx.roundRect(X(0.292), Y(0.238), X(0.180), Y(0.260), X(0.060));
    ctx.fill();

    // 潜望镜
    ctx.fillRect(X(0.386), Y(0.038), X(0.016), Y(0.205));
    ctx.fillRect(X(0.366), Y(0.030), X(0.054), Y(0.014));

    // 艏水平舵
    ctx.beginPath();
    ctx.moveTo(X(0.040), Y(0.470));
    ctx.lineTo(X(0.190), Y(0.408));
    ctx.lineTo(X(0.214), Y(0.448));
    ctx.lineTo(X(0.080), Y(0.512));
    ctx.closePath();
    ctx.fill();

    // 艉水平舵
    ctx.beginPath();
    ctx.moveTo(X(0.772), Y(0.372));
    ctx.lineTo(X(0.876), Y(0.316));
    ctx.lineTo(X(0.898), Y(0.358));
    ctx.lineTo(X(0.792), Y(0.418));
    ctx.closePath();
    ctx.fill();

    // 螺旋桨（三叶）
    ctx.save();
    ctx.translate(X(0.940), Y(0.590));
    [0, Math.PI * 2 / 3, Math.PI * 4 / 3].forEach((angle) => {
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(X(0.024), 0, X(0.030), X(0.010), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
    ctx.beginPath();
    ctx.arc(0, 0, X(0.014), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const detail = makeMask(width, height);
    const d = detail.ctx;

    // 舷窗（分离状态下必须清晰可见）
    [0.575, 0.662, 0.749].forEach((x) => {
        d.beginPath();
        d.arc(X(x), Y(0.586), X(0.024), 0, Math.PI * 2);
        d.fill();
    });

    // 围壳观察窗
    d.beginPath();
    d.roundRect(X(0.315), Y(0.305), X(0.100), Y(0.030), X(0.008));
    d.fill();

    // 围壳上的阀门轮
    d.lineWidth = X(0.010);
    d.beginPath();
    d.arc(X(0.438), Y(0.392), X(0.021), 0, Math.PI * 2);
    d.moveTo(X(0.412), Y(0.392));
    d.lineTo(X(0.464), Y(0.392));
    d.moveTo(X(0.438), Y(0.366));
    d.lineTo(X(0.438), Y(0.418));
    d.stroke();

    // 鱼雷发射管口
    [0.530, 0.640].forEach((y) => {
        d.beginPath();
        d.arc(X(0.858), Y(y), X(0.017), 0, Math.PI * 2);
        d.fill();
    });

    // 螺旋桨轴与叶片刻线
    d.lineWidth = X(0.007);
    d.beginPath();
    d.arc(X(0.940), Y(0.590), X(0.012), 0, Math.PI * 2);
    d.stroke();
    d.save();
    d.translate(X(0.940), Y(0.590));
    [0, Math.PI * 2 / 3, Math.PI * 4 / 3].forEach((angle) => {
        d.save();
        d.rotate(angle);
        d.beginPath();
        d.moveTo(X(0.010), 0);
        d.lineTo(X(0.048), 0);
        d.stroke();
        d.restore();
    });
    d.restore();

    // 艇体色带与舱盖
    d.fillRect(X(0.100), Y(0.690), X(0.740), Y(0.010));
    d.lineWidth = X(0.007);
    d.beginPath();
    d.arc(X(0.300), Y(0.438), X(0.020), Math.PI, Math.PI * 2);
    d.stroke();

    return { body: body.canvas, detail: detail.canvas };
};

/** 敌方鱼雷（纵向，弹头朝上） */
export const createTorpedoSprite = (): FusionSpriteSource => {
    const width = 110;
    const height = Math.round(width * TORPEDO_ASPECT);
    const X = (value: number) => value * width;
    const Y = (value: number) => value * height;

    const body = makeMask(width, height);
    const ctx = body.ctx;

    // 弹头
    ctx.beginPath();
    ctx.moveTo(X(0.500), Y(0.028));
    ctx.quadraticCurveTo(X(0.370), Y(0.108), X(0.378), Y(0.188));
    ctx.lineTo(X(0.622), Y(0.188));
    ctx.quadraticCurveTo(X(0.630), Y(0.108), X(0.500), Y(0.028));
    ctx.fill();

    // 雷身
    ctx.beginPath();
    ctx.roundRect(X(0.378), Y(0.160), X(0.244), Y(0.560), X(0.080));
    ctx.fill();

    // 尾段
    ctx.beginPath();
    ctx.roundRect(X(0.420), Y(0.690), X(0.160), Y(0.130), X(0.050));
    ctx.fill();

    // 左右尾鳍（刻意做宽，保证 spread 接近 1 时两版几乎完全分开）
    ctx.beginPath();
    ctx.moveTo(X(0.378), Y(0.700));
    ctx.lineTo(X(0.028), Y(0.790));
    ctx.lineTo(X(0.028), Y(0.895));
    ctx.lineTo(X(0.378), Y(0.818));
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(X(0.622), Y(0.700));
    ctx.lineTo(X(0.972), Y(0.790));
    ctx.lineTo(X(0.972), Y(0.895));
    ctx.lineTo(X(0.622), Y(0.818));
    ctx.closePath();
    ctx.fill();

    // 尾舵
    ctx.beginPath();
    ctx.roundRect(X(0.462), Y(0.588), X(0.076), Y(0.290), X(0.030));
    ctx.fill();

    // 螺旋桨
    ctx.save();
    ctx.translate(X(0.500), Y(0.930));
    [0, Math.PI * 2 / 3, Math.PI * 4 / 3].forEach((angle) => {
        ctx.save();
        ctx.rotate(angle);
        ctx.beginPath();
        ctx.ellipse(0, X(0.028), X(0.020), X(0.030), 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    });
    ctx.beginPath();
    ctx.arc(0, 0, X(0.026), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const detail = makeMask(width, height);
    const d = detail.ctx;

    // 雷体色带
    d.fillRect(X(0.378), Y(0.272), X(0.244), Y(0.014));
    d.fillRect(X(0.378), Y(0.372), X(0.244), Y(0.014));

    // 弹头环形刻线
    d.lineWidth = X(0.006);
    d.beginPath();
    d.moveTo(X(0.392), Y(0.150));
    d.lineTo(X(0.608), Y(0.150));
    d.stroke();

    // 螺旋桨轮毂与叶片线
    d.beginPath();
    d.arc(X(0.500), Y(0.930), X(0.020), 0, Math.PI * 2);
    d.fill();
    d.save();
    d.translate(X(0.500), Y(0.930));
    [0, Math.PI * 2 / 3, Math.PI * 4 / 3].forEach((angle) => {
        d.save();
        d.rotate(angle);
        d.beginPath();
        d.moveTo(0, X(0.034));
        d.lineTo(0, X(0.078));
        d.stroke();
        d.restore();
    });
    d.restore();

    // 尾鳍横线
    d.lineWidth = X(0.006);
    d.beginPath();
    d.moveTo(X(0.060), Y(0.842));
    d.lineTo(X(0.350), Y(0.806));
    d.moveTo(X(0.650), Y(0.806));
    d.lineTo(X(0.940), Y(0.842));
    d.stroke();

    return { body: body.canvas, detail: detail.canvas };
};

/** 我方深水炸弹 / 水雷（圆形带尖刺与阀门轮） */
export const createMineSprite = (): FusionSpriteSource => {
    const width = 120;
    const height = Math.round(width * MINE_ASPECT);
    const X = (value: number) => value * width;
    const Y = (value: number) => value * height;
    const cx = 0.5;
    const cy = 0.52;

    const body = makeMask(width, height);
    const ctx = body.ctx;

    // 主体圆壳
    ctx.beginPath();
    ctx.arc(X(cx), Y(cy), X(0.335), 0, Math.PI * 2);
    ctx.fill();

    // 八根水雷触角
    for (let i = 0; i < 8; i += 1) {
        const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const tipX = cx + Math.cos(angle) * 0.492;
        const tipY = cy + Math.sin(angle) * 0.492;
        const baseX = cx + Math.cos(angle) * 0.320;
        const baseY = cy + Math.sin(angle) * 0.320;
        const perpX = Math.cos(angle + Math.PI / 2) * 0.036;
        const perpY = Math.sin(angle + Math.PI / 2) * 0.036;
        ctx.beginPath();
        ctx.moveTo(X(baseX + perpX), Y(baseY + perpY));
        ctx.lineTo(X(tipX), Y(tipY));
        ctx.lineTo(X(baseX - perpX), Y(baseY - perpY));
        ctx.closePath();
        ctx.fill();
    }

    const detail = makeMask(width, height);
    const d = detail.ctx;

    // 内圈
    d.lineWidth = X(0.016);
    d.beginPath();
    d.arc(X(cx), Y(cy), X(0.226), 0, Math.PI * 2);
    d.stroke();

    // 中央阀门轮
    d.lineWidth = X(0.014);
    d.beginPath();
    d.arc(X(cx), Y(cy), X(0.112), 0, Math.PI * 2);
    d.moveTo(X(cx - 0.132), Y(cy));
    d.lineTo(X(cx + 0.132), Y(cy));
    d.moveTo(X(cx), Y(cy - 0.132));
    d.lineTo(X(cx), Y(cy + 0.132));
    d.stroke();

    // 四颗铆钉
    [45, 135, 225, 315].forEach((degree) => {
        const angle = (degree / 180) * Math.PI;
        d.beginPath();
        d.arc(
            X(cx + Math.cos(angle) * 0.278),
            Y(cy + Math.sin(angle) * 0.278),
            X(0.015),
            0,
            Math.PI * 2
        );
        d.fill();
    });

    // 高光弧
    d.lineWidth = X(0.010);
    d.beginPath();
    d.arc(X(cx), Y(cy), X(0.185), Math.PI * 1.08, Math.PI * 1.42);
    d.stroke();

    return { body: body.canvas, detail: detail.canvas };
};
