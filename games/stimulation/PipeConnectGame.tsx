import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameComponentProps } from '../../types';
import { renderCommonBackground } from '../../utils/visualRendering';
import { playSound } from '../../utils/gameUtils';
import { PIPE_THEME, PipeState } from './pipeTheme';

interface PipeNode {
  row: number;
  col: number;
  connections: string[]; // 'top','right','bottom','left'
  type: 'straight' | 'curve' | 'tee' | 'cross' | 'end';
}

type Direction = 'top' | 'right' | 'bottom' | 'left';
const OPPOSITE: Record<Direction, Direction> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };
const DIR_DELTA: Record<Direction, [number, number]> = { top: [-1, 0], right: [0, 1], bottom: [1, 0], left: [0, -1] };
const DIR_VEC: Record<Direction, [number, number]> = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] };

// ---------------------------------------------------------------------------
// 布局
// ---------------------------------------------------------------------------
interface PipeLayout {
  rows: number;
  cols: number;
  cellSize: number;
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  headerH: number;
  panelPad: number;
  tileRadius: number;
  legendInHeader: boolean;
}

const computeLayout = (width: number, height: number, rows: number, cols: number): PipeLayout => {
  // 窄屏时给右上角的“背景刺激设置”悬浮按钮留出空间
  const topOffset = Math.max(70, height * 0.09, width <= 520 ? 138 : 0);
  const bottomReserve = Math.max(64, height * 0.09);
  const sidePad = Math.max(10, width * 0.015);
  const panelPad = Math.min(16, Math.max(8, width * 0.012));
  const headerH = Math.min(36, Math.max(28, width * 0.028));

  const availW = width - sidePad * 2 - panelPad * 2;
  const availH = height - topOffset - bottomReserve - headerH - panelPad * 2;
  const cellSize = Math.max(20, Math.min(availW / cols, availH / rows));

  const gridW = cellSize * cols;
  const gridH = cellSize * rows;
  const boardW = gridW + panelPad * 2;
  const boardH = headerH + panelPad * 2 + gridH;
  const boardX = (width - boardW) / 2;
  // 棋盘在剩余空间内尽量垂直居中
  const spareY = Math.max(0, height - topOffset - bottomReserve - boardH);
  const boardY = topOffset + spareY / 2;
  const gridX = boardX + panelPad;
  const gridY = boardY + headerH + panelPad;

  return {
    rows, cols, cellSize,
    gridX, gridY, gridW, gridH,
    boardX, boardY, boardW, boardH,
    headerH, panelPad,
    tileRadius: cellSize * 0.11,
    legendInHeader: boardX + boardW <= width - 96,
  };
};

// ---------------------------------------------------------------------------
// 背景 / 面板 / 水管精灵 缓存
// ---------------------------------------------------------------------------
interface CanvasCache {
  key: string;
  canvas: HTMLCanvasElement;
}

interface BoardCache extends CanvasCache {
  pad: number;
}

interface Bubble {
  x: number;
  r: number;
  speed: number;
  swing: number;
  phase: number;
  alpha: number;
}

interface BubbleCache {
  key: string;
  list: Bubble[];
}

const seededRandom = (seed: number) => {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

// 静态花园场景：只绘制一次，之后每帧贴图，避免大图流动带来的掉帧
const buildScene = (w: number, h: number, dpr: number): HTMLCanvasElement => {
  const scene = PIPE_THEME.scene;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * dpr);
  canvas.height = Math.ceil(h * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);
  const minDim = Math.min(w, h);

  // 天空渐变
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, scene.skyTop);
  sky.addColorStop(0.46, scene.skyMid);
  sky.addColorStop(0.82, scene.skyBottom);
  sky.addColorStop(1, scene.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // 暖阳光晕（右上）
  const sunX = w * 0.83;
  const sunY = h * 0.07;
  const sunR = minDim * 0.62;
  const sun = ctx.createRadialGradient(sunX, sunY, 0, sunX, sunY, sunR);
  sun.addColorStop(0, scene.sunCore);
  sun.addColorStop(0.3, scene.sun);
  sun.addColorStop(1, 'rgba(255, 244, 214, 0)');
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // 柔光云
  const cloudGrad = (r: number) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    g.addColorStop(0, scene.cloud);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    return g;
  };
  const clouds = [
    { x: 0.13, y: 0.15, r: 0.13, s: 0.5 },
    { x: 0.33, y: 0.09, r: 0.08, s: 0.45 },
    { x: 0.62, y: 0.16, r: 0.15, s: 0.55 },
    { x: 0.9, y: 0.3, r: 0.09, s: 0.4 },
  ];
  for (const c of clouds) {
    const r = minDim * c.r;
    ctx.save();
    ctx.translate(w * c.x, h * c.y);
    ctx.scale(1, 0.5);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = cloudGrad(r);
    ctx.fill();
    ctx.restore();
  }

  // 远景丘陵
  ctx.beginPath();
  ctx.moveTo(0, h * 0.9);
  ctx.bezierCurveTo(w * 0.22, h * 0.7, w * 0.4, h * 0.92, w * 0.58, h * 0.8);
  ctx.bezierCurveTo(w * 0.76, h * 0.69, w * 0.9, h * 0.86, w, h * 0.78);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fillStyle = scene.hillFar;
  ctx.fill();

  // 近景丘陵
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.moveTo(0, h * 0.99);
  ctx.bezierCurveTo(w * 0.3, h * 0.86, w * 0.52, h * 0.97, w * 0.72, h * 0.9);
  ctx.bezierCurveTo(w * 0.86, h * 0.85, w * 0.95, h * 0.94, w, h * 0.91);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fillStyle = scene.hillNear;
  ctx.fill();

  // 两侧叶片点缀
  const drawLeaf = (x: number, y: number, angle: number, len: number, alphaScale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.globalAlpha = alphaScale;
    ctx.beginPath();
    ctx.ellipse(0, 0, len, len * 0.42, 0, 0, Math.PI * 2);
    ctx.fillStyle = scene.leaf;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-len * 0.85, 0);
    ctx.lineTo(len * 0.85, 0);
    ctx.strokeStyle = scene.leafVein;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  };
  const leafSize = minDim * 0.075;
  drawLeaf(w * 0.035, h * 0.55, -0.5, leafSize, 1);
  drawLeaf(w * 0.085, h * 0.68, 0.45, leafSize * 0.8, 0.9);
  drawLeaf(w * 0.015, h * 0.82, -0.2, leafSize * 1.1, 0.85);
  drawLeaf(w * 0.965, h * 0.58, 0.55, leafSize, 1);
  drawLeaf(w * 0.915, h * 0.72, -0.5, leafSize * 0.85, 0.9);
  drawLeaf(w * 0.985, h * 0.86, 0.25, leafSize * 1.05, 0.8);

  return canvas;
};

// 棋盘面板：深色玻璃板 + 柔和投影，只随尺寸/关卡变化重绘
const buildBoard = (layout: PipeLayout, dpr: number): HTMLCanvasElement => {
  const pad = 24;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil((layout.boardW + pad * 2) * dpr);
  canvas.height = Math.ceil((layout.boardH + pad * 2) * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const x = pad;
  const y = pad;
  const r = Math.min(30, layout.boardW * 0.055);

  // 投影 + 面板
  ctx.save();
  ctx.shadowColor = PIPE_THEME.board.shadow;
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 10;
  const fill = ctx.createLinearGradient(0, y, 0, y + layout.boardH);
  fill.addColorStop(0, PIPE_THEME.board.top);
  fill.addColorStop(1, PIPE_THEME.board.bottom);
  ctx.beginPath();
  ctx.roundRect(x, y, layout.boardW, layout.boardH, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.restore();

  // 边框
  ctx.beginPath();
  ctx.roundRect(x, y, layout.boardW, layout.boardH, r);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = PIPE_THEME.board.border;
  ctx.stroke();

  // 顶部高光
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, layout.boardW, layout.boardH, r);
  ctx.clip();
  const sheen = ctx.createLinearGradient(0, y, 0, y + layout.headerH * 2.2);
  sheen.addColorStop(0, PIPE_THEME.board.sheen);
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sheen;
  ctx.fillRect(x, y, layout.boardW, layout.headerH * 2.2);
  ctx.restore();

  // 标题栏分隔线
  ctx.fillStyle = PIPE_THEME.board.divider;
  ctx.fillRect(x + 12, y + layout.headerH, layout.boardW - 24, 1);

  return canvas;
};

// 单个水管格子的精灵：材质、接口、状态一次画好，之后每帧只贴图
const createPipeSprite = (
  cellSize: number,
  conns: Direction[],
  state: PipeState,
  dpr: number
): HTMLCanvasElement => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(cellSize * dpr);
  canvas.height = Math.ceil(cellSize * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const s = cellSize;
  const c = s / 2;
  const half = s * 0.455;
  const radius = s * 0.11;
  const pipeR = half * 0.97;
  const pipeW = s * 0.135;
  const tile = PIPE_THEME.tile[state];
  const style = PIPE_THEME.pipe[state];

  // 格子底座
  const tileGrad = ctx.createLinearGradient(0, c - half, 0, c + half);
  tileGrad.addColorStop(0, tile.top);
  tileGrad.addColorStop(1, tile.bottom);
  ctx.beginPath();
  ctx.roundRect(c - half, c - half, half * 2, half * 2, radius);
  ctx.fillStyle = tileGrad;
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.018);
  ctx.strokeStyle = tile.border;
  ctx.stroke();

  // 内圈描边（轻微内阴影感）
  ctx.beginPath();
  ctx.roundRect(c - half + s * 0.02, c - half + s * 0.02, (half - s * 0.02) * 2, (half - s * 0.02) * 2, radius * 0.8);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.stroke();

  // 已连通状态的柔和光晕
  if (state !== 'idle') {
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(c - half, c - half, half * 2, half * 2, radius);
    ctx.clip();
    const glow = ctx.createRadialGradient(c, c, 0, c, c, half);
    glow.addColorStop(0, style.glow);
    glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(c - half, c - half, half * 2, half * 2);
    ctx.restore();
  }

  const drawSegment = (dir: Direction) => {
    const [dx, dy] = DIR_VEC[dir];
    const vertical = dir === 'top' || dir === 'bottom';
    const ex = c + dx * pipeR * 0.9;
    const ey = c + dy * pipeR * 0.9;

    // 投影
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(2, 16, 14, 0.55)';
    ctx.lineWidth = pipeW * 1.2;
    ctx.beginPath();
    ctx.moveTo(c + s * 0.012, c + s * 0.018);
    ctx.lineTo(ex + s * 0.012, ey + s * 0.018);
    ctx.stroke();

    // 管身：横向渐变模拟圆柱受光
    const bodyGrad = vertical
      ? ctx.createLinearGradient(c - pipeW / 2, 0, c + pipeW / 2, 0)
      : ctx.createLinearGradient(0, c - pipeW / 2, 0, c + pipeW / 2);
    bodyGrad.addColorStop(0, style.light);
    bodyGrad.addColorStop(0.24, style.body);
    bodyGrad.addColorStop(0.7, style.body);
    bodyGrad.addColorStop(1, style.dark);
    ctx.strokeStyle = bodyGrad;
    ctx.lineWidth = pipeW;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    // 高光条
    const off = pipeW * 0.24;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = pipeW * 0.19;
    ctx.beginPath();
    if (vertical) {
      ctx.moveTo(c - off, c);
      ctx.lineTo(ex - off, ey);
    } else {
      ctx.moveTo(c, c - off);
      ctx.lineTo(ex, ey - off);
    }
    ctx.stroke();

    // 端头法兰 / 接头
    const csx = c + dx * pipeR * 0.79;
    const csy = c + dy * pipeR * 0.79;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.38)';
    ctx.lineWidth = pipeW * 1.5;
    ctx.beginPath();
    ctx.moveTo(csx, csy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = style.flange;
    ctx.lineWidth = pipeW * 1.32;
    ctx.beginPath();
    ctx.moveTo(csx, csy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.42)';
    ctx.lineWidth = pipeW * 0.18;
    ctx.beginPath();
    ctx.moveTo(csx, csy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  };

  for (const dir of conns) drawSegment(dir);

  // 中心接头
  const hubR = pipeW * 1.04;
  const hub = ctx.createRadialGradient(c - pipeW * 0.34, c - pipeW * 0.4, pipeW * 0.08, c, c, hubR);
  hub.addColorStop(0, style.light);
  hub.addColorStop(0.52, style.body);
  hub.addColorStop(1, style.dark);
  ctx.beginPath();
  ctx.arc(c, c, hubR, 0, Math.PI * 2);
  ctx.fillStyle = hub;
  ctx.fill();
  ctx.lineWidth = Math.max(1, s * 0.012);
  ctx.strokeStyle = 'rgba(2, 20, 18, 0.42)';
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, hubR * 0.55, 0, Math.PI * 2);
  ctx.lineWidth = Math.max(1, s * 0.01);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
  ctx.stroke();

  return canvas;
};

const PIPE_STATE_COLOR: Record<PipeState, string> = {
  idle: PIPE_THEME.pipe.idle.body,
  connected: PIPE_THEME.pipe.connected.body,
  path: PIPE_THEME.pipe.path.body,
};

// ---------------------------------------------------------------------------
// 绘制：背景气泡 / 标题栏 / 起点终点 / 通关面板
// ---------------------------------------------------------------------------
const drawBubbles = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  frame: number,
  cacheRef: React.MutableRefObject<BubbleCache | null>
) => {
  const key = `${Math.round(w)}x${Math.round(h)}`;
  if (!cacheRef.current || cacheRef.current.key !== key) {
    const count = PIPE_THEME.motion.bubbleCount;
    const list: Bubble[] = Array.from({ length: count }, (_, i) => ({
      x: seededRandom(i * 3 + 1) * w,
      r: 3 + seededRandom(i * 5 + 2) * 9,
      speed: 8 + seededRandom(i * 7 + 3) * 16,
      swing: 8 + seededRandom(i * 11 + 4) * 18,
      phase: seededRandom(i * 13 + 5) * h,
      alpha: 0.28 + seededRandom(i * 17 + 6) * 0.32,
    }));
    cacheRef.current = { key, list };
  }

  const scene = PIPE_THEME.scene;
  for (const b of cacheRef.current.list) {
    const travel = ((frame * b.speed) / 60 + b.phase) % (h + 80);
    const y = h + 40 - travel;
    const x = b.x + Math.sin(frame * 0.008 + b.phase * 0.05) * b.swing;
    ctx.globalAlpha = b.alpha;
    ctx.beginPath();
    ctx.arc(x, y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = scene.bubbleFill;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = scene.bubbleRim;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x - b.r * 0.32, y - b.r * 0.35, b.r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fill();
  }
  ctx.globalAlpha = 1;
};

const LEGEND_ITEMS: { label: string; color: string }[] = [
  { label: '未连通', color: PIPE_STATE_COLOR.idle },
  { label: '已连通', color: PIPE_STATE_COLOR.connected },
  { label: '解通路', color: PIPE_STATE_COLOR.path },
];

const drawLegend = (
  ctx: CanvasRenderingContext2D,
  layout: PipeLayout,
  centerY: number,
  size: number,
  chipH: number,
  align: 'right' | 'center',
  variant: 'board' | 'scene'
) => {
  const theme = PIPE_THEME.board;
  const bg = variant === 'board' ? theme.legendBg : theme.legendBgScene;
  const border = variant === 'board' ? theme.legendBorder : theme.legendBorderScene;
  const textColor = variant === 'board' ? theme.legendText : theme.legendTextScene;
  const dotR = Math.max(2.5, size * 0.3);
  const gapAfterDot = 5;
  const padX = 7;
  const gap = 6;
  ctx.font = `600 ${size}px ${PIPE_THEME.font}`;
  const widths = LEGEND_ITEMS.map((it) => padX * 2 + dotR * 2 + gapAfterDot + ctx.measureText(it.label).width);
  const totalW = widths.reduce((a, b) => a + b, 0) + gap * (LEGEND_ITEMS.length - 1);
  let x = align === 'right'
    ? layout.boardX + layout.boardW - 12 - totalW
    : layout.boardX + (layout.boardW - totalW) / 2;

  LEGEND_ITEMS.forEach((item, i) => {
    const chipW = widths[i];
    const chipX = x;
    const chipY = centerY - chipH / 2;
    ctx.beginPath();
    ctx.roundRect(chipX, chipY, chipW, chipH, chipH / 2);
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = border;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(chipX + padX + dotR, centerY, dotR, 0, Math.PI * 2);
    ctx.fillStyle = item.color;
    ctx.fill();

    ctx.fillStyle = textColor;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(item.label, chipX + padX + dotR * 2 + gapAfterDot, centerY + 0.5);

    x += chipW + gap;
  });
};

const drawBoardHeader = (ctx: CanvasRenderingContext2D, layout: PipeLayout, level: number) => {
  const font = PIPE_THEME.font;
  const theme = PIPE_THEME.board;
  const centerY = layout.boardY + layout.headerH / 2;
  const titleSize = Math.min(16, Math.max(12, layout.headerH * 0.42));

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${titleSize}px ${font}`;
  ctx.fillStyle = theme.title;
  const titleX = layout.boardX + 14;
  ctx.fillText('接水管', titleX, centerY);
  const titleW = ctx.measureText('接水管').width;

  ctx.font = `600 ${titleSize * 0.82}px ${font}`;
  ctx.fillStyle = theme.titleAccent;
  ctx.fillText(`第${level}关`, titleX + titleW + 8, centerY + 1);

  if (layout.legendInHeader) {
    drawLegend(
      ctx, layout, centerY,
      Math.min(11, Math.max(9, layout.headerH * 0.33)),
      Math.max(16, layout.headerH * 0.58),
      'right',
      'board'
    );
  }
};

const drawTerminalBadges = (ctx: CanvasRenderingContext2D, layout: PipeLayout) => {
  const { gridX, gridY, cellSize, rows, cols } = layout;
  const r = Math.max(7, cellSize * 0.12);
  const font = Math.min(12, Math.max(8, r * 1.1));

  const drawBadge = (x: number, y: number, color: string, label: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = PIPE_THEME.ui.badgeRing;
    ctx.stroke();
    ctx.fillStyle = PIPE_THEME.ui.badgeText;
    ctx.font = `700 ${font}px ${PIPE_THEME.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + 0.5);
  };

  drawBadge(gridX + cellSize * 0.18, gridY + cellSize * 0.18, PIPE_THEME.ui.start, '起');
  drawBadge(
    gridX + (cols - 0.18) * cellSize,
    gridY + (rows - 0.18) * cellSize,
    PIPE_THEME.ui.end,
    '终'
  );
};

const drawCompletion = (ctx: CanvasRenderingContext2D, width: number, height: number) => {
  const ui = PIPE_THEME.ui;
  const font = PIPE_THEME.font;

  ctx.fillStyle = ui.overlay;
  ctx.fillRect(0, 0, width, height);

  const panelW = Math.min(width * 0.78, 460);
  const panelH = Math.min(height * 0.3, 240);
  const px = (width - panelW) / 2;
  const py = (height - panelH) / 2;

  ctx.save();
  ctx.shadowColor = 'rgba(94, 234, 165, 0.35)';
  ctx.shadowBlur = 28;
  const grad = ctx.createLinearGradient(0, py, 0, py + panelH);
  grad.addColorStop(0, ui.overlayTop);
  grad.addColorStop(1, ui.overlayBottom);
  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 22);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(px, py, panelW, panelH, 22);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = ui.overlayBorder;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = ui.overlayTitle;
  ctx.font = `800 ${Math.min(44, Math.max(26, width * 0.045))}px ${font}`;
  ctx.fillText('管道连通！', width / 2, py + panelH * 0.38);

  ctx.fillStyle = ui.overlayText;
  ctx.font = `500 ${Math.min(20, Math.max(14, width * 0.022))}px ${font}`;
  ctx.fillText('准备下一关…', width / 2, py + panelH * 0.64);
};

// ---------------------------------------------------------------------------
// 关卡生成（玩法逻辑保持不变）
// ---------------------------------------------------------------------------
const generatePuzzle = (rows: number, cols: number) => {
  // --- Step 1: Find solution path using BFS from (0,0) to (rows-1, cols-1) ---
  const visited = new Set<string>();
  const parent: Map<string, [number, number]> = new Map();
  const queue: [number, number][] = [[0, 0]];
  visited.add('0,0');

  const DIR_LIST: Direction[] = ['top', 'right', 'bottom', 'left'];

  while (queue.length > 0) {
    const [r, c] = queue.shift()!;
    if (r === rows - 1 && c === cols - 1) break; // reached end

    // Shuffle directions for randomness
    const dirs = [...DIR_LIST].sort(() => Math.random() - 0.5);
    for (const dir of dirs) {
      const [dr, dc] = DIR_DELTA[dir];
      const nr = r + dr, nc = c + dc;
      const key = `${nr},${nc}`;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !visited.has(key)) {
        visited.add(key);
        parent.set(key, [r, c]);
        queue.push([nr, nc]);
      }
    }
  }

  // --- Step 2: Reconstruct path from end to start ---
  const pathCells = new Set<string>();
  const pathOrder: [number, number][] = [];
  let cur: [number, number] | undefined = [rows - 1, cols - 1];
  while (cur) {
    pathCells.add(`${cur[0]},${cur[1]}`);
    pathOrder.push(cur);
    cur = parent.get(`${cur[0]},${cur[1]}`);
  }
  pathOrder.reverse(); // now from start to end

  // --- Step 3: Build grid with correct connections for the solution path ---
  const grid: PipeNode[][] = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => ({
      row: r, col: c, connections: [] as Direction[], type: 'end' as PipeNode['type']
    }))
  );

  // Set path cells to have correct connections (for solution)
  for (let i = 0; i < pathOrder.length; i++) {
    const [r, c] = pathOrder[i];
    const connections: Direction[] = [];

    if (i > 0) {
      const [pr, pc] = pathOrder[i - 1];
      if (pr < r) connections.push('top');
      else if (pr > r) connections.push('bottom');
      else if (pc < c) connections.push('left');
      else if (pc > c) connections.push('right');
    }
    if (i < pathOrder.length - 1) {
      const [nr, nc] = pathOrder[i + 1];
      if (nr < r) connections.push('top');
      else if (nr > r) connections.push('bottom');
      else if (nc < c) connections.push('left');
      else if (nc > c) connections.push('right');
    }

    // Determine type
    let type: PipeNode['type'] = 'end';
    if (connections.length === 2) {
      const s = [...connections].sort();
      if ((s[0] === 'bottom' && s[1] === 'top') || (s[0] === 'left' && s[1] === 'right')) {
        type = 'straight';
      } else {
        type = 'curve';
      }
    } else if (connections.length === 3) type = 'tee';
    else if (connections.length === 4) type = 'cross';

    grid[r][c] = { row: r, col: c, connections, type };
  }

  // --- Step 4: Set random connections for non-path cells ---
  const allConnections: Direction[][] = [
    ['top', 'bottom'], ['left', 'right'],
    ['top', 'right'], ['right', 'bottom'],
    ['bottom', 'left'], ['left', 'top'],
  ];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!pathCells.has(`${r},${c}`)) {
        const conn = allConnections[Math.floor(Math.random() * allConnections.length)];
        grid[r][c] = { row: r, col: c, connections: conn, type: 'straight' };
      }
    }
  }

  // --- Step 5: Scramble ALL cells (including path cells) by random rotation ---
  // This guarantees the puzzle is solvable (solution exists) but starts scrambled
  const dirOrder: Direction[] = ['top', 'right', 'bottom', 'left'];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rotations = Math.floor(Math.random() * 4); // 0-3 random rotations
      for (let i = 0; i < rotations; i++) {
        grid[r][c].connections = grid[r][c].connections.map(d =>
          dirOrder[(dirOrder.indexOf(d as Direction) + 1) % 4]
        );
      }
    }
  }

  return { grid, pathCells };
};

export const PipeConnectGame: React.FC<GameComponentProps> = ({ width, height, isPlaying, onScore, onGameOver }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const frameCountRef = useRef(0);
  const visualAcuity = localStorage.getItem('visualAcuity') || '0.2-0.4';
  const [level, setLevel] = useState(1);
  const gridRef = useRef<PipeNode[][]>([]);
  const pathRef = useRef<Set<string>>(new Set());
  const connectedRef = useRef<Set<string>>(new Set());
  const distanceRef = useRef<Map<string, number>>(new Map());
  const [completed, setCompleted] = useState(false);

  // 视觉资源缓存（仅本游戏使用）
  const sceneCacheRef = useRef<CanvasCache | null>(null);
  const boardCacheRef = useRef<BoardCache | null>(null);
  const spriteCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const bubbleCacheRef = useRef<BubbleCache | null>(null);

  const getGridConfig = () => {
    if (level <= 2) return { rows: 4, cols: 5 };
    if (level <= 4) return { rows: 5, cols: 6 };
    return { rows: 6, cols: 7 };
  };

  const initGame = useCallback(() => {
    const { rows, cols } = getGridConfig();
    const { grid, pathCells } = generatePuzzle(rows, cols);
    gridRef.current = grid;
    pathRef.current = pathCells;
    connectedRef.current = new Set();
    distanceRef.current = new Map();
    setCompleted(false);
    checkConnections();
  }, [level]);

  const rotatePipe = (row: number, col: number) => {
    const dirOrder: Direction[] = ['top', 'right', 'bottom', 'left'];
    gridRef.current[row][col].connections =
      gridRef.current[row][col].connections.map(d =>
        dirOrder[(dirOrder.indexOf(d as Direction) + 1) % 4]
      );
  };

  const checkConnections = () => {
    const rows = gridRef.current.length;
    const cols = gridRef.current[0].length;
    const connected = new Set<string>();
    const distances = new Map<string, number>();
    const queue: [number, number][] = [[0, 0]];
    connected.add('0,0');
    distances.set('0,0', 0);

    while (queue.length > 0) {
      const [r, c] = queue.shift()!;
      const cell = gridRef.current[r][c];
      for (const dir of cell.connections) {
        const [dr, dc] = DIR_DELTA[dir];
        const nr = r + dr, nc = c + dc;
        const key = `${nr},${nc}`;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !connected.has(key)) {
          const neighbor = gridRef.current[nr][nc];
          if (neighbor.connections.includes(OPPOSITE[dir])) {
            connected.add(key);
            distances.set(key, (distances.get(`${r},${c}`) ?? 0) + 1);
            queue.push([nr, nc]);
          }
        }
      }
    }
    connectedRef.current = connected;
    distanceRef.current = distances;
  };

  useEffect(() => {
    if (isPlaying) initGame();
  }, [isPlaying, level, initGame]);

  useEffect(() => {
    // 尺寸或关卡变化时，清空精灵缓存，避免使用旧尺寸素材
    spriteCacheRef.current.clear();
    if (sceneCacheRef.current) sceneCacheRef.current = null;
    if (boardCacheRef.current) boardCacheRef.current = null;
  }, [width, height, level]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!isPlaying || completed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const rows = gridRef.current.length;
    const cols = gridRef.current[0].length;
    const layout = computeLayout(width, height, rows, cols);

    const col = Math.floor((x - layout.gridX) / layout.cellSize);
    const row = Math.floor((y - layout.gridY) / layout.cellSize);
    if (col < 0 || col >= cols || row < 0 || row >= rows) return;

    rotatePipe(row, col);
    playSound('shoot');
    onScore(1);
    checkConnections();

    // Win: (rows-1, cols-1) is connected AND is on the solution path
    const endKey = `${rows - 1},${cols - 1}`;
    if (connectedRef.current.has(endKey) && pathRef.current.has(endKey)) {
      setCompleted(true);
      playSound('correct');
      onScore(30);
      setTimeout(() => setLevel(prev => prev + 1), 2000);
    }
  }, [isPlaying, completed, onScore, width, height]);

  const animate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    frameCountRef.current++;

    const rows = gridRef.current.length;
    const cols = gridRef.current[0]?.length || 0;
    if (!rows || !cols) {
      requestRef.current = requestAnimationFrame(animate);
      return;
    }

    const dpr = window.devicePixelRatio || 1;
    const layout = computeLayout(width, height, rows, cols);
    const frame = frameCountRef.current;

    // 背景
    if (PIPE_THEME.backgroundMode === 'stimulation') {
      renderCommonBackground(ctx, width, height, frame, visualAcuity);
    } else {
      const sceneKey = `${Math.round(width)}x${Math.round(height)}@${dpr}`;
      if (!sceneCacheRef.current || sceneCacheRef.current.key !== sceneKey) {
        sceneCacheRef.current = { key: sceneKey, canvas: buildScene(width, height, dpr) };
      }
      ctx.drawImage(sceneCacheRef.current.canvas, 0, 0, width, height);
      drawBubbles(ctx, width, height, frame, bubbleCacheRef);
    }

    // 棋盘面板（带缓存）
    const boardKey = `${Math.round(width)}x${Math.round(height)}@${dpr}-${rows}x${cols}`;
    if (!boardCacheRef.current || boardCacheRef.current.key !== boardKey) {
      boardCacheRef.current = { key: boardKey, canvas: buildBoard(layout, dpr), pad: 24 };
    }
    const boardCache = boardCacheRef.current;
    ctx.drawImage(boardCache.canvas, layout.boardX - boardCache.pad, layout.boardY - boardCache.pad, layout.boardW + boardCache.pad * 2, layout.boardH + boardCache.pad * 2);

    // 标题栏
    drawBoardHeader(ctx, layout, level);

    // 格子与水管
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cell = gridRef.current[r]?.[c];
        if (!cell) continue;
        const isConnected = connectedRef.current.has(`${r},${c}`);
        const isOnPath = pathRef.current.has(`${r},${c}`);
        const state: PipeState = isConnected ? (isOnPath ? 'path' : 'connected') : 'idle';

        const cellX = layout.gridX + c * layout.cellSize;
        const cellY = layout.gridY + r * layout.cellSize;

        const connsKey = [...cell.connections].sort().join('');
        const spriteKey = `${state}|${connsKey}|${Math.round(layout.cellSize)}|${dpr}`;
        let sprite = spriteCacheRef.current.get(spriteKey);
        if (!sprite) {
          sprite = createPipeSprite(layout.cellSize, cell.connections as Direction[], state, dpr);
          spriteCacheRef.current.set(spriteKey, sprite);
        }
        ctx.drawImage(sprite, cellX, cellY, layout.cellSize, layout.cellSize);

        // 已连通：格子外圈呼吸光
        if (isConnected) {
          const pulse = 0.5 + 0.5 * Math.sin(frame * 0.06 + r + c);
          const color = isOnPath ? '94, 234, 165' : '103, 232, 249';
          ctx.beginPath();
          ctx.roundRect(cellX + 2, cellY + 2, layout.cellSize - 4, layout.cellSize - 4, layout.tileRadius - 1);
          ctx.lineWidth = 2;
          ctx.strokeStyle = `rgba(${color}, ${0.1 + pulse * 0.16})`;
          ctx.stroke();

          // 水流虚线：方向由“距起点远近”决定，水从起点流向远端
          const cx = cellX + layout.cellSize / 2;
          const cy = cellY + layout.cellSize / 2;
          const pipeR = layout.cellSize * 0.455 * 0.97;
          const pipeW = layout.cellSize * 0.135;
          const shift = frame * 0.5;
          const myDist = distanceRef.current.get(`${r},${c}`) ?? 0;

          ctx.save();
          ctx.strokeStyle = 'rgba(226, 255, 250, 0.5)';
          ctx.lineWidth = pipeW * 0.24;
          ctx.setLineDash([pipeW * 0.9, pipeW * 1.6]);
          for (const dir of cell.connections as Direction[]) {
            const [dr, dc] = DIR_DELTA[dir];
            const neighborDist = distanceRef.current.get(`${r + dr},${c + dc}`);
            const outward = neighborDist !== undefined && neighborDist > myDist;
            const [dx, dy] = DIR_VEC[dir];
            ctx.lineDashOffset = outward ? -shift : shift;
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.lineTo(cx + dx * pipeR * 0.9, cy + dy * pipeR * 0.9);
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // 起点 / 终点标记
    drawTerminalBadges(ctx, layout);

    // 窄屏时图例移到棋盘下方，避免与右上角悬浮按钮重叠
    if (!layout.legendInHeader) {
      drawLegend(
        ctx, layout,
        layout.boardY + layout.boardH + 20,
        Math.min(11, Math.max(9.5, width * 0.024)),
        20,
        'center',
        'scene'
      );
    }

    // 底部提示
    ctx.fillStyle = PIPE_THEME.board.hint;
    ctx.font = `500 ${Math.min(15, Math.max(11, width * 0.016))}px ${PIPE_THEME.font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      '点击管道旋转 · 让水流从「起点」连到「终点」',
      width / 2,
      layout.boardY + layout.boardH + (layout.legendInHeader ? Math.max(20, height * 0.03) : 46)
    );

    if (completed) {
      drawCompletion(ctx, width, height);
    }

    requestRef.current = requestAnimationFrame(animate);
  }, [width, height, visualAcuity, level, completed]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (ctx) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.scale(dpr, dpr); }
  }, [width, height]);

  useEffect(() => {
    if (isPlaying) requestRef.current = requestAnimationFrame(animate);
    return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
  }, [isPlaying, animate]);

  return (
    <canvas ref={canvasRef} onPointerDown={handlePointerDown} className="block touch-none cursor-pointer" />
  );
};
