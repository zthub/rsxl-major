import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GameComponentProps } from '../../types';
import { renderCommonBackground } from '../../utils/visualRendering';
import { playSound } from '../../utils/gameUtils';

type LevelDef = {
  id: number;
  title: string;
  imageUrl: string;
};

const GAME_STORAGE_KEY = 'image_slide_puzzle_v1';
const TOTAL_LEVELS = 50;
const FREE_SWITCH_LEVELS = 20;
const GRID_SIZE = 3; // fixed 3x3

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

// 拼图块右下角的数字标记，是否绘制由 showNumbers 开关控制
function drawTileNumber(
  ctx: CanvasRenderingContext2D,
  label: number,
  x: number,
  y: number,
  w: number,
  isEmpty: boolean,
) {
  const badgeSize = Math.max(18, w * 0.28);
  const bx = x + w - badgeSize / 2 - 6;
  const by = y + w - badgeSize / 2 - 6;
  ctx.save();
  ctx.fillStyle = isEmpty ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.arc(bx, by, badgeSize / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = isEmpty ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.95)';
  ctx.font = `900 ${Math.max(12, badgeSize * 0.48)}px ui-sans-serif, system-ui, -apple-system`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(label), bx, by);
  ctx.restore();
}

const RAW_BASE = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL || '/';
const BASE_PREFIX = RAW_BASE.endsWith('/') ? RAW_BASE : `${RAW_BASE}/`;
const IMAGE_BASE_PATH = `${BASE_PREFIX}images/image-slide-puzzle`;

const SHARED_IMAGE_CACHE = new Map<number, HTMLImageElement>();
const SHARED_IMAGE_RETRIES = new Map<number, number>();

function isImageReady(img?: HTMLImageElement | null): img is HTMLImageElement {
  return Boolean(img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0);
}

// 50 张本地素材，与 SOURCES.md 一一对应；新增图片请同步维护该清单
const LEVEL_IMAGE_FILES = [
  '01-panda.jpg', // 1. 熊猫
  '02-elephant.jpg', // 2. 大象
  '03-tiger.jpg', // 3. 老虎
  '04-giraffe.jpg', // 4. 长颈鹿
  '05-cat.jpg', // 5. 小猫
  '06-dog.jpg', // 6. 小狗
  '07-penguin.jpg', // 7. 企鹅
  '08-zebra.jpg', // 8. 斑马
  '09-parrot.jpg', // 9. 鹦鹉
  '10-butterfly.jpg', // 10. 蝴蝶
  '11-koala.jpg', // 11. 考拉
  '12-deer.jpg', // 12. 小鹿
  '13-owl.jpg', // 13. 猫头鹰
  '14-turtle.jpg', // 14. 海龟
  '15-frog.jpg', // 15. 青蛙
  '16-ladybug.jpg', // 16. 瓢虫
  '17-bee.jpg', // 17. 蜜蜂
  '18-fox.jpg', // 18. 狐狸
  '19-peacock.jpg', // 19. 孔雀
  '20-cow.jpg', // 20. 奶牛
  '21-sheep.jpg', // 21. 绵羊
  '22-dolphin.jpg', // 22. 海豚
  '23-horse.jpg', // 23. 小马
  '24-strawberry.jpg', // 24. 草莓
  '25-banana.jpg', // 25. 香蕉
  '26-orange.jpg', // 26. 橙子
  '27-grapes.jpg', // 27. 葡萄
  '28-apple.jpg', // 28. 苹果
  '29-cupcake.jpg', // 29. 纸杯蛋糕
  '30-candy.jpg', // 30. 糖果
  '31-cookies.jpg', // 31. 曲奇饼干
  '32-icecream.jpg', // 32. 冰淇淋
  '33-sunflower.jpg', // 33. 向日葵
  '34-beach.jpg', // 34. 海滩
  '35-mountain.jpg', // 35. 雪山
  '36-daisy.jpg', // 36. 花朵
  '37-flowers.jpg', // 37. 花园
  '38-waterfall.jpg', // 38. 瀑布
  '39-rainbow.jpg', // 39. 彩虹
  '40-autumn.jpg', // 40. 秋叶
  '41-lighthouse.jpg', // 41. 灯塔
  '42-hotairballoon.jpg', // 42. 热气球
  '43-bus.jpg', // 43. 公交车
  '44-toytrain.jpg', // 44. 玩具火车
  '45-train.jpg', // 45. 蒸汽火车
  '46-airplane.jpg', // 46. 飞机
  '47-teddybear.jpg', // 47. 泰迪熊
  '48-kite.jpg', // 48. 风筝
  '49-blocks.jpg', // 49. 积木
  '50-seashell.jpg', // 50. 贝壳
];

function buildLevels(): LevelDef[] {
  return LEVEL_IMAGE_FILES.map((file, idx) => ({
    id: idx + 1,
    title: `关卡 ${idx + 1}`,
    imageUrl: `${IMAGE_BASE_PATH}/${file}`,
  }));
}

function loadProgress(): { completed: number[]; currentLevel: number } {
  try {
    const raw = localStorage.getItem(GAME_STORAGE_KEY);
    if (!raw) return { completed: [], currentLevel: 1 };
    const parsed = JSON.parse(raw);
    const completed = Array.isArray(parsed?.completed) ? parsed.completed : [];
    const normalized = completed
      .map((n: any) => Number(n))
      .filter((n: number) => Number.isFinite(n) && n >= 1 && n <= TOTAL_LEVELS) as number[];
    const currentLevel = clamp(Number(parsed?.currentLevel || 1), 1, TOTAL_LEVELS);
    return { completed: Array.from(new Set(normalized)).sort((a, b) => a - b), currentLevel };
  } catch {
    return { completed: [], currentLevel: 1 };
  }
}

function saveProgress(state: { completed: number[]; currentLevel?: number }) {
  const current = loadProgress();
  localStorage.setItem(
    GAME_STORAGE_KEY,
    JSON.stringify({
      completed: state.completed,
      currentLevel: state.currentLevel ?? current.currentLevel ?? 1,
    })
  );
}

function isSolvable3x3(tiles: number[]) {
  // 3x3 solvable iff inversions is even (ignoring 0)
  let inv = 0;
  const flat = tiles.filter((t) => t !== 0);
  for (let i = 0; i < flat.length; i++) {
    for (let j = i + 1; j < flat.length; j++) {
      if (flat[i] > flat[j]) inv++;
    }
  }
  return inv % 2 === 0;
}

function shuffledSolvable(): number[] {
  const total = GRID_SIZE * GRID_SIZE; // 9
  const target = [...Array(total).keys()].map((i) => (i === total - 1 ? 0 : i + 1)); // [1..8,0]
  const shuffle = (arr: number[]) => {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };

  let tiles: number[];
  do {
    tiles = shuffle(target);
  } while (!isSolvable3x3(tiles) || tiles.join(',') === target.join(','));
  return tiles;
}

export const ImageSlidePuzzleGame: React.FC<GameComponentProps> = ({ width, height, isPlaying, onScore }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const requestRef = useRef<number>(0);
  const frameCountRef = useRef(0);
  const visualAcuity = localStorage.getItem('visualAcuity') || '0.2-0.4';

  const levels = useMemo(() => buildLevels(), []);

  const initial = useMemo(() => loadProgress(), []);
  const [levelId, setLevelId] = useState(initial.currentLevel || 1);
  const [completedLevels, setCompletedLevels] = useState<number[]>(() => initial.completed);
  const [showLevelSelect, setShowLevelSelect] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [showNumbers, setShowNumbers] = useState(false); // 图片块数字默认隐藏
  const isMobile = Math.min(width, height) <= 600;

  const tilesRef = useRef<number[]>([]);
  const emptyRef = useRef(8);
  const movesRef = useRef(0);
  const animatingRef = useRef<{ fromIdx: number; toIdx: number; progress: number } | null>(null);
  const tileCanvasCacheRef = useRef<{
    levelId: number;
    width: number;
    height: number;
    tiles: HTMLCanvasElement[];
  } | null>(null);

  const maxCompleted = completedLevels.length ? completedLevels[completedLevels.length - 1] : 0;
  const maxUnlocked = Math.max(FREE_SWITCH_LEVELS, clamp(maxCompleted + 1, 1, TOTAL_LEVELS));

  const isUnlocked = useCallback((id: number) => {
    if (id <= FREE_SWITCH_LEVELS) return true;
    if (completedLevels.includes(id)) return true;
    return id <= maxUnlocked;
  }, [completedLevels, maxUnlocked]);

  const loadImageUrl = useCallback((id: number, src: string, baseUrl: string): HTMLImageElement => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      SHARED_IMAGE_RETRIES.delete(id);
    };
    img.onerror = () => {
      if (SHARED_IMAGE_CACHE.get(id) === img) {
        SHARED_IMAGE_CACHE.delete(id);
      }
      const attempt = (SHARED_IMAGE_RETRIES.get(id) ?? 0) + 1;
      if (attempt <= 2) {
        SHARED_IMAGE_RETRIES.set(id, attempt);
        window.setTimeout(() => {
          const current = SHARED_IMAGE_CACHE.get(id);
          if (current && (!current.complete || (current.naturalWidth > 0 && current.naturalHeight > 0))) return;
          const retrySep = baseUrl.includes('?') ? '&' : '?';
          loadImageUrl(id, `${baseUrl}${retrySep}retry=${attempt}`, baseUrl);
        }, 400);
      }
    };
    img.src = src;
    SHARED_IMAGE_CACHE.set(id, img);
    return img;
  }, []);

  const ensureImageLoaded = useCallback((id: number): HTMLImageElement | null => {
    const existing = SHARED_IMAGE_CACHE.get(id);
    if (existing) {
      if (!existing.complete || (existing.naturalWidth > 0 && existing.naturalHeight > 0)) {
        return existing;
      }
      SHARED_IMAGE_CACHE.delete(id);
    }
    const def = levels[id - 1];
    if (!def) return null;
    return loadImageUrl(id, def.imageUrl, def.imageUrl);
  }, [levels, loadImageUrl]);

  const buildTileCache = useCallback((lvl: number) => {
    const img = SHARED_IMAGE_CACHE.get(lvl);
    if (!isImageReady(img)) return;

    const padding = Math.max(14, width * 0.02);
    const previewSize = clamp(Math.floor(Math.min(width, height) * (isMobile ? 0.14 : 0.16)), 52, 110);
    const headerY = isMobile ? (padding + previewSize + 26) : Math.max(86, height * 0.11);
    const topOffset = headerY;
    const availSize = Math.min(width - padding * 2, (height - topOffset - height * (isMobile ? 0.08 : 0.12)));
    const cellSize = availSize / GRID_SIZE;
    const gap = 5;
    const w = cellSize - gap * 2;
    if (w <= 4 || !Number.isFinite(w)) return;

    const srcCell = Math.floor(Math.min(img.naturalWidth, img.naturalHeight) / GRID_SIZE);
    const srcX0 = Math.floor((img.naturalWidth - srcCell * GRID_SIZE) / 2);
    const srcY0 = Math.floor((img.naturalHeight - srcCell * GRID_SIZE) / 2);

    const pixelSize = Math.max(2, Math.round(w * 2));
    const scale = pixelSize / w;

    const caches: HTMLCanvasElement[] = [];
    for (let idx = 0; idx < 9; idx++) {
      const tileCanvas = document.createElement('canvas');
      tileCanvas.width = pixelSize;
      tileCanvas.height = pixelSize;
      const tctx = tileCanvas.getContext('2d');
      if (!tctx) { caches.push(tileCanvas); continue; }
      tctx.scale(scale, scale);

      if (idx === 8) {
        tctx.fillStyle = 'rgba(0,0,0,0.25)';
        tctx.beginPath();
        tctx.roundRect(0, 0, w, w, 14);
        tctx.fill();
        tctx.strokeStyle = 'rgba(255,255,255,0.18)';
        tctx.lineWidth = 2;
        tctx.stroke();
      } else {
        tctx.save();
        tctx.beginPath();
        tctx.roundRect(0, 0, w, w, 14);
        tctx.clip();

        const val = idx + 1;
        const sr = Math.floor((val - 1) / GRID_SIZE);
        const sc = (val - 1) % GRID_SIZE;
        const sx = srcX0 + sc * srcCell;
        const sy = srcY0 + sr * srcCell;
        tctx.drawImage(img, sx, sy, srcCell, srcCell, 0, 0, w, w);
        tctx.restore();

        tctx.strokeStyle = 'rgba(255,255,255,0.28)';
        tctx.lineWidth = 2;
        tctx.beginPath();
        tctx.roundRect(0, 0, w, w, 14);
        tctx.stroke();
      }

      caches.push(tileCanvas);
    }
    tileCanvasCacheRef.current = {
      levelId: lvl,
      width,
      height,
      tiles: caches,
    };
  }, [width, height, isMobile]);

  const initGame = useCallback((newLevelId: number) => {
    // 确保关卡ID在有效范围内
    const safeLevelId = clamp(newLevelId, 1, TOTAL_LEVELS);
    ensureImageLoaded(safeLevelId);
    // 立即同步保存到localStorage，防止刷新后丢失
    saveProgress({ completed: loadProgress().completed, currentLevel: safeLevelId });
    tilesRef.current = shuffledSolvable();
    emptyRef.current = tilesRef.current.indexOf(0);
    movesRef.current = 0;
    animatingRef.current = null;
    setCompleted(false);
    tileCanvasCacheRef.current = null;
  }, [ensureImageLoaded]);

  useEffect(() => {
    if (!isPlaying) return;
    initGame(levelId);
  }, [isPlaying, levelId, initGame]);

  const markLevelCompleted = useCallback((id: number) => {
    setCompletedLevels((prev) => {
      if (prev.includes(id)) return prev;
      const next = [...prev, id].sort((a, b) => a - b);
      saveProgress({ completed: next });
      return next;
    });
  }, []);

  const tryMoveAtIndex = useCallback((clickedIdx: number) => {
    if (!isPlaying || completed || animatingRef.current) return;
    const emptyIdx = emptyRef.current;
    const r = Math.floor(clickedIdx / GRID_SIZE);
    const c = clickedIdx % GRID_SIZE;
    const er = Math.floor(emptyIdx / GRID_SIZE);
    const ec = emptyIdx % GRID_SIZE;
    const adjacent = (Math.abs(r - er) + Math.abs(c - ec)) === 1;
    if (!adjacent) return;

    animatingRef.current = { fromIdx: clickedIdx, toIdx: emptyIdx, progress: 0 };
    const newTiles = [...tilesRef.current];
    [newTiles[clickedIdx], newTiles[emptyIdx]] = [newTiles[emptyIdx], newTiles[clickedIdx]];
    tilesRef.current = newTiles;
    emptyRef.current = clickedIdx;
    movesRef.current++;
    playSound('shoot');

    const target = [...Array(9).keys()].map((i) => (i === 8 ? 0 : i + 1));
    const won = newTiles.every((t, i) => t === target[i]);
    if (won) {
      setTimeout(() => {
        setCompleted(true);
        markLevelCompleted(levelId);
        playSound('correct');
        onScore(80 + Math.max(0, 40 - movesRef.current));
      }, 220);
    }
  }, [isPlaying, completed, levelId, markLevelCompleted, onScore]);

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (!isPlaying) return;
    // When completed, tap anywhere to continue
    if (completed) {
      const next = clamp(levelId + 1, 1, TOTAL_LEVELS);
      if (isUnlocked(next)) {
        ensureImageLoaded(next);
        if (next !== levelId) {
          setLevelId(next);
        } else {
          initGame(next);
        }
      } else {
        setShowLevelSelect(true);
      }
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const padding = Math.max(14, width * 0.02);
    const previewSize = clamp(Math.floor(Math.min(width, height) * (isMobile ? 0.14 : 0.16)), 52, 110);
    const headerY = isMobile ? (padding + previewSize + 26) : Math.max(86, height * 0.11);
    const topOffset = headerY;
    const availSize = Math.min(width - padding * 2, (height - topOffset - height * (isMobile ? 0.08 : 0.12)));
    const cellSize = availSize / GRID_SIZE;
    const gridX = (width - availSize) / 2;
    const gridY = topOffset;

    const col = Math.floor((x - gridX) / cellSize);
    const row = Math.floor((y - gridY) / cellSize);
    if (col < 0 || col >= GRID_SIZE || row < 0 || row >= GRID_SIZE) return;

    const clickedIdx = row * GRID_SIZE + col;
    tryMoveAtIndex(clickedIdx);
  }, [width, height, isPlaying, completed, tryMoveAtIndex, isMobile, levelId, initGame, isUnlocked]);

  const animate = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    frameCountRef.current++;

    if (animatingRef.current) {
      animatingRef.current.progress += 0.16;
      if (animatingRef.current.progress >= 1) animatingRef.current = null;
    }

    renderCommonBackground(ctx, width, height, frameCountRef.current, visualAcuity);

    const padding = Math.max(14, width * 0.02);
    const previewSize = clamp(Math.floor(Math.min(width, height) * (isMobile ? 0.14 : 0.16)), 52, 110);
    const headerY = isMobile ? (padding + previewSize + 26) : Math.max(86, height * 0.11);
    const topOffset = headerY;
    const availSize = Math.min(width - padding * 2, (height - topOffset - height * (isMobile ? 0.08 : 0.12)));
    const cellSize = availSize / GRID_SIZE;
    const gridX = (width - availSize) / 2;
    const gridY = topOffset;
    const gap = 5;

    // Header
    ctx.fillStyle = '#fff';
    ctx.font = `900 ${Math.min(24, width * 0.028)}px ui-sans-serif, system-ui, -apple-system`;
    ctx.textAlign = 'center';
    ctx.fillText(`第${levelId}关  |  步数: ${movesRef.current}`, width / 2, topOffset - 18);

    // Full image preview (place just left of the board on mobile/compact)
    const img = SHARED_IMAGE_CACHE.get(levelId) ?? ensureImageLoaded(levelId);
    const ready = isImageReady(img);
    const srcCell = Math.floor(Math.min(img?.naturalWidth || 300, img?.naturalHeight || 300) / GRID_SIZE);
    const srcX0 = Math.floor(((img?.naturalWidth || 300) - srcCell * GRID_SIZE) / 2);
    const srcY0 = Math.floor(((img?.naturalHeight || 300) - srcCell * GRID_SIZE) / 2);
    const idealPreviewX = gridX - previewSize - 10;
    const previewX = idealPreviewX >= padding ? idealPreviewX : padding;
    const previewY = idealPreviewX >= padding ? gridY : padding;
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.roundRect(previewX, previewY, previewSize, previewSize, 14);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(previewX, previewY, previewSize, previewSize, 14);
    ctx.clip();
    if (ready) {
      const srcSizePreview = Math.min(img.naturalWidth, img.naturalHeight);
      const srcX0Preview = Math.floor((img.naturalWidth - srcSizePreview) / 2);
      const srcY0Preview = Math.floor((img.naturalHeight - srcSizePreview) / 2);
      ctx.drawImage(img, srcX0Preview, srcY0Preview, srcSizePreview, srcSizePreview, previewX, previewY, previewSize, previewSize);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.15)';
      ctx.fillRect(previewX, previewY, previewSize, previewSize);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.font = `900 ${Math.max(14, previewSize * 0.22)}px ui-sans-serif, system-ui, -apple-system`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('预览', previewX + previewSize / 2, previewY + previewSize / 2);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(previewX, previewY, previewSize, previewSize, 14);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    ctx.font = `800 ${Math.max(11, previewSize * 0.14)}px ui-sans-serif, system-ui, -apple-system`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText('完整图', previewX + 8, previewY + Math.max(16, previewSize * 0.18));

    // Board background
    ctx.fillStyle = 'rgba(15,23,42,0.25)';
    ctx.beginPath();
    ctx.roundRect(gridX - 10, gridY - 10, availSize + 20, availSize + 20, 18);
    ctx.fill();

    const w = cellSize - gap * 2;
    let cache = tileCanvasCacheRef.current;
    if (
      ready &&
      w > 4 &&
      (!cache || cache.levelId !== levelId || cache.width !== width || cache.height !== height)
    ) {
      buildTileCache(levelId);
      cache = tileCanvasCacheRef.current;
    }
    const caches = cache && cache.levelId === levelId ? cache.tiles : null;
    const useCache = Boolean(caches && caches.length === 9);

    for (let r = 0; r < GRID_SIZE; r++) {
      for (let c = 0; c < GRID_SIZE; c++) {
        const idx = r * GRID_SIZE + c;
        const val = tilesRef.current[idx];

        let drawX = gridX + c * cellSize + gap;
        let drawY = gridY + r * cellSize + gap;
        if (animatingRef.current && animatingRef.current.toIdx === idx) {
          const fromC = animatingRef.current.fromIdx % GRID_SIZE;
          const fromR = Math.floor(animatingRef.current.fromIdx / GRID_SIZE);
          const p = animatingRef.current.progress;
          drawX = gridX + (fromC + (c - fromC) * p) * cellSize + gap;
          drawY = gridY + (fromR + (r - fromR) * p) * cellSize + gap;
        }

        if (useCache) {
          const cacheIdx = val === 0 ? 8 : val - 1;
          if (caches[cacheIdx]) {
            ctx.drawImage(caches[cacheIdx], drawX, drawY, w, w);
            if (showNumbers) drawTileNumber(ctx, val === 0 ? 9 : val, drawX, drawY, w, val === 0);
          }
        } else {
          if (val === 0) {
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.beginPath();
            ctx.roundRect(drawX, drawY, w, w, 14);
            ctx.fill();
            ctx.strokeStyle = 'rgba(255,255,255,0.18)';
            ctx.lineWidth = 2;
            ctx.stroke();

            if (showNumbers) drawTileNumber(ctx, 9, drawX, drawY, w, true);
            continue;
          }

          ctx.save();
          ctx.beginPath();
          ctx.roundRect(drawX, drawY, w, w, 14);
          ctx.clip();

          if (ready) {
            const srcIndex = val - 1;
            const sr = Math.floor(srcIndex / GRID_SIZE);
            const sc = srcIndex % GRID_SIZE;
            const sx = srcX0 + sc * srcCell;
            const sy = srcY0 + sr * srcCell;
            ctx.drawImage(img, sx, sy, srcCell, srcCell, drawX, drawY, w, w);
          } else {
            ctx.fillStyle = 'rgba(255,255,255,0.18)';
            ctx.fillRect(drawX, drawY, w, w);
            ctx.fillStyle = 'rgba(255,255,255,0.65)';
            ctx.font = `800 ${Math.max(18, w * 0.28)}px ui-sans-serif, system-ui, -apple-system`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(val), drawX + w / 2, drawY + w / 2);
          }

          ctx.restore();

          ctx.strokeStyle = 'rgba(255,255,255,0.28)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(drawX, drawY, w, w, 14);
          ctx.stroke();

          if (showNumbers) drawTileNumber(ctx, val, drawX, drawY, w, false);
        }
      }
    }

    // Completed overlay
    if (completed) {
      const emptyIdx = emptyRef.current;
      const er = Math.floor(emptyIdx / GRID_SIZE);
      const ec = emptyIdx % GRID_SIZE;
      const w = cellSize - gap * 2;
      const fx = gridX + ec * cellSize + gap;
      const fy = gridY + er * cellSize + gap;

      if (ready) {
        const srcSize = Math.min(img.naturalWidth, img.naturalHeight);
        const srcX0 = Math.floor((img.naturalWidth - srcSize) / 2);
        const srcY0 = Math.floor((img.naturalHeight - srcSize) / 2);
        const srcCell = srcSize / GRID_SIZE;
        const srcIndex = 8;
        const sr = Math.floor(srcIndex / GRID_SIZE);
        const sc = srcIndex % GRID_SIZE;
        const sx = srcX0 + sc * srcCell;
        const sy = srcY0 + sr * srcCell;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(fx, fy, w, w, 14);
        ctx.clip();
        ctx.drawImage(img, sx, sy, srcCell, srcCell, fx, fy, w, w);
        ctx.restore();
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(fx, fy, w, w, 14);
        ctx.stroke();
      }

      // A small translucent card behind the message (not full-screen)
      const cardW = Math.min(width * 0.78, 520);
      const cardH = Math.min(height * 0.20, 150);
      const cardX = (width - cardW) / 2;
      const cardY = height / 2 - cardH / 2 - 8;
      ctx.save();
      ctx.fillStyle = 'rgba(15,23,42,0.35)';
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 22);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#facc15';
      ctx.font = `900 ${Math.min(54, width * 0.06)}px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillText(`完成第 ${levelId} 关！`, width / 2, cardY + cardH * 0.44);
      ctx.fillStyle = '#fff';
      ctx.font = `800 ${Math.min(24, width * 0.03)}px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillText(`用了 ${movesRef.current} 步`, width / 2, cardY + cardH * 0.70);
      ctx.font = `700 ${Math.min(18, width * 0.022)}px ui-sans-serif, system-ui, -apple-system`;
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.fillText('轻触屏幕进入下一关', width / 2, cardY + cardH * 0.90);
      ctx.shadowBlur = 0;
      ctx.restore();
    }

    requestRef.current = requestAnimationFrame(animate);
  }, [width, height, isMobile, visualAcuity, levelId, completed, showNumbers, ensureImageLoaded, buildTileCache]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.scale(dpr, dpr);
    }
  }, [width, height]);

  useEffect(() => {
    if (isPlaying) requestRef.current = requestAnimationFrame(animate);
    return () => {
      if (requestRef.current) cancelAnimationFrame(requestRef.current);
    };
  }, [isPlaying, animate]);

  // preload a few upcoming images
  useEffect(() => {
    ensureImageLoaded(levelId);
    for (let i = 1; i <= 3; i++) ensureImageLoaded(clamp(levelId + i, 1, TOTAL_LEVELS));
  }, [levelId, ensureImageLoaded]);

  const goNext = useCallback(() => {
    const next = clamp(levelId + 1, 1, TOTAL_LEVELS);
    if (!isUnlocked(next)) return;
    ensureImageLoaded(next);
    if (next !== levelId) {
      setLevelId(next);
    } else {
      initGame(next);
    }
  }, [levelId, initGame, isUnlocked, ensureImageLoaded]);

  const selectLevel = useCallback((id: number) => {
    if (!isUnlocked(id)) return;
    setShowLevelSelect(false);
    ensureImageLoaded(id);
    if (id !== levelId) {
      setLevelId(id);
    } else {
      initGame(id);
    }
  }, [levelId, initGame, isUnlocked, ensureImageLoaded]);

  const progressText = `${completedLevels.length}/${TOTAL_LEVELS}`;

  return (
    <div className="relative w-full h-full select-none">
      <canvas
        ref={canvasRef}
        onPointerDown={handlePointerDown}
        className="block touch-none cursor-pointer"
      />

      {/* HUD */}
      <div className="absolute top-16 md:top-20 right-12 md:right-28 z-10 pointer-events-auto flex items-center gap-2">
        {!isMobile && (
          <div className="px-3 py-1.5 rounded-full bg-black/35 text-white text-xs md:text-sm font-semibold backdrop-blur">
            已通关: {progressText}
          </div>
        )}
        <button
          onClick={() => setShowLevelSelect((v) => !v)}
          className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 text-xs md:text-sm font-black shadow"
        >
          选关
        </button>
        <button
          onClick={() => setShowNumbers((v) => !v)}
          className="px-3 py-1.5 rounded-full bg-white/90 hover:bg-white text-slate-800 text-xs md:text-sm font-black shadow"
        >
          {showNumbers ? '隐藏数字' : '显示数字'}
        </button>
      </div>

      {/* Level Select Panel */}
      {showLevelSelect && (
        <div className="absolute inset-0 z-20 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 pointer-events-auto">
          <div className="w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-100 overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
              <div className="space-y-1">
                <div className="text-lg md:text-xl font-black text-slate-800">图片华容道 - 关卡选择</div>
                <div className="text-xs md:text-sm text-slate-500">
                  前 {FREE_SWITCH_LEVELS} 关可自由切换；后续需通关前一关解锁
                </div>
              </div>
              <button
                onClick={() => setShowLevelSelect(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold"
              >
                关闭
              </button>
            </div>

            <div className="p-5">
              <div className="grid grid-cols-5 sm:grid-cols-8 md:grid-cols-10 gap-2">
                {levels.map((lv) => {
                  const done = completedLevels.includes(lv.id);
                  const unlocked = isUnlocked(lv.id);
                  const active = lv.id === levelId;
                  return (
                    <button
                      key={lv.id}
                      onClick={() => selectLevel(lv.id)}
                      disabled={!unlocked}
                      className={[
                        'h-10 rounded-xl font-extrabold text-sm shadow-sm transition',
                        active ? 'bg-brand-blue text-white' : done ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-700',
                        unlocked ? 'hover:scale-[1.02] hover:shadow' : 'opacity-40 cursor-not-allowed',
                      ].join(' ')}
                      title={unlocked ? (done ? '已通关' : '未通关') : '未解锁'}
                    >
                      {lv.id}
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 text-xs text-slate-500">
                已通关 {completedLevels.length} 关；当前已解锁到第 {maxUnlocked} 关
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

