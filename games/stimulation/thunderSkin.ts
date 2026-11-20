// 「雷霆战机」专属视觉资源集（独立资源，不被其他游戏引用）
//
// 统一视觉语言 —— “深空截击” 硬科技风：
// - 几何：所有实体由切角多边形构成（45°/60° 切边，无圆润卡通轮廓），机头一律朝上/下，剪影一眼可读。
// - 描边：统一“双描边”贴纸感 —— 外侧 1px 冷白晕边 + 内侧 2px 墨色实线；在闪烁背景的黑/白/红绿/黄蓝任一相位都能保持对比度。
// - 配色：玩家冷色（冰白机身 + 青色能量）；敌方警示色（绯红/琥珀/紫罗兰）；能量弹冷白核心 + 主题色外焰。
// - 图标：道具、HUD 均使用同一套“墨色线稿 + 切角底板”图标语言，取代 emoji 与字母占位。
// - 不改动任何判定/速度/伤害/生成数值；所有绘制均在原有 width/height 包围盒内完成。

export type ThunderWeapon = 'NORMAL' | 'LASER' | 'FLAME';
export type ThunderEnemyType = 'BASIC' | 'SPEED' | 'TANK' | 'BOSS';
export type ThunderBuffType = 'HEAL' | 'WEAPON_LASER' | 'WEAPON_FLAME' | 'WEAPON_SPREAD' | 'SHIELD';

export interface ThunderPlayerVisual {
  x: number;
  y: number;
  width: number;
  height: number;
  weaponType: ThunderWeapon;
  weaponLevel: number;
  shieldTimer: number;
  invincibleTimer: number;
  hitFlashTimer: number;
}

export interface ThunderEnemyVisual {
  x: number;
  y: number;
  width: number;
  height: number;
  enemyType?: ThunderEnemyType;
  hitFlash?: number;
  hp?: number;
  maxHp?: number;
}

export interface ThunderBulletVisual {
  x: number;
  y: number;
  width: number;
  height: number;
  color?: string;
}

export interface ThunderBuffVisual {
  x: number;
  y: number;
  buffType: ThunderBuffType;
  isDropped?: boolean;
}

export interface ThunderParticleVisual {
  x: number;
  y: number;
  life: number;
  maxLife?: number;
  color: string;
  size: number;
  text?: string;
  kind?: 'spark' | 'ring' | 'text';
}

export interface ThunderHudState {
  player: {
    hp?: number;
    maxHp?: number;
    weaponType: ThunderWeapon;
    weaponLevel: number;
  };
  phase: 'WAVE' | 'BOSS_WARNING' | 'BOSS_FIGHT';
  boss: ThunderEnemyVisual | null;
}

// --- 调色板 ---
export const THUNDER_PALETTE = {
  ink: '#040A14',
  halo: '#EAF7FF',
  panelTop: '#0A1522',
  panelBottom: '#17293C',
  panelLine: '#2C4158',
  text: '#A9BED2',
  cyan: '#38E1F1',
  cyanDeep: '#0891B2',
  ice: '#DDF3FF',
  steel: '#22344A',
  steelLight: '#3A5068',
  amber: '#FFC43D',
  amberDeep: '#B45309',
  crimson: '#FF4D5E',
  crimsonDeep: '#B01834',
  violet: '#C084FC',
  violetDeep: '#4C1D95',
  heal: '#4ADE80',
  shield: '#60A5FA',
} as const;

type Pt = [number, number];

const INK = THUNDER_PALETTE.ink;
const HALO = THUNDER_PALETTE.halo;

// --- 基础绘制辅助 ---
const poly = (ctx: CanvasRenderingContext2D, pts: Pt[]) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
};

// 双描边：先画冷白外晕，再压墨色内线，保证在明/暗背景上都有轮廓
const dualRim = (ctx: CanvasRenderingContext2D, inkWidth = 2) => {
  // 限制尖角 miter 长度，避免机头/翼尖出现过长描边“天线”
  ctx.lineJoin = 'miter';
  ctx.miterLimit = 2;
  ctx.strokeStyle = HALO;
  ctx.lineWidth = inkWidth + 2;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = inkWidth;
  ctx.stroke();
};

const fillPoly = (ctx: CanvasRenderingContext2D, pts: Pt[], fill: string | CanvasGradient, inkWidth = 2) => {
  poly(ctx, pts);
  ctx.fillStyle = fill;
  ctx.fill();
  dualRim(ctx, inkWidth);
};

const fillCircle = (ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, fill: string | CanvasGradient, inkWidth = 0) => {
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (inkWidth > 0) dualRim(ctx, inkWidth);
};

const chamferRectPath = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, cut: number) => {
  poly(ctx, [
    [x + cut, y],
    [x + w - cut, y],
    [x + w, y + cut],
    [x + w, y + h - cut],
    [x + w - cut, y + h],
    [x + cut, y + h],
    [x, y + h - cut],
    [x, y + cut],
  ]);
};

const verticalGradient = (ctx: CanvasRenderingContext2D, y1: number, y2: number, stops: Array<[number, string]>) => {
  const g = ctx.createLinearGradient(0, y1, 0, y2);
  stops.forEach(([p, c]) => g.addColorStop(p, c));
  return g;
};

// --- 玩家战机 ---
export const drawPlayerShip = (ctx: CanvasRenderingContext2D, p: ThunderPlayerVisual, frame: number) => {
  ctx.save();
  ctx.translate(p.x, p.y);

  if (p.shieldTimer > 0) {
    const pulse = 0.6 + Math.sin(frame * 0.18) * 0.35;
    ctx.save();
    ctx.rotate(frame * 0.012);
    // 八边形能量罩：与“切角几何”语言一致
    const pts: Pt[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      pts.push([Math.cos(a) * 48, Math.sin(a) * 48]);
    }
    poly(ctx, pts);
    ctx.fillStyle = `rgba(56, 225, 241, ${0.07 + pulse * 0.05})`;
    ctx.fill();
    ctx.setLineDash([9, 7]);
    ctx.strokeStyle = `rgba(56, 225, 241, ${pulse})`;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  const flashing = p.hitFlashTimer > 0;
  if (p.invincibleTimer > 0 && Math.floor(frame / 4) % 2 === 0) ctx.globalAlpha = 0.4;

  const accent = flashing
    ? THUNDER_PALETTE.crimson
    : p.weaponType === 'LASER'
      ? THUNDER_PALETTE.cyan
      : p.weaponType === 'FLAME'
        ? '#FB923C'
        : '#7DD3FC';

  // 尾焰（先画，压在机身下面）
  const flicker = (Math.sin(frame * 0.55) + Math.sin(frame * 1.6)) * 0.5;
  [-6, 6].forEach((ex) => {
    const len = 13 + flicker * 3 + (p.weaponLevel >= 2 ? 3 : 0);
    const g = ctx.createLinearGradient(0, 17, 0, 17 + len);
    g.addColorStop(0, accent);
    g.addColorStop(1, 'rgba(56, 225, 241, 0)');
    poly(ctx, [[ex - 2.6, 17], [ex + 2.6, 17], [ex, 17 + len]]);
    ctx.fillStyle = g;
    ctx.fill();
  });

  const hullFill = flashing
    ? '#FFE2E6'
    : verticalGradient(ctx, -32, 24, [[0, '#F4FBFF'], [0.55, '#CFE9F7'], [1, '#8FB4C9']]);
  const wingFill = flashing ? '#C81E3C' : verticalGradient(ctx, 2, 22, [[0, '#3D5B76'], [1, '#22384F']]);

  // 中央机身（切角箭形）
  fillPoly(ctx, [
    [0, -32],
    [7, -16],
    [10, -2],
    [8, 16],
    [4.5, 22],
    [-4.5, 22],
    [-8, 16],
    [-10, -2],
    [-7, -16],
  ], hullFill, 2);

  // 后掠机翼
  fillPoly(ctx, [[8, 1], [31, 15], [26, 22], [9, 19]], wingFill, 2);
  fillPoly(ctx, [[-8, 1], [-31, 15], [-26, 22], [-9, 19]], wingFill, 2);

  // 机翼前缘冷光条
  ctx.strokeStyle = flashing ? '#FFE4E8' : 'rgba(125, 211, 252, 0.9)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(9, 2.5);
  ctx.lineTo(29, 15);
  ctx.moveTo(-9, 2.5);
  ctx.lineTo(-29, 15);
  ctx.stroke();

  // 双引擎喷口
  fillPoly(ctx, [[-9, 14], [-3.5, 14], [-3.5, 19], [-9, 19]], flashing ? '#FFFFFF' : '#0D1B29', 1);
  fillPoly(ctx, [[3.5, 14], [9, 14], [9, 19], [3.5, 19]], flashing ? '#FFFFFF' : '#0D1B29', 1);

  // 翼尖警示条纹
  fillPoly(ctx, [[26, 15.5], [30, 17.4], [28.6, 20.6], [24.6, 18.6]], THUNDER_PALETTE.amber, 1.2);
  fillPoly(ctx, [[-26, 15.5], [-30, 17.4], [-28.6, 20.6], [-24.6, 18.6]], THUNDER_PALETTE.amber, 1.2);

  // 座舱
  poly(ctx, [[0, -16], [5, -3], [0, 4], [-5, -3]]);
  ctx.fillStyle = flashing ? '#FFF1F2' : '#1FB6D4';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-2.6, -9);
  ctx.lineTo(0, -2);
  ctx.lineTo(-1.4, 1.6);
  ctx.strokeStyle = 'rgba(240, 252, 255, 0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 机炮口
  fillPoly(ctx, [[0, -32], [2.4, -24], [0, -22], [-2.4, -24]], flashing ? '#FFFFFF' : accent, 1);

  // 武器等级标识（取代原先黄色圆点）
  if (p.weaponLevel >= 2) {
    fillPoly(ctx, [[20, 13], [24, 15], [23, 18], [19, 16]], THUNDER_PALETTE.amber, 1);
    fillPoly(ctx, [[-20, 13], [-24, 15], [-23, 18], [-19, 16]], THUNDER_PALETTE.amber, 1);
  }
  if (p.weaponLevel >= 3) {
    fillPoly(ctx, [[0, -23], [3.2, -18], [0, -14], [-3.2, -18]], THUNDER_PALETTE.amber, 1);
  }

  ctx.restore();
};

// --- 敌机 ---
const drawBasicDrone = (ctx: CanvasRenderingContext2D, e: ThunderEnemyVisual) => {
  const hw = e.width / 2;
  const hh = e.height / 2;
  const flash = !!e.hitFlash && e.hitFlash > 0;
  const body = flash ? '#FFFFFF' : '#E0354E';

  // 主翼：宽三角箭形 + 浅缺口，保证 35px 下仍是实心块面而非空心描边
  fillPoly(ctx, [
    [0, hh],
    [hw, -hh * 0.86],
    [0, -hh * 0.46],
    [-hw, -hh * 0.86],
  ], body, 1.4);

  // 装甲板（收窄，避免遮住大部分红色机体）
  poly(ctx, [[0, hh * 0.32], [hw * 0.34, -hh * 0.34], [0, -hh * 0.06], [-hw * 0.34, -hh * 0.34]]);
  ctx.fillStyle = flash ? 'rgba(255,255,255,0.5)' : 'rgba(60, 10, 24, 0.55)';
  ctx.fill();
  ctx.strokeStyle = flash ? INK : 'rgba(255, 196, 61, 0.5)';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 单眼传感器
  fillCircle(ctx, 0, hh * 0.2, Math.max(2.4, hw * 0.16), flash ? '#FFB3BC' : THUNDER_PALETTE.amber, 1.2);
  fillCircle(ctx, 0, hh * 0.2, Math.max(1.1, hw * 0.06), '#FFFDF2', 0);
};

const drawSpeedDart = (ctx: CanvasRenderingContext2D, e: ThunderEnemyVisual) => {
  const hw = e.width / 2;
  const hh = e.height / 2;
  const flash = !!e.hitFlash && e.hitFlash > 0;
  const body = flash ? '#FFFFFF' : '#F6C945';

  fillPoly(ctx, [
    [0, hh],
    [hw, -hh * 0.55],
    [0, -hh],
    [-hw, -hh * 0.55],
  ], body, 1.0);

  // 中央脊线
  fillPoly(ctx, [[0, hh * 0.72], [2, -hh * 0.5], [-2, -hh * 0.5]], flash ? '#FFE4E8' : '#3A2A08', 1);

  // 侧推进器
  fillCircle(ctx, -hw * 0.58, -hh * 0.44, Math.max(1.4, hw * 0.09), '#38E1F1', 0.8);
  fillCircle(ctx, hw * 0.58, -hh * 0.44, Math.max(1.4, hw * 0.09), '#38E1F1', 0.8);
};

const drawTankFortress = (ctx: CanvasRenderingContext2D, e: ThunderEnemyVisual) => {
  const hw = e.width / 2;
  const hh = e.height / 2;
  const flash = !!e.hitFlash && e.hitFlash > 0;
  const body = flash ? '#FFFFFF' : '#35506B';

  fillPoly(ctx, [
    [0, -hh],
    [hw * 0.72, -hh * 0.9],
    [hw, -hh * 0.12],
    [hw * 0.72, hh * 0.78],
    [0, hh],
    [-hw * 0.72, hh * 0.78],
    [-hw, -hh * 0.12],
    [-hw * 0.72, -hh * 0.9],
  ], body, 2.2);

  // 装甲分割线
  ctx.strokeStyle = flash ? 'rgba(4,10,20,0.6)' : 'rgba(126, 168, 200, 0.55)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.62, -hh * 0.32);
  ctx.lineTo(hw * 0.62, -hh * 0.32);
  ctx.moveTo(-hw * 0.68, hh * 0.3);
  ctx.lineTo(hw * 0.68, hh * 0.3);
  ctx.stroke();

  // 警示灯带
  poly(ctx, [[-hw * 0.7, -hh * 0.06], [hw * 0.7, -hh * 0.06], [hw * 0.62, hh * 0.08], [-hw * 0.62, hh * 0.08]]);
  ctx.fillStyle = flash ? '#FFE4E8' : 'rgba(255, 77, 94, 0.85)';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 双炮管
  [-1, 1].forEach((dir) => {
    const bx = dir * hw * 0.3;
    fillPoly(ctx, [[bx - 3, hh * 0.4], [bx + 3, hh * 0.4], [bx + 2.2, hh * 0.92], [bx - 2.2, hh * 0.92]], flash ? '#FFD9DE' : '#0B1725', 1.2);
  });

  // 核心炮塔
  fillCircle(ctx, 0, hh * 0.1, Math.max(3.4, hw * 0.16), flash ? '#FFE4E8' : THUNDER_PALETTE.crimson, 1.4);
  fillCircle(ctx, 0, hh * 0.1, Math.max(1.4, hw * 0.065), '#FFF6E8', 0);

  // 血量条（保持原位置：机体上方）
  const pct = Math.max(0, (e.hp || 0) / (e.maxHp || 1));
  chamferRectPath(ctx, -hw, -hh - 12, e.width, 6, 2);
  ctx.fillStyle = 'rgba(4, 10, 20, 0.75)';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (pct > 0) {
    chamferRectPath(ctx, -hw + 1, -hh - 11, Math.max(2, (e.width - 2) * pct), 4, 1.5);
    ctx.fillStyle = pct > 0.5 ? '#4ADE80' : THUNDER_PALETTE.amber;
    ctx.fill();
  }
};

export const drawEnemyShip = (ctx: CanvasRenderingContext2D, e: ThunderEnemyVisual) => {
  ctx.save();
  ctx.translate(e.x, e.y);
  if (e.enemyType === 'SPEED') drawSpeedDart(ctx, e);
  else if (e.enemyType === 'TANK') drawTankFortress(ctx, e);
  else drawBasicDrone(ctx, e);
  ctx.restore();
};

// --- Boss ---
export const drawBossShip = (ctx: CanvasRenderingContext2D, boss: ThunderEnemyVisual, frame: number) => {
  ctx.save();
  ctx.translate(boss.x, boss.y);
  const hw = boss.width / 2;
  const hh = boss.height / 2;
  const flash = !!boss.hitFlash && boss.hitFlash > 0;

  // 主舰体：宽翼母舰剪影
  fillPoly(ctx, [
    [0, hh],
    [hw * 0.68, hh * 0.34],
    [hw, -hh * 0.1],
    [hw * 0.76, -hh * 0.5],
    [hw * 0.26, -hh * 0.76],
    [0, -hh * 0.68],
    [-hw * 0.26, -hh * 0.76],
    [-hw * 0.76, -hh * 0.5],
    [-hw, -hh * 0.1],
    [-hw * 0.68, hh * 0.34],
  ], flash ? '#FFFFFF' : verticalGradient(ctx, -hh, hh, [[0, '#241540'], [1, '#5B3AA8']]), 3);

  // 两侧武器舱
  [-1, 1].forEach((dir) => {
    const cx = dir * hw * 0.72;
    fillCircle(ctx, cx, -hh * 0.18, Math.max(8, hw * 0.13), flash ? '#FFE4E8' : '#2B1A52', 1.8);
    fillCircle(ctx, cx, -hh * 0.18, Math.max(3.2, hw * 0.055), flash ? '#FFFFFF' : THUNDER_PALETTE.violet, 1);
  });

  // 装甲分割
  poly(ctx, [[-hw * 0.62, hh * 0.14], [hw * 0.62, hh * 0.14], [hw * 0.5, hh * 0.4], [-hw * 0.5, hh * 0.4]]);
  ctx.fillStyle = flash ? 'rgba(255,255,255,0.5)' : 'rgba(10, 6, 26, 0.5)';
  ctx.fill();
  ctx.strokeStyle = flash ? INK : 'rgba(192, 132, 252, 0.5)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 反应堆核心（取代原先的红色圆球）
  const coreR = Math.max(22, hw * 0.3);
  const coreGrad = ctx.createRadialGradient(0, 0, coreR * 0.15, 0, 0, coreR);
  coreGrad.addColorStop(0, '#FFFFFF');
  coreGrad.addColorStop(0.35, flash ? '#FFE4E8' : '#F0ABFC');
  coreGrad.addColorStop(1, flash ? '#FFFFFF' : '#7E22CE');
  fillCircle(ctx, 0, 0, coreR, coreGrad, 2);
  ctx.save();
  ctx.rotate(frame * 0.03);
  ctx.setLineDash([7, 9]);
  ctx.strokeStyle = THUNDER_PALETTE.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, coreR + 6, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // 舰艏警示灯
  for (let i = -2; i <= 2; i++) {
    const x = i * hw * 0.22;
    fillPoly(ctx, [[x - 3, hh * 0.66], [x + 3, hh * 0.66], [x, hh * 0.78]], flash ? '#FFFFFF' : THUNDER_PALETTE.amber, 0.9);
  }

  ctx.restore();
};

// --- 玩家子弹 ---
export const drawPlayerBullet = (
  ctx: CanvasRenderingContext2D,
  b: ThunderBulletVisual,
  weaponType: ThunderWeapon,
  frame: number,
) => {
  ctx.save();
  const cx = b.x;
  const cy = b.y + b.height / 2;
  const hw = Math.max(2, b.width / 2);
  const hh = Math.max(4, b.height / 2);
  const tint = b.color || '#FACC15';

  if (weaponType === 'LASER') {
    // 能量光束：暗色外框 + 冷白核心 + 青色侧焰
    const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.height);
    g.addColorStop(0, 'rgba(56, 225, 241, 0)');
    g.addColorStop(0.18, '#22D3EE');
    g.addColorStop(0.5, '#F0FDFF');
    g.addColorStop(0.85, '#22D3EE');
    g.addColorStop(1, 'rgba(56, 225, 241, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - hw, b.y, hw * 2, b.height);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.strokeRect(cx - hw, b.y, hw * 2, b.height);
    // 束流分隔节
    ctx.fillStyle = 'rgba(4, 10, 20, 0.55)';
    for (let y = b.y + 6 + (frame % 8); y < b.y + b.height; y += 14) {
      ctx.fillRect(cx - hw + 1, y, Math.max(2, b.width - 2), 2);
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(cx - Math.max(1, hw * 0.28), b.y + 2, Math.max(2, hw * 0.56), b.height - 4);
  } else if (weaponType === 'FLAME') {
    // 等离子火团：外焰 / 内焰 / 白核，带轻微抖动
    const wob = Math.sin(frame * 0.4 + b.x) * 1.4;
    // 手绘辉光（避免 shadowBlur 带来的性能开销）
    fillCircle(ctx, cx, cy, hw * 1.35, 'rgba(251, 146, 60, 0.2)', 0);
    fillCircle(ctx, cx + wob * 0.4, cy, hw, 'rgba(249, 115, 22, 0.88)', 1.4);
    fillCircle(ctx, cx + wob * 0.7, cy - 1, hw * 0.66, '#FDBA74', 0);
    fillCircle(ctx, cx + wob, cy - 2, hw * 0.34, '#FFF7ED', 0);
    // 火舌
    poly(ctx, [[cx - hw * 0.5, cy + hw * 0.3], [cx + wob, cy - hw * 1.5], [cx + hw * 0.5, cy + hw * 0.3]]);
    ctx.fillStyle = 'rgba(251, 146, 60, 0.7)';
    ctx.fill();
  } else {
    // 能量弹：切角菱形弹体 + 冷白核心，取代黄色矩形
    const trail = ctx.createLinearGradient(0, cy, 0, cy + hh + 10);
    trail.addColorStop(0, 'rgba(250, 204, 21, 0.55)');
    trail.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = trail;
    poly(ctx, [[cx - hw * 0.7, cy], [cx + hw * 0.7, cy], [cx, cy + hh + 9]]);
    ctx.fill();

    fillPoly(ctx, [
      [cx, cy - hh - 3],
      [cx + hw * 1.35, cy - hh * 0.15],
      [cx + hw * 0.55, cy + hh],
      [cx, cy + hh * 0.6],
      [cx - hw * 0.55, cy + hh],
      [cx - hw * 1.35, cy - hh * 0.15],
    ], tint, 1.4);

    poly(ctx, [
      [cx, cy - hh * 0.42],
      [cx + hw * 0.4, cy],
      [cx, cy + hh * 0.5],
      [cx - hw * 0.4, cy],
    ]);
    ctx.fillStyle = '#FFFDF0';
    ctx.fill();
    ctx.strokeStyle = 'rgba(4, 10, 20, 0.6)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
};

// --- 敌方子弹 ---
export const drawEnemyBullet = (ctx: CanvasRenderingContext2D, b: ThunderBulletVisual, frame: number) => {
  const cx = b.x;
  const cy = b.y + b.height / 2;
  const r = Math.max(3, b.width / 2);
  const tint = b.color === '#c026d3' ? '#D946EF' : '#E879F9';
  const glow = b.color === '#c026d3' ? 'rgba(217, 70, 239, 0.22)' : 'rgba(232, 121, 249, 0.22)';

  ctx.save();
  // 手绘辉光，替代 shadowBlur
  fillCircle(ctx, cx, cy, r * 1.7, glow, 0);

  // 十字能量尖刺
  ctx.strokeStyle = tint;
  ctx.lineWidth = Math.max(1.2, r * 0.22);
  ctx.beginPath();
  ctx.moveTo(cx - r * 1.55, cy);
  ctx.lineTo(cx + r * 1.55, cy);
  ctx.moveTo(cx, cy - r * 1.55);
  ctx.lineTo(cx, cy + r * 1.55);
  ctx.stroke();

  const g = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
  g.addColorStop(0, '#FFF0FF');
  g.addColorStop(0.45, tint);
  g.addColorStop(1, '#5B0E7A');
  fillCircle(ctx, cx, cy, r, g, 1.3);
  fillCircle(ctx, cx, cy, Math.max(1, r * 0.22), '#FFFFFF', 0);

  // 拖尾
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = tint;
  poly(ctx, [[cx - r * 0.6, cy - r], [cx + r * 0.6, cy - r], [cx, cy - r * 1.9]]);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.restore();
};

// --- 道具 / 增益 ---
const drawBuffGlyph = (ctx: CanvasRenderingContext2D, type: ThunderBuffType, scale: number) => {
  const s = scale;
  ctx.strokeStyle = INK;
  ctx.fillStyle = INK;
  ctx.lineWidth = 2;

  if (type === 'HEAL') {
    // 医疗十字
    poly(ctx, [[-3 * s, -10 * s], [3 * s, -10 * s], [3 * s, -3 * s], [10 * s, -3 * s], [10 * s, 3 * s], [3 * s, 3 * s], [3 * s, 10 * s], [-3 * s, 10 * s], [-3 * s, 3 * s], [-10 * s, 3 * s], [-10 * s, -3 * s], [-3 * s, -3 * s]]);
    ctx.fill();
  } else if (type === 'SHIELD') {
    // 护盾
    poly(ctx, [[0, -11 * s], [9 * s, -6 * s], [8 * s, 4 * s], [0, 11 * s], [-8 * s, 4 * s], [-9 * s, -6 * s]]);
    ctx.fill();
    poly(ctx, [[0, -6 * s], [4 * s, -3.4 * s], [3.5 * s, 2 * s], [0, 5 * s], [-3.5 * s, 2 * s], [-4 * s, -3.4 * s]]);
    ctx.fillStyle = '#DCFCE7';
    ctx.fill();
  } else if (type === 'WEAPON_SPREAD') {
    // 三向散射
    [-1, 0, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(dir * 5 * s, 8 * s);
      ctx.lineTo(dir * 9 * s, -7 * s);
      ctx.stroke();
      poly(ctx, [[dir * 9 * s, -10 * s], [dir * 11 * s, -4 * s], [dir * 6 * s, -5 * s]]);
      ctx.fill();
    });
  } else if (type === 'WEAPON_LASER') {
    // 单束激光
    poly(ctx, [[-2.4 * s, 10 * s], [2.4 * s, 10 * s], [2.4 * s, -4 * s], [6 * s, -10 * s], [-6 * s, -10 * s], [-2.4 * s, -4 * s]]);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-1.2 * s, 5 * s);
    ctx.lineTo(1.2 * s, 5 * s);
    ctx.strokeStyle = '#E0F7FF';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    // 火焰
    poly(ctx, [[0, 11 * s], [-8 * s, 2 * s], [-6 * s, -5 * s], [-1 * s, -10 * s], [1 * s, -4 * s], [5 * s, -6 * s], [8 * s, 2 * s]]);
    ctx.fill();
    poly(ctx, [[0, 6 * s], [-3 * s, 1 * s], [0, -4 * s], [3 * s, 1 * s]]);
    ctx.fillStyle = '#FFE8CC';
    ctx.fill();
  }
};

export const drawBuffPod = (ctx: CanvasRenderingContext2D, buff: ThunderBuffVisual, frame: number) => {
  ctx.save();
  ctx.translate(buff.x, buff.y);

  const theme: Record<ThunderBuffType, string> = {
    HEAL: THUNDER_PALETTE.heal,
    SHIELD: THUNDER_PALETTE.shield,
    WEAPON_SPREAD: THUNDER_PALETTE.amber,
    WEAPON_LASER: THUNDER_PALETTE.cyan,
    WEAPON_FLAME: '#FB923C',
  };
  const accent = theme[buff.buffType];

  if (buff.isDropped) {
    // 玩家掉落物：琥珀色旋转虚线环
    ctx.save();
    ctx.rotate(frame * 0.05);
    ctx.setLineDash([6, 6]);
    ctx.strokeStyle = THUNDER_PALETTE.amber;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (Math.PI / 4) * i;
      const x = Math.cos(a) * 27;
      const y = Math.sin(a) * 27;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 六边形能量舱
  const hex: Pt[] = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (Math.PI / 3) * i;
    hex.push([Math.cos(a) * 22, Math.sin(a) * 22]);
  }
  fillPoly(ctx, hex, verticalGradient(ctx, -22, 22, [[0, '#F8FDFF'], [1, '#DDEFF8']]), 2);

  // 类别色内环
  ctx.save();
  ctx.scale(0.78, 0.78);
  poly(ctx, hex);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.scale(0.82, 0.82);
  drawBuffGlyph(ctx, buff.buffType, 0.95);
  ctx.restore();

  ctx.restore();
};

// --- 粒子 / 爆炸反馈 ---
export const drawParticle = (ctx: CanvasRenderingContext2D, pt: ThunderParticleVisual, frame: number) => {
  if (pt.text) {
    ctx.globalAlpha = Math.max(0, Math.min(1, pt.life / 30));
    ctx.font = 'bold 24px "Segoe UI", "PingFang SC", sans-serif';
    ctx.fillStyle = pt.color;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK;
    ctx.strokeText(pt.text, pt.x, pt.y);
    ctx.fillText(pt.text, pt.x, pt.y);
    ctx.globalAlpha = 1;
    return;
  }

  if (pt.kind === 'ring') {
    const maxLife = pt.maxLife || 18;
    const t = Math.min(1, Math.max(0, 1 - pt.life / maxLife));
    const r = pt.size * (0.2 + t * 0.8);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 0.85 - t * 0.85);
    ctx.translate(pt.x, pt.y);
    ctx.rotate(t * 0.5);
    // 六边形冲击波，与整体切角语言一致
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = THUNDER_PALETTE.halo;
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = pt.color;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }

  // 火花：菱形碎屑，按生命值旋转、收缩
  const alpha = Math.max(0, Math.min(1, pt.life / 22));
  const size = Math.max(1, pt.size);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(pt.x, pt.y);
  ctx.rotate(frame * 0.08 + pt.x * 0.01);
  poly(ctx, [[0, -size * 1.6], [size * 0.55, 0], [0, size * 1.6], [-size * 0.55, 0]]);
  ctx.fillStyle = pt.color;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.restore();
  ctx.globalAlpha = 1;
};

// --- HUD ---
const drawEnergyCell = (ctx: CanvasRenderingContext2D, x: number, y: number, filled: boolean, frame: number) => {
  const w = 24;
  const h = 17;
  chamferRectPath(ctx, x - w / 2, y - h / 2, w, h, 5);
  if (filled) {
    const g = ctx.createLinearGradient(0, y - h / 2, 0, y + h / 2);
    g.addColorStop(0, '#9BF3FF');
    g.addColorStop(0.55, THUNDER_PALETTE.cyan);
    g.addColorStop(1, THUNDER_PALETTE.cyanDeep);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = '#0A1724';
  }
  ctx.fill();
  ctx.strokeStyle = filled ? THUNDER_PALETTE.halo : '#3B556E';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  if (filled) {
    // 电池折线，呼应“能量单元”
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x - 4, y - 5);
    ctx.lineTo(x, y - 1);
    ctx.lineTo(x - 3, y + 1);
    ctx.lineTo(x + 4, y + 5);
    ctx.stroke();
    const pulse = 0.35 + Math.sin(frame * 0.12 + x) * 0.12;
    ctx.fillStyle = `rgba(255, 255, 255, ${pulse})`;
    ctx.fillRect(x - 2, y - h / 2 + 2, 4, 2);
  } else {
    ctx.strokeStyle = '#2C4158';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 6, y);
    ctx.lineTo(x + 6, y);
    ctx.stroke();
  }
};

const drawWeaponIcon = (ctx: CanvasRenderingContext2D, type: ThunderWeapon, isScatter: boolean, x: number, y: number, color: string) => {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.8;
  if (type === 'LASER') {
    poly(ctx, [[-1.8, 7], [1.8, 7], [1.8, -3], [4.5, -7], [-4.5, -7], [-1.8, -3]]);
    ctx.fill();
  } else if (type === 'FLAME') {
    poly(ctx, [[0, 7], [-5, 1], [-4, -3], [0, -7], [4, -3], [5, 1]]);
    ctx.fill();
    ctx.fillStyle = '#FFE8CC';
    poly(ctx, [[0, 3], [-2, 0], [0, -3], [2, 0]]);
    ctx.fill();
  } else if (isScatter) {
    [-1, 0, 1].forEach((dir) => {
      ctx.beginPath();
      ctx.moveTo(dir * 2.5, 6);
      ctx.lineTo(dir * 5.5, -5);
      ctx.stroke();
      poly(ctx, [[dir * 5.5, -7], [dir * 7, -3], [dir * 4, -3.5]]);
      ctx.fill();
    });
  } else {
    poly(ctx, [[-1.6, 7], [1.6, 7], [1.6, -4], [0, -8], [-1.6, -4]]);
    ctx.fill();
  }
  ctx.restore();
};

export const drawThunderHud = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  state: ThunderHudState,
  frame: number,
) => {
  const hp = state.player.hp || 0;
  const maxHp = state.player.maxHp || 5;
  const panelW = 200;
  const panelH = 70;
  const startY = 80;

  // 1. 底板：切角仪表盘
  chamferRectPath(ctx, 10, startY, panelW, panelH, 12);
  const panelGrad = ctx.createLinearGradient(0, startY, 0, startY + panelH);
  panelGrad.addColorStop(0, THUNDER_PALETTE.panelTop);
  panelGrad.addColorStop(1, THUNDER_PALETTE.panelBottom);
  ctx.fillStyle = panelGrad;
  ctx.fill();
  ctx.strokeStyle = 'rgba(234, 247, 255, 0.18)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.strokeStyle = '#1B3047';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // 左侧能量指示条 + 切角高光
  ctx.fillStyle = THUNDER_PALETTE.cyan;
  ctx.fillRect(10, startY + 14, 3, panelH - 28);
  ctx.fillStyle = 'rgba(56, 225, 241, 0.35)';
  ctx.fillRect(13, startY + 14, 1, panelH - 28);

  // 2. 文字标签
  ctx.fillStyle = THUNDER_PALETTE.text;
  ctx.font = 'bold 14px "Segoe UI", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(`PLAYER HP  ${hp}/${maxHp}`, 25, startY + 10);

  // 3. 能量单元（取代 ❤️ / 🖤 emoji）
  for (let i = 0; i < maxHp; i++) {
    drawEnergyCell(ctx, 35 + i * 32, startY + 45, i < hp, frame);
  }

  // 4. Boss 血条
  if (state.phase === 'BOSS_FIGHT' && state.boss) {
    const boss = state.boss;
    const barW = w * 0.6;
    const barH = 20;
    const barX = (w - barW) / 2;
    // 窄屏（手机）时下移到武器徽章下方，避免 HUD 互相重叠
    const barY = w < 600 ? 200 : 90;

    chamferRectPath(ctx, barX - 6, barY - 6, barW + 12, barH + 12, 8);
    ctx.fillStyle = 'rgba(4, 10, 20, 0.85)';
    ctx.fill();
    ctx.strokeStyle = THUNDER_PALETTE.halo;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    const pct = Math.max(0, (boss.hp || 0) / (boss.maxHp || 1));
    if (pct > 0) {
      chamferRectPath(ctx, barX, barY, barW * pct, barH, 5);
      const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
      grad.addColorStop(0, '#FF7A88');
      grad.addColorStop(0.5, THUNDER_PALETTE.crimson);
      grad.addColorStop(1, '#7F1D1D');
      ctx.fillStyle = grad;
      ctx.fill();
      // 血条内的斜纹刻度
      ctx.save();
      ctx.beginPath();
      ctx.rect(barX, barY, barW * pct, barH);
      ctx.clip();
      ctx.strokeStyle = 'rgba(4, 10, 20, 0.35)';
      ctx.lineWidth = 2;
      for (let x = barX - barH; x < barX + barW; x += 12) {
        ctx.beginPath();
        ctx.moveTo(x, barY + barH);
        ctx.lineTo(x + barH, barY);
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1;
    chamferRectPath(ctx, barX, barY, barW, barH, 5);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 15px "Segoe UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 4;
    ctx.fillText('BOSS', w / 2, barY + barH / 2);
    ctx.shadowBlur = 0;
  }

  // 5. 武器状态徽章
  const isScatter = state.player.weaponType === 'NORMAL' && state.player.weaponLevel > 1;
  const weaponName = isScatter ? 'SCATTER' : state.player.weaponType;
  const levelText = state.player.weaponLevel > 1 ? `LV.${state.player.weaponLevel}` : '';
  if (weaponName !== 'NORMAL' || levelText) {
    // 放在 HP 面板正下方（同时避开右上角悬浮按钮与 Boss 血条）
    const compact = w < 600;
    const badgeW = compact ? 110 : 142;
    const bx = 10;
    const by = startY + 78;
    chamferRectPath(ctx, bx, by, badgeW, 32, 8);
    ctx.fillStyle = 'rgba(10, 21, 34, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(234, 247, 255, 0.5)';
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.stroke();

    const accent = state.player.weaponType === 'LASER' ? THUNDER_PALETTE.cyan : state.player.weaponType === 'FLAME' ? '#FB923C' : THUNDER_PALETTE.amber;
    drawWeaponIcon(ctx, state.player.weaponType, isScatter, bx + (compact ? 17 : 21), by + 16, accent);

    ctx.fillStyle = accent;
    ctx.font = compact ? 'bold 11px "Segoe UI", "PingFang SC", sans-serif' : 'bold 12px "Segoe UI", "PingFang SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${weaponName} ${levelText}`, bx + badgeW * 0.63, by + 16);
  }
};

// --- Boss 警告横幅（取代 ⚠️ emoji）---
const drawWarningTriangle = (ctx: CanvasRenderingContext2D, x: number, y: number, size: number) => {
  ctx.save();
  ctx.translate(x, y);
  poly(ctx, [[0, -size], [size, size * 0.72], [-size, size * 0.72]]);
  ctx.fillStyle = THUNDER_PALETTE.amber;
  ctx.fill();
  ctx.strokeStyle = HALO;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = INK;
  ctx.fillRect(-1.6, -size * 0.34, 3.2, size * 0.5);
  ctx.fillRect(-1.6, size * 0.3, 3.2, 3.2);
  ctx.restore();
};

export const drawWarningBanner = (ctx: CanvasRenderingContext2D, w: number, h: number, frame: number) => {
  const bandY = h / 2 - 60;
  ctx.fillStyle = 'rgba(4, 10, 20, 0.82)';
  ctx.fillRect(0, bandY, w, 120);

  // 上下警戒斜纹
  const stripeW = 26;
  for (let x = -stripeW; x < w + stripeW; x += stripeW * 2) {
    ctx.fillStyle = 'rgba(255, 196, 61, 0.7)';
    poly(ctx, [[x, bandY], [x + stripeW * 0.6, bandY], [x + stripeW * 0.6 - 14, bandY + 8], [x - 14, bandY + 8]]);
    ctx.fill();
    poly(ctx, [[x, bandY + 112], [x + stripeW * 0.6, bandY + 112], [x + stripeW * 0.6 - 14, bandY + 120], [x - 14, bandY + 120]]);
    ctx.fill();
  }

  const blink = Math.floor(frame / 10) % 2 === 0;
  ctx.globalAlpha = blink ? 1 : 0.55;

  const triOffset = Math.min(w * 0.5 - 34, 190);
  drawWarningTriangle(ctx, w / 2 - triOffset, h / 2, 18);
  drawWarningTriangle(ctx, w / 2 + triOffset, h / 2, 18);

  ctx.fillStyle = THUNDER_PALETTE.crimson;
  ctx.font = 'bold 48px "Segoe UI", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.7)';
  ctx.shadowBlur = 6;
  ctx.fillText('WARNING', w / 2, h / 2);
  ctx.shadowBlur = 0;
  ctx.globalAlpha = 1;
};
