// 拼图关卡 · 统一矢量图案库（动物 + 生活场景）
// 风格：同一套暖色描边 + 平涂色块（INK 统一深棕描边），不使用 emoji，避免跨平台字形差异。
// 新增图案：在文件末尾 ANIMAL_LEVELS 数组中追加一项（drawBase + parts），无需改动游戏逻辑。
export type Ctx = CanvasRenderingContext2D;

export const INK = '#4A3B32';

export const C = {
  white: '#FFFFFF',
  cream: '#FFF6E7',
  creamDeep: '#F3DFBF',
  blush: '#F6AFC0',
  brown: '#C98A5B',
  brownDeep: '#99613F',
  brownLight: '#E5BE96',
  orange: '#F3A35C',
  orangeDeep: '#D97B36',
  yellow: '#FFD166',
  yellowLight: '#FFEDA8',
  pink: '#F4A6B8',
  pinkLight: '#FFD2DE',
  pinkDeep: '#E57A93',
  red: '#ED6A6A',
  redDeep: '#C94A4A',
  green: '#8FD07C',
  greenDeep: '#58A45B',
  greenLight: '#C8E9B0',
  blue: '#7EC3E8',
  blueDeep: '#4A93C8',
  blueLight: '#C9E9F8',
  gray: '#BBC5CE',
  grayDeep: '#8D99A4',
  purple: '#B39DDB',
  purpleDeep: '#8E76C4',
};

export interface AnimalPuzzlePartDef {
  id: number;
  name: string;
  targetX: number;
  targetY: number;
  width: number;
  height: number;
  draw: (ctx: Ctx, x: number, y: number, scale: number) => void;
}

export interface AnimalPuzzleLevel {
  name: string;
  drawBase: (ctx: Ctx, x: number, y: number, scale: number) => void;
  parts: AnimalPuzzlePartDef[];
}

type PathFn = (ctx: Ctx) => void;

const fillPath = (ctx: Ctx, s: number, color: string, path: PathFn, outline: string | null = INK, lw = 2.6) => {
  ctx.beginPath();
  path(ctx);
  ctx.fillStyle = color;
  ctx.fill();
  if (outline) {
    ctx.lineWidth = lw * s;
    ctx.strokeStyle = outline;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }
};

const circle = (ctx: Ctx, s: number, x: number, y: number, r: number, color: string, outline: string | null = INK) =>
  fillPath(ctx, s, color, c => c.arc(x, y, r, 0, Math.PI * 2), outline);

const ellipse = (ctx: Ctx, s: number, x: number, y: number, rx: number, ry: number, color: string, outline: string | null = INK, rot = 0) =>
  fillPath(ctx, s, color, c => c.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2), outline);

const poly = (ctx: Ctx, s: number, points: [number, number][], color: string, outline: string | null = INK) =>
  fillPath(ctx, s, color, c => {
    points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath();
  }, outline);

const rrect = (ctx: Ctx, s: number, x: number, y: number, w: number, h: number, r: number, color: string, outline: string | null = INK) =>
  fillPath(ctx, s, color, c => c.roundRect(x, y, w, h, r), outline);

const line = (ctx: Ctx, s: number, x1: number, y1: number, x2: number, y2: number, color = INK, lw = 2.4) => {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw * s;
  ctx.lineCap = 'round';
  ctx.stroke();
};

const arc = (ctx: Ctx, s: number, x: number, y: number, r: number, from: number, to: number, color = INK, lw = 2.4) => {
  ctx.beginPath();
  ctx.arc(x, y, r, from, to);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw * s;
  ctx.lineCap = 'round';
  ctx.stroke();
};

// 统一的眼睛：黑眼珠 + 左上高光
const eyePair = (ctx: Ctx, s: number, cx: number, cy: number, gap: number, r = 7) => {
  [-1, 1].forEach(dir => {
    circle(ctx, s, cx + dir * gap, cy, r, INK, null);
    circle(ctx, s, cx + dir * gap - r * 0.32, cy - r * 0.35, r * 0.36, '#FFFFFF', null);
  });
};

const blushPair = (ctx: Ctx, s: number, cx: number, cy: number, gap: number, r = 10) => {
  [-1, 1].forEach(dir => circle(ctx, s, cx + dir * gap, cy, r, C.blush, null));
};

// 统一的 “w” 形小嘴
const wMouth = (ctx: Ctx, s: number, x: number, y: number, w = 9) => {
  arc(ctx, s, x - w, y, w, Math.PI * 0.15, Math.PI * 0.85);
  arc(ctx, s, x + w, y, w, Math.PI * 0.15, Math.PI * 0.85);
};

const bumpyCircle = (ctx: Ctx, s: number, x: number, y: number, r: number, color: string, bumps = 12, amp = 0.09) => {
  const bulge = r * Math.max(0.12, amp * 2);
  fillPath(ctx, s, color, c => {
    const step = (Math.PI * 2) / bumps;
    for (let i = 0; i <= bumps; i++) {
      const a0 = i * step;
      const p0x = x + Math.cos(a0) * r;
      const p0y = y + Math.sin(a0) * r;
      if (i === 0) c.moveTo(p0x, p0y);
      const am = a0 + step / 2;
      const mx = x + Math.cos(am) * (r + bulge);
      const my = y + Math.sin(am) * (r + bulge);
      const a1 = a0 + step;
      c.quadraticCurveTo(mx, my, x + Math.cos(a1) * r, y + Math.sin(a1) * r);
    }
    c.closePath();
  });
};

export const ANIMAL_LEVELS: AnimalPuzzleLevel[] = [
  {
    name: '小熊',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y, 78, 74, C.brown);
      ellipse(ctx, s, x, y + 22, 40, 30, C.creamDeep);
      blushPair(ctx, s, x, y + 18, 52, 10);
    },
    parts: [
      { id: 1, name: '耳朵', targetX: 0, targetY: -58, width: 150, height: 66, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 58, y - 14, 116, 28, 14, C.brown, null);
        circle(ctx, s, x - 56, y, 27, C.brown); circle(ctx, s, x - 56, y, 14, C.creamDeep);
        circle(ctx, s, x + 56, y, 27, C.brown); circle(ctx, s, x + 56, y, 14, C.creamDeep);
      } },
      { id: 2, name: '眼睛', targetX: 0, targetY: -14, width: 84, height: 40, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 26, 8) },
      { id: 3, name: '鼻子', targetX: 0, targetY: 12, width: 34, height: 26, draw: (ctx, x, y, s) => ellipse(ctx, s, x, y, 13, 10, INK) },
      { id: 4, name: '嘴巴', targetX: 0, targetY: 24, width: 46, height: 30, draw: (ctx, x, y, s) => {
        line(ctx, s, x, y - 8, x, y + 2);
        wMouth(ctx, s, x, y + 2, 9);
      } },
    ],
  },
  {
    name: '熊猫',
    drawBase: (ctx, x, y, s) => {
      circle(ctx, s, x, y, 78, C.white);
      circle(ctx, s, x - 58, y - 52, 28, INK);
      circle(ctx, s, x + 58, y - 52, 28, INK);
      ellipse(ctx, s, x, y + 30, 38, 26, C.cream);
      blushPair(ctx, s, x, y + 26, 54, 9);
    },
    parts: [
      { id: 1, name: '黑眼圈', targetX: 0, targetY: -12, width: 110, height: 54, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => {
          ellipse(ctx, s, x + dir * 30, y, 20, 25, INK, null, dir * 0.42);
          circle(ctx, s, x + dir * 27, y - 3, 7, C.white, null);
          circle(ctx, s, x + dir * 27, y - 3, 4, INK, null);
          circle(ctx, s, x + dir * 27 - 2, y - 5, 1.6, C.white, null);
        });
      } },
      { id: 2, name: '鼻子', targetX: 0, targetY: 14, width: 28, height: 22, draw: (ctx, x, y, s) => ellipse(ctx, s, x, y, 11, 8, INK) },
      { id: 3, name: '嘴巴', targetX: 0, targetY: 32, width: 44, height: 24, draw: (ctx, x, y, s) => { line(ctx, s, x, y - 6, x, y + 3); wMouth(ctx, s, x, y + 3, 8); } },
      { id: 4, name: '竹子', targetX: 74, targetY: 46, width: 60, height: 80, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 6, y - 30, 12, 60, 6, C.green);
        line(ctx, s, x, y - 12, x, y + 24, C.greenDeep, 2);
        poly(ctx, s, [[x + 4, y - 18], [x + 30, y - 30], [x + 26, y - 10]], C.greenDeep);
        poly(ctx, s, [[x - 4, y + 4], [x - 30, y - 8], [x - 26, y + 14]], C.greenLight);
      } },
    ],
  },
  {
    name: '小汽车',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 84, 116, 20, C.greenLight);
      line(ctx, s, x - 104, y + 72, x + 104, y + 72, C.grayDeep, 2);
      rrect(ctx, s, x - 78, y - 14, 156, 58, 14, C.red);
      poly(ctx, s, [[x - 50, y - 14], [x - 32, y - 50], [x + 34, y - 50], [x + 52, y - 14]], C.red);
      rrect(ctx, s, x - 84, y + 18, 168, 12, 6, C.grayDeep, null);
    },
    parts: [
      { id: 1, name: '车窗', targetX: 0, targetY: -32, width: 104, height: 48, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 44, y + 12], [x - 30, y - 16], [x - 4, y - 16], [x - 4, y + 12]], C.blueLight);
        poly(ctx, s, [[x + 4, y + 12], [x + 4, y - 16], [x + 30, y - 16], [x + 44, y + 12]], C.blueLight);
        line(ctx, s, x, y - 16, x, y + 12, C.red, 2);
      } },
      { id: 2, name: '车轮', targetX: 0, targetY: 42, width: 128, height: 52, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => {
          circle(ctx, s, x + dir * 50, y, 20, INK);
          circle(ctx, s, x + dir * 50, y, 12, C.gray);
          circle(ctx, s, x + dir * 50, y, 5, C.white, null);
        });
      } },
      { id: 3, name: '车灯', targetX: 70, targetY: 4, width: 28, height: 24, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 11, 8, C.yellow);
        circle(ctx, s, x - 4, y - 2, 2.5, C.white, null);
      } },
      { id: 4, name: '车牌', targetX: 0, targetY: 24, width: 46, height: 20, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 21, y - 8, 42, 16, 4, C.white);
        line(ctx, s, x - 12, y, x + 12, y, C.blueDeep, 2);
      } },
    ],
  },
  {
    name: '小猫',
    drawBase: (ctx, x, y, s) => {
      circle(ctx, s, x, y, 74, C.orange);
      ellipse(ctx, s, x, y + 22, 32, 24, C.cream);
      blushPair(ctx, s, x, y + 14, 50, 9);
    },
    parts: [
      { id: 1, name: '尖耳朵', targetX: 0, targetY: -62, width: 112, height: 60, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 44, y + 10, 88, 16, 8, C.orange, null);
        [-1, 1].forEach(dir => {
          poly(ctx, s, [[x + dir * 30, y + 18], [x + dir * 50, y - 26], [x + dir * 14, y - 18]], C.orange);
          poly(ctx, s, [[x + dir * 32, y + 12], [x + dir * 44, y - 16], [x + dir * 20, y - 11]], C.pinkLight, null);
        });
      } },
      { id: 2, name: '眼睛', targetX: 0, targetY: -12, width: 84, height: 40, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 26, 8) },
      { id: 3, name: '胡须', targetX: 0, targetY: 26, width: 150, height: 40, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => {
          line(ctx, s, x + dir * 28, y - 4, x + dir * 66, y - 14);
          line(ctx, s, x + dir * 28, y + 3, x + dir * 68, y + 3);
          line(ctx, s, x + dir * 28, y + 10, x + dir * 66, y + 18);
        });
      } },
      { id: 4, name: '鼻子和嘴', targetX: 0, targetY: 14, width: 46, height: 30, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 8, y - 6], [x + 8, y - 6], [x, y + 6]], C.pinkDeep);
        line(ctx, s, x, y + 5, x, y + 10);
        wMouth(ctx, s, x, y + 10, 7);
      } },
    ],
  },
  {
    name: '小狗',
    drawBase: (ctx, x, y, s) => {
      circle(ctx, s, x, y, 74, C.brownLight);
      ellipse(ctx, s, x, y + 26, 34, 26, C.white);
      blushPair(ctx, s, x, y + 14, 50, 9);
    },
    parts: [
      { id: 1, name: '垂耳朵', targetX: 0, targetY: -24, width: 150, height: 88, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 62, y - 12, 124, 24, 12, C.brownLight, null);
        [-1, 1].forEach(dir => ellipse(ctx, s, x + dir * 60, y, 18, 38, C.brown, INK, dir * 0.28));
      } },
      { id: 2, name: '眼睛', targetX: 0, targetY: -10, width: 84, height: 40, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 26, 8) },
      { id: 3, name: '鼻子', targetX: 0, targetY: 16, width: 32, height: 24, draw: (ctx, x, y, s) => ellipse(ctx, s, x, y, 13, 9, INK) },
      { id: 4, name: '舌头', targetX: 0, targetY: 46, width: 34, height: 34, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 11, y - 8, 22, 20, 10, C.pink);
        line(ctx, s, x, y - 4, x, y + 4, C.pinkDeep, 2);
      } },
    ],
  },
  {
    name: '小房子',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 100, 116, 20, C.greenLight);
      rrect(ctx, s, x - 62, y - 12, 124, 104, 6, C.creamDeep);
      line(ctx, s, x - 62, y + 36, x + 62, y + 36, C.cream, 2);
    },
    parts: [
      { id: 1, name: '屋顶', targetX: 0, targetY: -34, width: 156, height: 70, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 76, y + 26], [x, y - 30], [x + 76, y + 26]], C.redDeep);
        rrect(ctx, s, x - 80, y + 22, 160, 10, 4, C.red, null);
      } },
      { id: 2, name: '烟囱', targetX: 42, targetY: -54, width: 36, height: 52, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 12, y - 14, 24, 42, 4, C.brown);
        rrect(ctx, s, x - 16, y - 22, 32, 8, 3, C.brownDeep, null);
      } },
      { id: 3, name: '窗户', targetX: 30, targetY: 2, width: 48, height: 48, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 20, y - 20, 40, 40, 4, C.blueLight);
        line(ctx, s, x, y - 20, x, y + 20, C.white, 2);
        line(ctx, s, x - 20, y, x + 20, y, C.white, 2);
      } },
      { id: 4, name: '门', targetX: -24, targetY: 28, width: 52, height: 74, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 20, y - 32, 40, 64, 6, C.brownDeep);
        circle(ctx, s, x + 12, y, 3, C.yellow, null);
      } },
    ],
  },
  {
    name: '小熊骑车',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 110, 116, 22, C.greenLight);
      circle(ctx, s, x - 96, y - 112, 18, C.yellow);
      ellipse(ctx, s, x + 84, y - 126, 30, 15, C.white, null);
      line(ctx, s, x - 64, y + 62, x + 62, y + 58, C.grayDeep, 5);
      line(ctx, s, x + 62, y + 58, x + 20, y - 8, C.grayDeep, 5);
      line(ctx, s, x - 64, y + 62, x - 6, y - 8, C.grayDeep, 5);
      rrect(ctx, s, x - 22, y - 18, 32, 10, 5, C.brownDeep);
      ellipse(ctx, s, x - 4, y - 6, 32, 40, C.brown);
      circle(ctx, s, x - 4, y - 46, 34, C.brown);
      circle(ctx, s, x - 30, y - 74, 12, C.brown);
      circle(ctx, s, x + 22, y - 74, 12, C.brown);
      ellipse(ctx, s, x - 4, y - 36, 17, 12, C.creamDeep);
      blushPair(ctx, s, x - 4, y - 32, 22, 7);
    },
    parts: [
      { id: 1, name: '前轮', targetX: 62, targetY: 58, width: 92, height: 92, draw: (ctx, x, y, s) => {
        circle(ctx, s, x, y, 40, C.white, INK);
        circle(ctx, s, x, y, 8, C.grayDeep, null);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          line(ctx, s, x, y, x + Math.cos(a) * 36, y + Math.sin(a) * 36, C.grayDeep, 2);
        }
      } },
      { id: 2, name: '后轮', targetX: -64, targetY: 62, width: 92, height: 92, draw: (ctx, x, y, s) => {
        circle(ctx, s, x, y, 40, C.white, INK);
        circle(ctx, s, x, y, 12, C.orangeDeep, null);
        line(ctx, s, x - 26, y + 10, x + 8, y - 12, C.grayDeep, 3);
        line(ctx, s, x - 12, y - 22, x + 14, y + 18, C.grayDeep, 3);
        circle(ctx, s, x - 28, y + 12, 4, INK, null);
      } },
      { id: 3, name: '车筐', targetX: 58, targetY: -36, width: 70, height: 58, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 26, y - 12, 52, 30, 6, C.creamDeep);
        line(ctx, s, x - 16, y - 4, x + 2, y + 12, C.brownDeep, 1.8);
        line(ctx, s, x + 4, y - 4, x + 18, y + 12, C.brownDeep, 1.8);
        circle(ctx, s, x + 4, y - 22, 9, C.pink);
      } },
      { id: 4, name: '帽子', targetX: -4, targetY: -104, width: 86, height: 48, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 36, y + 6, 72, 10, 5, C.redDeep);
        ellipse(ctx, s, x, y - 4, 26, 20, C.red);
      } },
      { id: 5, name: '眼睛', targetX: -4, targetY: -48, width: 46, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
    ],
  },
  {
    name: '小鸭戏水',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 74, 118, 54, C.blueLight);
      arc(ctx, s, x - 60, y + 70, 22, Math.PI, Math.PI * 2, C.white, 2.4);
      arc(ctx, s, x + 44, y + 86, 26, Math.PI, Math.PI * 2, C.white, 2.4);
      ellipse(ctx, s, x, y + 26, 50, 42, C.yellow);
      circle(ctx, s, x, y - 40, 30, C.yellow);
      blushPair(ctx, s, x, y - 22, 40, 8);
    },
    parts: [
      { id: 1, name: '游泳圈', targetX: 0, targetY: 30, width: 176, height: 84, draw: (ctx, x, y, s) => {
        fillPath(ctx, s, C.red, c => {
          c.ellipse(x, y, 76, 34, 0, 0, Math.PI * 2);
          c.ellipse(x, y, 46, 17, 0, 0, Math.PI * 2, true);
        });
        arc(ctx, s, x, y, 62, Math.PI * 0.1, Math.PI * 0.42, C.white, 3);
        arc(ctx, s, x, y, 62, Math.PI * 1.1, Math.PI * 1.42, C.white, 3);
      } },
      { id: 2, name: '眼睛', targetX: 0, targetY: -40, width: 50, height: 26, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 13, 5) },
      { id: 3, name: '扁嘴巴', targetX: 0, targetY: -6, width: 58, height: 32, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 27, 12, C.orangeDeep);
        line(ctx, s, x - 19, y, x + 19, y, C.orange, 2);
      } },
      { id: 4, name: '水花', targetX: -74, targetY: 40, width: 66, height: 56, draw: (ctx, x, y, s) => {
        arc(ctx, s, x + 6, y + 14, 24, Math.PI, Math.PI * 2, C.white, 2.6);
        circle(ctx, s, x - 18, y - 6, 7, C.white, INK);
        circle(ctx, s, x + 2, y - 18, 5, C.white, INK);
        circle(ctx, s, x + 22, y - 4, 4, C.white, INK);
      } },
    ],
  },
  {
    name: '小鱼吐泡泡',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 92, 118, 26, C.greenLight);
      line(ctx, s, x - 100, y + 92, x - 92, y + 34, C.greenDeep, 4);
      line(ctx, s, x + 96, y + 92, x + 104, y + 48, C.greenDeep, 4);
      ellipse(ctx, s, x, y + 16, 64, 46, C.blue);
      arc(ctx, s, x - 6, y + 14, 28, Math.PI * 0.15, Math.PI * 0.7, C.blueLight, 2);
      blushPair(ctx, s, x, y + 26, 32, 7);
    },
    parts: [
      { id: 1, name: '尾巴', targetX: -78, targetY: 16, width: 64, height: 76, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x + 22, y - 8], [x - 22, y - 34], [x - 8, y], [x - 22, y + 34], [x + 22, y + 8]], C.orange);
      } },
      { id: 2, name: '背鳍', targetX: 0, targetY: -44, width: 58, height: 36, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 24, y + 14], [x, y - 14], [x + 24, y + 14]], C.orange);
      } },
      { id: 3, name: '眼睛', targetX: 32, targetY: -12, width: 48, height: 26, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
      { id: 4, name: '泡泡', targetX: 80, targetY: -76, width: 76, height: 76, draw: (ctx, x, y, s) => {
        circle(ctx, s, x - 2, y - 4, 22, C.blueLight, INK);
        circle(ctx, s, x - 26, y + 24, 14, C.blueLight, INK);
        circle(ctx, s, x + 22, y + 22, 10, C.blueLight, INK);
        circle(ctx, s, x - 9, y - 12, 5, C.white, null);
      } },
    ],
  },
  {
    name: '大象浇花',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 106, 118, 22, C.greenLight);
      ellipse(ctx, s, x + 12, y + 22, 64, 54, C.gray);
      circle(ctx, s, x - 2, y - 44, 40, C.gray);
      blushPair(ctx, s, x - 2, y - 40, 26, 7);
      line(ctx, s, x + 30, y + 74, x + 30, y + 100, C.grayDeep, 10);
      line(ctx, s, x - 20, y + 74, x - 20, y + 100, C.grayDeep, 10);
      ellipse(ctx, s, x + 30, y + 100, 16, 8, C.gray);
      ellipse(ctx, s, x - 20, y + 100, 16, 8, C.gray);
    },
    parts: [
      { id: 1, name: '大耳朵', targetX: -2, targetY: -44, width: 146, height: 66, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 62, y - 14, 124, 28, 14, C.gray, null);
        [-1, 1].forEach(dir => {
          ellipse(ctx, s, x + dir * 64, y, 24, 36, C.gray, INK, dir * 0.18);
          ellipse(ctx, s, x + dir * 64, y, 12, 24, C.grayDeep, null, dir * 0.18);
        });
      } },
      { id: 2, name: '长鼻子', targetX: -2, targetY: 22, width: 52, height: 92, draw: (ctx, x, y, s) => {
        const trunk = (w: number, color: string) => {
          ctx.beginPath();
          ctx.moveTo(x, y - 18);
          ctx.quadraticCurveTo(x - 6, y + 16, x + 14, y + 30);
          ctx.strokeStyle = color;
          ctx.lineWidth = w * s;
          ctx.lineCap = 'round';
          ctx.stroke();
        };
        trunk(28, INK);
        trunk(20, C.gray);
      } },
      { id: 3, name: '水壶', targetX: 60, targetY: 62, width: 70, height: 62, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 20, y - 12, 40, 26, 8, C.blue);
        line(ctx, s, x + 18, y - 6, x + 32, y - 20, C.blueDeep, 3);
        arc(ctx, s, x + 2, y + 22, 16, Math.PI * 0.2, Math.PI * 0.8, C.blueDeep, 2.4);
        circle(ctx, s, x + 34, y - 26, 4, C.blueLight);
        circle(ctx, s, x + 24, y - 34, 3, C.blueLight);
      } },
      { id: 4, name: '小花', targetX: -84, targetY: 82, width: 62, height: 76, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 16, y + 12, 32, 24, 8, C.orangeDeep);
        line(ctx, s, x, y + 12, x, y - 6, C.greenDeep, 3);
        circle(ctx, s, x, y - 14, 8, C.yellow, null);
        [-1, 1].forEach(dir => {
          circle(ctx, s, x + dir * 14, y - 20, 9, C.pink);
          circle(ctx, s, x, y - 30, 9, C.pink);
        });
      } },
      { id: 5, name: '眼睛', targetX: -2, targetY: -60, width: 46, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
    ],
  },
  {
    name: '猴子放风筝',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 108, 118, 22, C.greenLight);
      ellipse(ctx, s, x, y + 30, 46, 44, C.brownDeep);
      ellipse(ctx, s, x, y + 34, 26, 30, C.creamDeep);
      circle(ctx, s, x, y - 42, 36, C.brownDeep);
      circle(ctx, s, x - 30, y - 64, 12, C.brownDeep);
      circle(ctx, s, x + 30, y - 64, 12, C.brownDeep);
      ellipse(ctx, s, x, y - 30, 20, 16, C.creamDeep);
      blushPair(ctx, s, x, y - 24, 26, 7);
      line(ctx, s, x - 38, y + 24, x - 56, y + 44, C.brownDeep, 4);
    },
    parts: [
      { id: 1, name: '风筝', targetX: 58, targetY: -90, width: 84, height: 92, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x, y - 40], [x + 34, y], [x, y + 40], [x - 34, y]], C.pink);
        line(ctx, s, x - 34, y, x + 34, y, C.pinkDeep, 2);
        line(ctx, s, x, y - 40, x, y + 40, C.pinkDeep, 2);
        poly(ctx, s, [[x, y + 40], [x + 12, y + 54], [x - 12, y + 54]], C.yellow);
        circle(ctx, s, x - 10, y + 66, 5, C.pinkDeep, null);
        circle(ctx, s, x + 10, y + 66, 5, C.yellow, null);
      } },
      { id: 2, name: '线轴', targetX: -72, targetY: 52, width: 58, height: 76, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 10, y - 18, 20, 36, 8, C.brownDeep);
        line(ctx, s, x - 16, y - 14, x + 16, y - 14, C.brown, 4);
        line(ctx, s, x - 16, y + 14, x + 16, y + 14, C.brown, 4);
        arc(ctx, s, x + 14, y - 8, 18, Math.PI * 1.1, Math.PI * 1.7, C.grayDeep, 2);
      } },
      { id: 3, name: '尾巴', targetX: -90, targetY: 16, width: 52, height: 84, draw: (ctx, x, y, s) => {
        arc(ctx, s, x + 6, y + 6, 20, Math.PI * 0.4, Math.PI * 1.7, C.brownDeep, 5);
        circle(ctx, s, x + 2, y + 30, 7, C.brownDeep);
      } },
      { id: 4, name: '眼睛', targetX: 0, targetY: -46, width: 46, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
      { id: 5, name: '香蕉', targetX: 78, targetY: 46, width: 56, height: 46, draw: (ctx, x, y, s) => {
        fillPath(ctx, s, C.yellow, c => {
          c.moveTo(x - 20, y - 10);
          c.quadraticCurveTo(x, y + 22, x + 24, y - 2);
          c.quadraticCurveTo(x, y + 10, x - 20, y - 10);
        });
        line(ctx, s, x - 18, y - 12, x - 24, y - 18, C.brownDeep, 2);
      } },
    ],
  },
  {
    name: '狮子踢足球',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 106, 118, 22, C.greenLight);
      ellipse(ctx, s, x, y + 40, 56, 42, C.orange);
      bumpyCircle(ctx, s, x, y - 30, 56, C.orangeDeep, 12, 0.1);
      circle(ctx, s, x, y - 30, 40, C.yellow);
      ellipse(ctx, s, x, y - 12, 22, 16, C.cream);
      blushPair(ctx, s, x, y - 18, 28, 7);
      line(ctx, s, x - 34, y + 78, x - 40, y + 104, C.orangeDeep, 9);
      line(ctx, s, x + 30, y + 78, x + 36, y + 104, C.orangeDeep, 9);
    },
    parts: [
      { id: 1, name: '足球', targetX: 64, targetY: 86, width: 62, height: 62, draw: (ctx, x, y, s) => {
        circle(ctx, s, x, y, 28, C.white);
        poly(ctx, s, [[x, y - 12], [x + 11, y - 4], [x + 7, y + 10], [x - 7, y + 10], [x - 11, y - 4]], INK, null);
        line(ctx, s, x - 22, y - 14, x - 8, y - 6, INK, 2);
        line(ctx, s, x + 22, y - 14, x + 8, y - 6, INK, 2);
        line(ctx, s, x - 16, y + 20, x - 6, y + 12, INK, 2);
        line(ctx, s, x + 16, y + 20, x + 6, y + 12, INK, 2);
      } },
      { id: 2, name: '球门', targetX: -78, targetY: -14, width: 72, height: 92, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 32, y - 40, 64, 80, 6, C.white, INK);
        for (let i = 1; i < 4; i++) {
          line(ctx, s, x - 32 + i * 16, y - 40, x - 32 + i * 16, y + 40, C.gray, 1.4);
          line(ctx, s, x - 32, y - 40 + i * 20, x + 32, y - 40 + i * 20, C.gray, 1.4);
        }
      } },
      { id: 3, name: '尾巴', targetX: 92, targetY: 26, width: 48, height: 72, draw: (ctx, x, y, s) => {
        arc(ctx, s, x - 6, y - 4, 18, Math.PI * 0.1, Math.PI * 1.4, C.orangeDeep, 5);
        circle(ctx, s, x + 8, y + 20, 8, C.orangeDeep);
      } },
      { id: 4, name: '眼睛', targetX: 0, targetY: -36, width: 48, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
    ],
  },
  {
    name: '老虎划船',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 84, 118, 34, C.blueLight);
      arc(ctx, s, x - 70, y + 82, 20, Math.PI, Math.PI * 2, C.white, 2.2);
      fillPath(ctx, s, C.brown, c => {
        c.moveTo(x - 74, y + 38);
        c.quadraticCurveTo(x - 64, y + 88, x, y + 92);
        c.quadraticCurveTo(x + 64, y + 88, x + 74, y + 38);
        c.quadraticCurveTo(x, y + 58, x - 74, y + 38);
      });
      ellipse(ctx, s, x, y + 8, 42, 38, C.orange);
      circle(ctx, s, x, y - 52, 34, C.orange);
      circle(ctx, s, x - 26, y - 76, 11, C.orange);
      circle(ctx, s, x + 26, y - 76, 11, C.orange);
      ellipse(ctx, s, x, y - 40, 18, 14, C.cream);
      blushPair(ctx, s, x, y - 36, 24, 7);
    },
    parts: [
      { id: 1, name: '船帆', targetX: 0, targetY: -88, width: 88, height: 96, draw: (ctx, x, y, s) => {
        line(ctx, s, x, y - 44, x, y + 44, C.brownDeep, 5);
        poly(ctx, s, [[x - 4, y - 44], [x - 4, y + 20], [x - 42, y + 20]], C.white);
        poly(ctx, s, [[x + 4, y - 44], [x + 4, y + 20], [x + 42, y + 20]], C.pinkLight);
      } },
      { id: 2, name: '船桨', targetX: -76, targetY: 18, width: 54, height: 92, draw: (ctx, x, y, s) => {
        line(ctx, s, x + 16, y - 36, x - 12, y + 30, C.brownDeep, 4);
        ellipse(ctx, s, x - 16, y + 34, 10, 16, C.creamDeep, INK, -0.4);
      } },
      { id: 3, name: '救生圈', targetX: 70, targetY: 36, width: 70, height: 70, draw: (ctx, x, y, s) => {
        fillPath(ctx, s, C.orange, c => {
          c.arc(x, y, 30, 0, Math.PI * 2);
          c.arc(x, y, 16, 0, Math.PI * 2, true);
        });
        arc(ctx, s, x, y, 23, Math.PI * 0.15, Math.PI * 0.4, C.white, 3);
        arc(ctx, s, x, y, 23, Math.PI * 1.15, Math.PI * 1.4, C.white, 3);
      } },
      { id: 4, name: '眼睛', targetX: 0, targetY: -54, width: 46, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
    ],
  },
  {
    name: '青蛙吃冰淇淋',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 78, 118, 52, C.blueLight);
      ellipse(ctx, s, x, y + 18, 72, 54, C.green);
      ellipse(ctx, s, x, y + 34, 44, 28, C.greenLight);
      line(ctx, s, x - 50, y + 66, x - 60, y + 84, C.greenDeep, 8);
      line(ctx, s, x + 46, y + 66, x + 56, y + 84, C.greenDeep, 8);
    },
    parts: [
      { id: 1, name: '冰淇淋', targetX: 56, targetY: 30, width: 58, height: 92, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 14, y + 4], [x + 14, y + 4], [x, y + 46]], C.orange);
        line(ctx, s, x - 8, y + 16, x + 8, y + 16, C.orangeDeep, 1.6);
        line(ctx, s, x - 4, y + 30, x + 4, y + 30, C.orangeDeep, 1.6);
        circle(ctx, s, x - 10, y - 6, 13, C.pink);
        circle(ctx, s, x + 10, y - 6, 13, C.cream);
        circle(ctx, s, x, y - 22, 12, C.pinkLight);
        circle(ctx, s, x, y - 30, 4, C.redDeep, null);
      } },
      { id: 2, name: '荷叶', targetX: -78, targetY: 86, width: 78, height: 40, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 34, 16, C.green);
        line(ctx, s, x, y, x + 18, y - 12, C.greenDeep, 1.8);
        line(ctx, s, x, y, x - 14, y + 10, C.greenDeep, 1.8);
      } },
      { id: 3, name: '眼睛', targetX: 0, targetY: -30, width: 56, height: 38, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => {
          circle(ctx, s, x + dir * 22, y, 15, C.green);
          circle(ctx, s, x + dir * 22, y, 6, INK, null);
          circle(ctx, s, x + dir * 22 - 2, y - 2, 2.2, C.white, null);
        });
      } },
      { id: 4, name: '嘴巴', targetX: 0, targetY: 2, width: 54, height: 26, draw: (ctx, x, y, s) => {
        arc(ctx, s, x, y - 6, 22, Math.PI * 0.15, Math.PI * 0.85, C.greenDeep, 2.4);
      } },
    ],
  },
  {
    name: '小猫浇花',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 106, 118, 22, C.greenLight);
      ellipse(ctx, s, x, y + 36, 44, 46, C.orange);
      circle(ctx, s, x, y - 14, 38, C.orange);
      poly(ctx, s, [[x - 28, y - 36], [x - 46, y - 62], [x - 12, y - 48]], C.orange);
      poly(ctx, s, [[x + 28, y - 36], [x + 46, y - 62], [x + 12, y - 48]], C.orange);
      ellipse(ctx, s, x, y + 8, 22, 18, C.cream);
      blushPair(ctx, s, x, y, 26, 7);
      line(ctx, s, x - 26, y + 70, x - 32, y + 102, C.orangeDeep, 9);
      line(ctx, s, x + 22, y + 70, x + 28, y + 102, C.orangeDeep, 9);
    },
    parts: [
      { id: 1, name: '水壶', targetX: 58, targetY: 22, width: 74, height: 62, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 22, y - 10, 42, 28, 8, C.blue);
        line(ctx, s, x + 20, y - 4, x + 34, y - 20, C.blueDeep, 3);
        arc(ctx, s, x + 2, y + 24, 16, Math.PI * 0.2, Math.PI * 0.8, C.blueDeep, 2.4);
        circle(ctx, s, x + 36, y - 24, 4, C.blueLight);
        circle(ctx, s, x + 26, y - 34, 3, C.blueLight);
      } },
      { id: 2, name: '花盆', targetX: 78, targetY: 88, width: 60, height: 72, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 18, y + 6, 36, 28, 8, C.orangeDeep);
        line(ctx, s, x, y + 6, x, y - 10, C.greenDeep, 3);
        circle(ctx, s, x, y - 18, 8, C.yellow, null);
        [-1, 1].forEach(dir => circle(ctx, s, x + dir * 14, y - 24, 8, C.red));
        circle(ctx, s, x, y - 32, 8, C.red);
      } },
      { id: 3, name: '蝴蝶', targetX: -80, targetY: -86, width: 64, height: 54, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => {
          ellipse(ctx, s, x + dir * 16, y - 6, 14, 12, C.purple, INK, dir * 0.3);
          ellipse(ctx, s, x + dir * 13, y + 14, 10, 10, C.purpleDeep, INK, dir * 0.4);
        });
        line(ctx, s, x, y - 16, x, y + 20, C.brownDeep, 3);
        line(ctx, s, x, y - 16, x - 8, y - 24, INK, 1.8);
        line(ctx, s, x, y - 16, x + 8, y - 24, INK, 1.8);
      } },
      { id: 4, name: '眼睛', targetX: 0, targetY: -18, width: 46, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 12, 5) },
      { id: 5, name: '尾巴', targetX: -86, targetY: 40, width: 54, height: 76, draw: (ctx, x, y, s) => {
        arc(ctx, s, x + 4, y + 10, 22, Math.PI * 0.2, Math.PI * 1.5, C.orange, 5);
        circle(ctx, s, x - 6, y - 16, 9, C.orange);
      } },
    ],
  },
  {
    name: '长颈鹿摘苹果',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 108, 118, 22, C.greenLight);
      rrect(ctx, s, x + 68, y - 46, 20, 154, 8, C.brownDeep);
      line(ctx, s, x + 88, y - 40, x + 100, y - 52, C.brownDeep, 6);
      ellipse(ctx, s, x, y + 56, 46, 40, C.yellow);
      rrect(ctx, s, x - 8, y - 20, 26, 84, 10, C.yellow);
      circle(ctx, s, x - 2, y - 52, 30, C.yellow);
      line(ctx, s, x - 2, y - 79, x - 6, y - 94, C.orangeDeep, 4);
      circle(ctx, s, x - 6, y - 96, 5, C.brownDeep);
      line(ctx, s, x + 2, y - 79, x + 6, y - 94, C.orangeDeep, 4);
      circle(ctx, s, x + 6, y - 96, 5, C.brownDeep);
      ellipse(ctx, s, x - 2, y - 40, 16, 12, C.creamDeep);
      blushPair(ctx, s, x - 2, y - 36, 20, 6);
      line(ctx, s, x - 24, y + 86, x - 30, y + 106, C.orangeDeep, 8);
      line(ctx, s, x + 22, y + 86, x + 28, y + 106, C.orangeDeep, 8);
    },
    parts: [
      { id: 1, name: '苹果', targetX: 92, targetY: -56, width: 44, height: 50, draw: (ctx, x, y, s) => {
        circle(ctx, s, x - 6, y, 13, C.red);
        circle(ctx, s, x + 6, y, 13, C.red);
        line(ctx, s, x, y - 12, x, y - 20, C.brownDeep, 2);
        ellipse(ctx, s, x + 8, y - 20, 7, 4, C.green, INK, -0.5);
      } },
      { id: 2, name: '果篮', targetX: -70, targetY: 88, width: 64, height: 56, draw: (ctx, x, y, s) => {
        fillPath(ctx, s, C.creamDeep, c => {
          c.moveTo(x - 26, y - 8);
          c.lineTo(x + 26, y - 8);
          c.lineTo(x + 18, y + 22);
          c.lineTo(x - 18, y + 22);
          c.closePath();
        });
        arc(ctx, s, x, y - 8, 24, Math.PI * 1.05, Math.PI * 1.95, C.brownDeep, 3);
        circle(ctx, s, x - 8, y - 2, 6, C.red, null);
        circle(ctx, s, x + 8, y - 2, 6, C.red, null);
      } },
      { id: 3, name: '树叶', targetX: 56, targetY: -70, width: 66, height: 58, draw: (ctx, x, y, s) => {
        line(ctx, s, x + 20, y + 16, x - 10, y - 4, C.brownDeep, 2);
        ellipse(ctx, s, x - 16, y - 12, 14, 8, C.green, INK, -0.5);
        ellipse(ctx, s, x + 2, y - 22, 15, 8, C.green, INK, 0.45);
        ellipse(ctx, s, x - 20, y + 12, 12, 7, C.greenDeep, INK, 0.3);
      } },
      { id: 4, name: '斑点', targetX: -4, targetY: -14, width: 40, height: 70, draw: (ctx, x, y, s) => {
        circle(ctx, s, x - 10, y - 20, 6, C.orangeDeep, null);
        circle(ctx, s, x + 9, y - 2, 6, C.orangeDeep, null);
        circle(ctx, s, x - 9, y + 18, 5, C.orangeDeep, null);
      } },
      { id: 5, name: '眼睛', targetX: -2, targetY: -58, width: 42, height: 22, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 11, 4.5) },
    ],
  },
  {
    name: '企鹅滑雪',
    drawBase: (ctx, x, y, s) => {
      fillPath(ctx, s, C.white, c => {
        c.moveTo(x - 112, y + 96);
        c.quadraticCurveTo(x - 20, y + 40, x + 96, y + 100);
        c.lineTo(x + 120, y + 114);
        c.lineTo(x - 120, y + 114);
        c.closePath();
      }, null);
      line(ctx, s, x - 112, y + 112, x + 112, y + 112, C.blueLight, 4);
      ellipse(ctx, s, x, y + 10, 42, 52, C.brownDeep);
      ellipse(ctx, s, x, y + 20, 28, 38, C.white);
      blushPair(ctx, s, x, y - 2, 26, 7);
    },
    parts: [
      { id: 1, name: '滑雪板', targetX: -4, targetY: 82, width: 130, height: 30, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 62, y - 10, 124, 20, 10, C.orange);
        line(ctx, s, x - 40, y, x + 44, y, C.orangeDeep, 2);
      } },
      { id: 2, name: '雪杖', targetX: 64, targetY: 20, width: 38, height: 92, draw: (ctx, x, y, s) => {
        line(ctx, s, x, y - 38, x, y + 28, C.grayDeep, 3);
        arc(ctx, s, x, y - 38, 8, Math.PI, Math.PI * 2, C.grayDeep, 2.4);
        circle(ctx, s, x, y + 32, 8, C.gray, INK);
      } },
      { id: 3, name: '围巾', targetX: -34, targetY: -34, width: 72, height: 44, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 32, y - 8, 64, 14, 7, C.red);
        rrect(ctx, s, x + 14, y, 14, 28, 6, C.redDeep);
        line(ctx, s, x + 18, y + 10, x + 30, y + 10, C.red, 1.6);
      } },
      { id: 4, name: '雪花', targetX: -84, targetY: -86, width: 58, height: 58, draw: (ctx, x, y, s) => {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          line(ctx, s, x, y, x + Math.cos(a) * 22, y + Math.sin(a) * 22, C.blueDeep, 2);
        }
        circle(ctx, s, x, y, 4, C.blueDeep, null);
      } },
      { id: 5, name: '眼睛', targetX: 0, targetY: -46, width: 46, height: 24, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 11, 4.5) },
    ],
  },
  {
    name: '考拉抱树',
    drawBase: (ctx, x, y, s) => {
      rrect(ctx, s, x + 6, y - 66, 42, 200, 10, C.brown);
      line(ctx, s, x - 66, y - 44, x + 100, y - 44, C.brown, 8);
      ellipse(ctx, s, x - 6, y + 26, 42, 46, C.gray);
      circle(ctx, s, x - 4, y - 28, 34, C.gray);
      circle(ctx, s, x - 40, y - 52, 16, C.gray);
      circle(ctx, s, x + 32, y - 52, 16, C.gray);
      blushPair(ctx, s, x - 4, y - 14, 24, 7);
    },
    parts: [
      { id: 1, name: '树叶簇', targetX: -78, targetY: -86, width: 72, height: 58, draw: (ctx, x, y, s) => {
        line(ctx, s, x + 24, y + 18, x - 6, y - 8, C.brownDeep, 2.4);
        ellipse(ctx, s, x - 18, y - 12, 16, 9, C.green, INK, -0.5);
        ellipse(ctx, s, x + 2, y - 24, 15, 8, C.greenDeep, INK, 0.4);
        ellipse(ctx, s, x + 16, y + 2, 13, 7, C.green, INK, 0.9);
      } },
      { id: 2, name: '月亮', targetX: 82, targetY: -104, width: 60, height: 60, draw: (ctx, x, y, s) => {
        fillPath(ctx, s, C.yellow, c => {
          c.arc(x, y, 26, 0, Math.PI * 2);
          c.arc(x + 12, y - 6, 22, 0, Math.PI * 2, true);
        }, null);
        arc(ctx, s, x, y, 26, Math.PI * 0.6, Math.PI * 1.8, C.yellow, 2.4);
      } },
      { id: 3, name: '星星', targetX: 64, targetY: -34, width: 44, height: 44, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x, y - 18], [x + 6, y - 4], [x + 20, y - 2], [x + 9, y + 8], [x + 12, y + 22], [x, y + 14], [x - 12, y + 22], [x - 9, y + 8], [x - 20, y - 2], [x - 6, y - 4]], C.yellow);
      } },
      { id: 4, name: '眼睛', targetX: -4, targetY: -34, width: 44, height: 22, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 11, 4.5) },
    ],
  },
  {
    name: '狐狸推小车',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 106, 118, 22, C.greenLight);
      ellipse(ctx, s, x, y + 18, 40, 42, C.orange);
      circle(ctx, s, x, y - 38, 36, C.orange);
      poly(ctx, s, [[x - 26, y - 64], [x - 16, y - 94], [x - 6, y - 62]], C.orangeDeep);
      poly(ctx, s, [[x + 26, y - 64], [x + 16, y - 94], [x + 6, y - 62]], C.orangeDeep);
      ellipse(ctx, s, x, y - 24, 20, 16, C.cream);
      blushPair(ctx, s, x, y - 18, 26, 7);
      line(ctx, s, x - 22, y + 74, x - 28, y + 102, C.orangeDeep, 8);
      line(ctx, s, x + 20, y + 74, x + 26, y + 102, C.orangeDeep, 8);
      line(ctx, s, x - 26, y + 34, x - 56, y + 44, C.orangeDeep, 6);
    },
    parts: [
      { id: 1, name: '车轮', targetX: 68, targetY: 82, width: 60, height: 60, draw: (ctx, x, y, s) => {
        circle(ctx, s, x, y, 26, C.white, INK);
        circle(ctx, s, x, y, 6, C.brownDeep, null);
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + Math.PI / 4;
          line(ctx, s, x, y, x + Math.cos(a) * 22, y + Math.sin(a) * 22, C.grayDeep, 2);
        }
      } },
      { id: 2, name: '木箱', targetX: 24, targetY: 52, width: 64, height: 54, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 26, y - 18, 52, 36, 5, C.brownLight);
        line(ctx, s, x - 26, y - 4, x + 26, y - 4, C.brownDeep, 2);
        line(ctx, s, x - 26, y + 10, x + 26, y + 10, C.brownDeep, 2);
        circle(ctx, s, x - 8, y - 24, 7, C.red, null);
        circle(ctx, s, x + 10, y - 22, 6, C.green, null);
      } },
      { id: 3, name: '车把', targetX: -72, targetY: 42, width: 50, height: 58, draw: (ctx, x, y, s) => {
        line(ctx, s, x + 14, y + 24, x - 6, y - 14, C.grayDeep, 4);
        line(ctx, s, x - 22, y - 22, x + 16, y - 14, C.grayDeep, 4);
        circle(ctx, s, x - 22, y - 22, 6, C.brownDeep);
      } },
      { id: 4, name: '大尾巴', targetX: -88, targetY: -8, width: 58, height: 80, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 24, 30, C.orange, INK, -0.5);
        circle(ctx, s, x - 10, y - 24, 13, C.white);
      } },
      { id: 5, name: '眼睛', targetX: 0, targetY: -42, width: 46, height: 22, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 11, 4.5) },
    ],
  },
  {
    name: '奶牛散步',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 106, 118, 22, C.greenLight);
      line(ctx, s, x - 112, y + 84, x - 112, y + 106, C.brownLight, 4);
      line(ctx, s, x - 92, y + 84, x - 92, y + 106, C.brownLight, 4);
      line(ctx, s, x + 92, y + 84, x + 92, y + 106, C.brownLight, 4);
      line(ctx, s, x + 112, y + 84, x + 112, y + 106, C.brownLight, 4);
      line(ctx, s, x - 112, y + 92, x + 112, y + 92, C.brownLight, 3);
      line(ctx, s, x - 112, y + 102, x + 112, y + 102, C.brownLight, 3);
      ellipse(ctx, s, x, y + 20, 62, 46, C.white);
      circle(ctx, s, x, y - 42, 36, C.white);
      ellipse(ctx, s, x - 34, y - 60, 13, 9, C.creamDeep, INK, -0.4);
      ellipse(ctx, s, x + 34, y - 60, 13, 9, C.creamDeep, INK, 0.4);
      ellipse(ctx, s, x, y - 24, 30, 22, C.pinkLight);
      circle(ctx, s, x - 9, y - 26, 3.5, INK, null);
      circle(ctx, s, x + 9, y - 26, 3.5, INK, null);
      blushPair(ctx, s, x, y - 14, 26, 8);
      line(ctx, s, x - 34, y + 70, x - 40, y + 102, C.white, 10);
      line(ctx, s, x + 32, y + 70, x + 38, y + 102, C.white, 10);
      line(ctx, s, x - 40, y + 102, x - 34, y + 102, INK, 3);
      line(ctx, s, x + 38, y + 102, x + 44, y + 102, INK, 3);
    },
    parts: [
      { id: 1, name: '牛铃', targetX: 0, targetY: 24, width: 48, height: 52, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 20, y - 16, 40, 10, 5, C.red);
        fillPath(ctx, s, C.yellow, c => {
          c.moveTo(x - 12, y - 6);
          c.quadraticCurveTo(x, y + 22, x + 12, y - 6);
          c.quadraticCurveTo(x, y - 12, x - 12, y - 6);
        });
        circle(ctx, s, x, y + 16, 4, C.brownDeep, null);
      } },
      { id: 2, name: '小花', targetX: 84, targetY: 74, width: 54, height: 68, draw: (ctx, x, y, s) => {
        line(ctx, s, x, y + 24, x, y - 4, C.greenDeep, 3);
        circle(ctx, s, x, y - 12, 7, C.yellow, null);
        [-1, 1].forEach(dir => {
          circle(ctx, s, x + dir * 12, y - 18, 8, C.pink);
          circle(ctx, s, x, y - 26, 8, C.pink);
        });
      } },
      { id: 3, name: '白云', targetX: -82, targetY: -104, width: 72, height: 44, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x - 14, y, 20, 14, C.white);
        ellipse(ctx, s, x + 10, y - 6, 22, 16, C.white);
        ellipse(ctx, s, x + 2, y + 8, 18, 12, C.white);
      } },
      { id: 4, name: '尾巴', targetX: -92, targetY: 28, width: 48, height: 72, draw: (ctx, x, y, s) => {
        line(ctx, s, x + 6, y - 20, x - 4, y + 8, C.white, 5);
        circle(ctx, s, x - 6, y + 18, 9, C.white);
        circle(ctx, s, x - 6, y + 18, 4, C.pink, null);
      } },
      { id: 5, name: '眼睛', targetX: 0, targetY: -46, width: 44, height: 22, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 11, 4.5) },
    ],
  },
  {
    name: '小鸡唱歌',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 104, 118, 22, C.greenLight);
      ellipse(ctx, s, x, y + 78, 58, 22, C.creamDeep);
      circle(ctx, s, x, y + 14, 42, C.yellow);
      circle(ctx, s, x, y - 38, 30, C.yellow);
      blushPair(ctx, s, x, y - 22, 32, 8);
      line(ctx, s, x - 26, y + 56, x - 32, y + 78, C.orangeDeep, 6);
      line(ctx, s, x + 22, y + 56, x + 28, y + 78, C.orangeDeep, 6);
    },
    parts: [
      { id: 1, name: '音符', targetX: 72, targetY: -86, width: 54, height: 72, draw: (ctx, x, y, s) => {
        circle(ctx, s, x - 8, y + 22, 9, C.purpleDeep);
        line(ctx, s, x, y + 22, x + 4, y - 26, C.purpleDeep, 3);
        rrect(ctx, s, x + 4, y - 26, 16, 8, 4, C.purpleDeep);
        circle(ctx, s, x + 24, y + 32, 7, C.purple);
        line(ctx, s, x + 30, y + 32, x + 34, y - 8, C.purple, 2.6);
        rrect(ctx, s, x + 34, y - 8, 14, 7, 3.5, C.purple);
      } },
      { id: 2, name: '蛋', targetX: -62, targetY: 68, width: 44, height: 58, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 18, 26, C.white);
        arc(ctx, s, x - 4, y - 6, 9, Math.PI * 0.2, Math.PI * 0.9, C.creamDeep, 1.6);
      } },
      { id: 3, name: '小虫', targetX: 84, targetY: 52, width: 54, height: 32, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => circle(ctx, s, x + dir * 12, y, 8, C.greenDeep));
        circle(ctx, s, x + 22, y - 2, 7, C.greenDeep);
        line(ctx, s, x + 24, y - 8, x + 30, y - 16, INK, 1.6);
        line(ctx, s, x + 26, y - 4, x + 34, y - 8, INK, 1.6);
        circle(ctx, s, x + 23, y - 4, 1.6, INK, null);
      } },
      { id: 4, name: '眼睛', targetX: 0, targetY: -42, width: 44, height: 22, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 10, 4.5) },
      { id: 5, name: '小喙', targetX: 0, targetY: -14, width: 32, height: 28, draw: (ctx, x, y, s) => poly(ctx, s, [[x - 9, y - 5], [x + 9, y - 5], [x, y + 10]], C.orangeDeep) },
    ],
  },
  {
    name: '猫头鹰守夜',
    drawBase: (ctx, x, y, s) => {
      line(ctx, s, x - 112, y + 84, x + 112, y + 84, C.brownDeep, 16);
      ellipse(ctx, s, x, y - 2, 52, 62, C.brownDeep);
      ellipse(ctx, s, x, y + 18, 34, 42, C.cream);
      line(ctx, s, x - 30, y + 84, x - 24, y + 98, C.orangeDeep, 4);
      line(ctx, s, x + 26, y + 84, x + 20, y + 98, C.orangeDeep, 4);
    },
    parts: [
      { id: 1, name: '月亮', targetX: -80, targetY: -104, width: 64, height: 64, draw: (ctx, x, y, s) => {
        fillPath(ctx, s, C.yellowLight, c => {
          c.arc(x, y, 28, 0, Math.PI * 2);
          c.arc(x + 13, y - 6, 24, 0, Math.PI * 2, true);
        }, null);
        arc(ctx, s, x, y, 28, Math.PI * 0.55, Math.PI * 1.85, C.yellow, 2.2);
      } },
      { id: 2, name: '星星', targetX: 76, targetY: -80, width: 64, height: 58, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 20, y - 8], [x - 12, y + 4], [x + 2, y + 5], [x - 8, y + 14], [x - 6, y + 26], [x - 20, y + 20], [x - 34, y + 26], [x - 32, y + 14], [x - 42, y + 5], [x - 28, y + 4]], C.yellow);
        poly(ctx, s, [[x + 30, y - 24], [x + 34, y - 16], [x + 42, y - 14], [x + 35, y - 8], [x + 37, y], [x + 30, y - 4], [x + 23, y], [x + 25, y - 8], [x + 18, y - 14], [x + 26, y - 16]], C.yellowLight);
      } },
      { id: 3, name: '耳羽', targetX: 0, targetY: -72, width: 76, height: 40, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 26, y + 6, 52, 14, 7, C.brownDeep, null);
        [-1, 1].forEach(dir => poly(ctx, s, [[x + dir * 18, y + 16], [x + dir * 40, y - 14], [x + dir * 36, y + 14]], C.brownDeep));
      } },
      { id: 4, name: '眼睛', targetX: 0, targetY: -28, width: 62, height: 38, draw: (ctx, x, y, s) => {
        [-1, 1].forEach(dir => {
          circle(ctx, s, x + dir * 18, y, 16, C.white, INK);
          circle(ctx, s, x + dir * 18, y, 6, INK, null);
          circle(ctx, s, x + dir * 18 + 2, y - 3, 2.2, C.white, null);
        });
      } },
      { id: 5, name: '尖喙', targetX: 0, targetY: -4, width: 30, height: 26, draw: (ctx, x, y, s) => poly(ctx, s, [[x - 8, y - 5], [x + 8, y - 5], [x, y + 10]], C.orangeDeep) },
    ],
  },
  {
    name: '蜗牛散步',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 100, 118, 24, C.greenLight);
      arc(ctx, s, x, y + 96, 60, Math.PI * 0.9, Math.PI * 2.1, C.creamDeep, 6);
      ellipse(ctx, s, x + 2, y + 44, 60, 22, C.creamDeep);
      circle(ctx, s, x + 34, y + 14, 26, C.creamDeep);
      blushPair(ctx, s, x + 40, y + 18, 14, 6);
    },
    parts: [
      { id: 1, name: '壳', targetX: -26, targetY: -8, width: 104, height: 104, draw: (ctx, x, y, s) => {
        circle(ctx, s, x, y, 48, C.orange);
        arc(ctx, s, x, y, 34, 0, Math.PI * 1.7, C.orangeDeep, 3);
        arc(ctx, s, x, y, 20, Math.PI * 0.2, Math.PI * 1.8, C.orangeDeep, 3);
        arc(ctx, s, x, y, 8, Math.PI * 0.4, Math.PI * 1.9, C.orangeDeep, 2.6);
      } },
      { id: 2, name: '眼睛', targetX: 34, targetY: 0, width: 48, height: 64, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 14, y + 10, 28, 10, 5, C.creamDeep, null);
        [-1, 1].forEach(dir => {
          line(ctx, s, x + dir * 8, y + 14, x + dir * 11, y - 8, INK, 2.2);
          circle(ctx, s, x + dir * 11, y - 10, 6, C.white);
          circle(ctx, s, x + dir * 11, y - 10, 2.6, INK, null);
        });
      } },
      { id: 3, name: '蘑菇', targetX: 84, targetY: 62, width: 60, height: 68, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 8, y - 2, 16, 32, 6, C.cream);
        fillPath(ctx, s, C.red, c => {
          c.arc(x, y - 4, 24, Math.PI, Math.PI * 2);
          c.lineTo(x + 24, y + 2);
          c.lineTo(x - 24, y + 2);
          c.closePath();
        });
        circle(ctx, s, x - 10, y - 12, 4, C.white, null);
        circle(ctx, s, x + 8, y - 8, 4, C.white, null);
      } },
      { id: 4, name: '小叶子', targetX: -84, targetY: 72, width: 62, height: 44, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 24, 11, C.green, INK, -0.4);
        line(ctx, s, x - 18, y + 8, x + 16, y - 6, C.greenDeep, 1.6);
      } },
    ],
  },
  {
    name: '瓢虫飞飞',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 78, 100, 28, C.green);
      line(ctx, s, x - 70, y + 78, x, y + 60, C.greenDeep, 1.6);
      circle(ctx, s, x, y + 14, 56, C.red);
      circle(ctx, s, x, y - 50, 24, INK);
      blushPair(ctx, s, x, y - 44, 12, 5);
      line(ctx, s, x, y - 20, x, y + 66, INK, 2.4);
    },
    parts: [
      { id: 1, name: '黑点', targetX: 0, targetY: 18, width: 90, height: 76, draw: (ctx, x, y, s) => {
        circle(ctx, s, x - 28, y + 2, 10, INK, null);
        circle(ctx, s, x + 28, y + 2, 10, INK, null);
        circle(ctx, s, x - 16, y + 34, 8, INK, null);
        circle(ctx, s, x + 16, y + 34, 8, INK, null);
      } },
      { id: 2, name: '触角', targetX: 0, targetY: -78, width: 60, height: 38, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 14, y + 8, 28, 10, 5, INK, null);
        [-1, 1].forEach(dir => {
          line(ctx, s, x + dir * 6, y + 12, x + dir * 20, y - 10, INK, 2.2);
          circle(ctx, s, x + dir * 20, y - 12, 4, INK, null);
        });
      } },
      { id: 3, name: '翅膀', targetX: -78, targetY: 2, width: 80, height: 92, draw: (ctx, x, y, s) => {
        ellipse(ctx, s, x, y, 30, 40, C.pinkLight, INK, -0.35);
        arc(ctx, s, x, y, 22, Math.PI * 0.4, Math.PI * 1.5, C.pink, 2);
        line(ctx, s, x + 16, y - 28, x + 26, y - 40, INK, 2);
      } },
      { id: 4, name: '小花', targetX: 84, targetY: 66, width: 58, height: 70, draw: (ctx, x, y, s) => {
        line(ctx, s, x, y + 22, x, y - 2, C.greenDeep, 3);
        circle(ctx, s, x, y - 10, 6, C.yellow, null);
        [-1, 1].forEach(dir => {
          circle(ctx, s, x + dir * 12, y - 16, 8, C.white);
          circle(ctx, s, x, y - 24, 8, C.white);
        });
      } },
      { id: 5, name: '眼睛', targetX: 0, targetY: -50, width: 44, height: 22, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 10, 4.5) },
    ],
  },
  {
    name: '雪人',
    drawBase: (ctx, x, y, s) => {
      ellipse(ctx, s, x, y + 112, 118, 24, C.white);
      line(ctx, s, x - 96, y + 100, x + 96, y + 100, C.blueLight, 3);
      circle(ctx, s, x, y + 56, 58, C.white);
      circle(ctx, s, x, y - 30, 42, C.white);
      line(ctx, s, x - 60, y + 52, x - 100, y + 12, C.brownDeep, 4);
      line(ctx, s, x - 100, y + 12, x - 112, y - 6, C.brownDeep, 4);
      line(ctx, s, x + 58, y + 52, x + 96, y + 14, C.brownDeep, 4);
      line(ctx, s, x + 96, y + 14, x + 108, y - 2, C.brownDeep, 4);
    },
    parts: [
      { id: 1, name: '帽子', targetX: 0, targetY: -92, width: 78, height: 52, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 32, y + 10, 64, 10, 5, C.redDeep);
        rrect(ctx, s, x - 22, y - 20, 44, 32, 6, C.red);
        circle(ctx, s, x, y + 12, 7, C.white, null);
      } },
      { id: 2, name: '胡萝卜鼻子', targetX: 0, targetY: -34, width: 48, height: 20, draw: (ctx, x, y, s) => {
        poly(ctx, s, [[x - 18, y - 4], [x + 20, y], [x - 18, y + 7]], C.orangeDeep);
      } },
      { id: 3, name: '围巾', targetX: 0, targetY: 0, width: 96, height: 42, draw: (ctx, x, y, s) => {
        rrect(ctx, s, x - 38, y - 8, 76, 16, 8, C.green);
        rrect(ctx, s, x + 12, y + 2, 16, 30, 7, C.greenDeep);
      } },
      { id: 4, name: '纽扣', targetX: 0, targetY: 56, width: 26, height: 54, draw: (ctx, x, y, s) => {
        circle(ctx, s, x, y - 18, 5, INK, null);
        circle(ctx, s, x, y, 5, INK, null);
        circle(ctx, s, x, y + 18, 5, INK, null);
      } },
      { id: 5, name: '眼睛', targetX: 0, targetY: -46, width: 40, height: 20, draw: (ctx, x, y, s) => eyePair(ctx, s, x, y, 10, 4) },
    ],
  },
];
