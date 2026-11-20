import React from 'react';

// 「火眼金睛」专用 SVG 图标池（独立资源，不被其他游戏引用）
// 统一视觉语言：
// - 100×100 画布，主轮廓 5px 圆头描边，内部细节 3.5px
// - 墨色 #334155；填充 #F8FAFC / #E2E8F0；点缀仅用低饱和蓝 #BFDBFE
// - 每组 common / odd 只差一处细节：部件有无、左右镜像、位置/数量、小角度

export type IconVariant = 'common' | 'odd';

export interface OddOneIconFamily {
  id: string;
  group: string;
  name: string;
  subtlety: 1 | 2 | 3;
  render: (variant: IconVariant) => React.ReactNode;
}

const INK = '#334155';
const FILL = '#F8FAFC';
const SOFT = '#E2E8F0';
const BLUE = '#BFDBFE';

const outline = {
  fill: 'none',
  stroke: INK,
  strokeWidth: 5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

const fine = { ...outline, strokeWidth: 3.5 } as const;

export const ODD_ONE_ICON_FAMILIES: OddOneIconFamily[] = [
  // ---------------- 器物组 ----------------
  {
    id: 'cup',
    group: '器物',
    name: '水杯',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M28 38 H72 L69 84 Q68.5 90 62 90 H38 Q31.5 90 31 84 Z" {...outline} fill={FILL} />
        {v === 'common' ? (
          <path d="M72 48 Q88 48 88 64 Q88 80 72 80" {...outline} />
        ) : (
          <path d="M28 48 Q12 48 12 64 Q12 80 28 80" {...outline} />
        )}
        <path d="M30 84 H70" {...fine} />
      </>
    ),
  },
  {
    id: 'mug',
    group: '器物',
    name: '马克杯',
    subtlety: 2,
    render: (v) => (
      <>
        <rect x="26" y="34" width="46" height="54" rx="9" {...outline} fill={FILL} />
        <path d="M72 48 Q90 48 90 62 Q90 76 72 76" {...outline} />
        {v === 'common' ? (
          <>
            <path d="M33 53 H65" {...fine} />
            <path d="M33 63 H65" {...fine} />
            <path d="M33 73 H65" {...fine} />
          </>
        ) : (
          <>
            <path d="M33 56 H65" {...fine} />
            <path d="M33 68 H65" {...fine} />
          </>
        )}
      </>
    ),
  },
  {
    id: 'bottle',
    group: '器物',
    name: '水瓶',
    subtlety: 3,
    render: (v) => (
      <>
        <rect x="39" y="19" width="22" height="12" rx="4" {...outline} fill={BLUE} />
        <path d="M38 31 H62 V46 Q74 54 74 70 V88 H26 V70 Q26 54 38 46 Z" {...outline} fill={FILL} />
        <rect x="34" y={v === 'common' ? 58 : 66} width={v === 'common' ? 32 : 28} height="14" rx="4" {...fine} fill={BLUE} opacity="0.65" />
      </>
    ),
  },
  {
    id: 'teapot',
    group: '器物',
    name: '茶壶',
    subtlety: 1,
    render: (v) => (
      <>
        <ellipse cx="50" cy="63" rx="28" ry="19" {...outline} fill={FILL} />
        <path d="M22 60 L10 50 L10 66 Z" {...outline} fill={FILL} />
        <path d="M78 54 Q93 60 78 74" {...outline} />
        <path d="M34 47 Q50 37 66 47" {...fine} fill={SOFT} />
        {v === 'common' && <circle cx="50" cy="35" r="4" {...fine} fill={BLUE} />}
      </>
    ),
  },
  {
    id: 'bowl',
    group: '器物',
    name: '小碗',
    subtlety: 1,
    render: (v) => (
      <>
        <path d="M20 50 Q50 64 80 50 Q78 80 50 86 Q22 80 20 50 Z" {...outline} fill={FILL} />
        <circle cx="36" cy="58" r="4" {...fine} fill={BLUE} />
        {v === 'common' && <circle cx="50" cy="62" r="4" {...fine} fill={BLUE} />}
        <circle cx="64" cy="58" r="4" {...fine} fill={BLUE} />
      </>
    ),
  },
  {
    id: 'lamp',
    group: '器物',
    name: '台灯',
    subtlety: 1,
    render: (v) => (
      <>
        <path d="M30 52 L40 22 H60 L70 52 Z" {...outline} fill={SOFT} />
        <path d="M50 52 V82" {...outline} />
        <path d="M36 84 H64" {...outline} />
        {v === 'common' && (
          <>
            <path d="M64 56 V66" {...fine} />
            <circle cx="64" cy="69" r="3" {...fine} fill={BLUE} />
          </>
        )}
      </>
    ),
  },

  // ---------------- 食物组 ----------------
  {
    id: 'mushroom',
    group: '食物',
    name: '蘑菇',
    subtlety: 1,
    render: (v) => (
      <>
        <path d="M18 50 Q20 24 50 24 Q80 24 82 50 Z" {...outline} fill={FILL} />
        <path d="M40 50 L38 82 Q50 88 62 82 L60 50 Z" {...outline} fill={SOFT} />
        <circle cx="38" cy="38" r="4" {...fine} fill={BLUE} />
        {v === 'common' && <circle cx="50" cy="44" r="4" {...fine} fill={BLUE} />}
        <circle cx="62" cy="37" r="4" {...fine} fill={BLUE} />
      </>
    ),
  },
  {
    id: 'apple',
    group: '食物',
    name: '苹果',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M50 30 Q20 30 20 58 Q20 86 50 90 Q80 86 80 58 Q80 30 50 30" {...outline} fill={FILL} />
        <path d="M50 32 Q52 22 57 18" {...fine} />
        {v === 'common' ? (
          <path d="M56 24 Q68 15 77 21 Q71 32 58 29 Z" {...outline} fill={BLUE} />
        ) : (
          <path d="M44 24 Q32 15 23 21 Q29 32 42 29 Z" {...outline} fill={BLUE} />
        )}
      </>
    ),
  },
  {
    id: 'bread',
    group: '食物',
    name: '面包',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M20 46 Q20 30 36 30 H64 Q80 30 80 46 V74 Q80 86 66 86 H34 Q20 86 20 74 Z" {...outline} fill={FILL} />
        <path d="M38 44 V62" {...fine} />
        <path d="M50 42 V62" {...fine} />
        <path d="M62 44 V62" {...fine} />
        <ellipse cx="36" cy="73" rx="3" ry="2" {...fine} fill={BLUE} />
        <ellipse cx="46" cy="75" rx="3" ry="2" {...fine} fill={BLUE} />
        {v === 'common' && <ellipse cx="56" cy="73" rx="3" ry="2" {...fine} fill={BLUE} />}
        <ellipse cx="66" cy="75" rx="3" ry="2" {...fine} fill={BLUE} />
      </>
    ),
  },
  {
    id: 'cherry',
    group: '食物',
    name: '樱桃',
    subtlety: 3,
    render: (v) => (
      <>
        {v === 'common' ? (
          <path d="M40 54 Q46 30 54 22" {...outline} />
        ) : (
          <path d="M40 54 Q42 30 54 22" {...outline} />
        )}
        <path d="M62 52 Q58 34 54 22" {...outline} />
        <path d="M54 22 Q62 12 72 16 Q66 27 54 26 Z" {...fine} fill={BLUE} />
        <circle cx="40" cy="66" r="13" {...outline} fill={BLUE} />
        <circle cx="62" cy="64" r="12" {...outline} fill={BLUE} />
      </>
    ),
  },

  // ---------------- 自然组 ----------------
  {
    id: 'leaf',
    group: '自然',
    name: '叶子',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M50 16 Q82 34 76 70 Q72 88 50 88 Q28 88 24 70 Q18 34 50 16 Z" {...outline} fill={FILL} />
        <path d="M50 22 V84" {...fine} />
        {v === 'common' ? (
          <>
            <path d="M50 40 L33 33 M50 40 L67 33" {...fine} />
            <path d="M50 54 L32 47 M50 54 L68 47" {...fine} />
            <path d="M50 68 L34 61 M50 68 L66 61" {...fine} />
          </>
        ) : (
          <>
            <path d="M50 44 L33 37 M50 44 L67 37" {...fine} />
            <path d="M50 60 L32 53 M50 60 L68 53" {...fine} />
          </>
        )}
      </>
    ),
  },
  {
    id: 'cloud',
    group: '自然',
    name: '云朵',
    subtlety: 1,
    render: (v) => (
      <>
        <path d="M26 70 Q14 70 14 58 Q14 46 26 46 Q28 30 44 30 Q54 22 64 30 Q80 28 84 44 Q94 46 92 58 Q90 70 78 70 Z" {...outline} fill={FILL} />
        {v === 'common' && (
          <>
            <path d="M36 78 V87" {...fine} />
            <path d="M52 80 V89" {...fine} />
          </>
        )}
      </>
    ),
  },
  {
    id: 'moon',
    group: '自然',
    name: '月亮',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M64 16 Q34 20 34 50 Q34 80 64 84 Q44 70 44 50 Q44 30 64 16 Z" {...outline} fill={FILL} />
        {v === 'common' ? (
          <>
            <circle cx="59" cy="38" r="5" {...fine} fill={SOFT} />
            <circle cx="56" cy="62" r="3.5" {...fine} fill={SOFT} />
          </>
        ) : (
          <>
            <circle cx="56" cy="38" r="3.5" {...fine} fill={SOFT} />
            <circle cx="59" cy="62" r="5" {...fine} fill={SOFT} />
          </>
        )}
      </>
    ),
  },
  {
    id: 'flower',
    group: '自然',
    name: '小花',
    subtlety: 3,
    render: (v) => (
      <>
        <g transform={v === 'odd' ? 'rotate(45 50 50)' : undefined}>
          <ellipse cx="50" cy="26" rx="9" ry="14" {...outline} fill={FILL} />
          <ellipse cx="74" cy="50" rx="14" ry="9" {...outline} fill={FILL} />
          <ellipse cx="50" cy="74" rx="9" ry="14" {...outline} fill={FILL} />
          <ellipse cx="26" cy="50" rx="14" ry="9" {...outline} fill={FILL} />
        </g>
        <circle cx="50" cy="50" r="10" {...outline} fill={BLUE} />
      </>
    ),
  },

  // ---------------- 几何组 ----------------
  {
    id: 'triangle',
    group: '几何',
    name: '三角',
    subtlety: 1,
    render: (v) => (
      <>
        <path d="M50 16 L86 82 H14 Z" {...outline} fill={FILL} />
        {v === 'common' && <circle cx="50" cy="58" r="5" {...fine} fill={BLUE} />}
      </>
    ),
  },
  {
    id: 'square',
    group: '几何',
    name: '方块',
    subtlety: 2,
    render: (v) => (
      <>
        <rect x="24" y="24" width="52" height="52" rx="10" {...outline} fill={FILL} />
        {v === 'common' ? (
          <circle cx="66" cy="38" r="4" {...fine} fill={BLUE} />
        ) : (
          <circle cx="34" cy="38" r="4" {...fine} fill={BLUE} />
        )}
      </>
    ),
  },
  {
    id: 'circle',
    group: '几何',
    name: '圆环',
    subtlety: 2,
    render: (v) => (
      <>
        <circle cx="50" cy="50" r="30" {...outline} fill={FILL} />
        <circle cx="50" cy="50" r="7" {...fine} fill={BLUE} />
        {v === 'common' ? (
          <path d="M50 18 V26" {...fine} />
        ) : (
          <path d="M50 74 V82" {...fine} />
        )}
      </>
    ),
  },
  {
    id: 'hexagon',
    group: '几何',
    name: '六边形',
    subtlety: 3,
    render: (v) => (
      <>
        <path d="M50 14 L82 32 V68 L50 86 L18 68 V32 Z" {...outline} fill={FILL} />
        <path d="M50 50 L34 40" {...fine} />
        {v === 'common' && <path d="M50 50 L34 60" {...fine} />}
      </>
    ),
  },
  {
    id: 'star',
    group: '几何',
    name: '星星',
    subtlety: 3,
    render: (v) => (
      <g transform={v === 'odd' ? 'rotate(13 50 50)' : undefined}>
        <path d="M50 14 L61 38 L87 40 L67 58 L73 84 L50 70 L27 84 L33 58 L13 40 L39 38 Z" {...outline} fill={FILL} />
      </g>
    ),
  },

  // ---------------- 居家组 ----------------
  {
    id: 'house',
    group: '居家',
    name: '房子',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M30 44 H70 V84 H30 Z" {...outline} fill={FILL} />
        {v === 'common' ? (
          <rect x="60" y="17" width="9" height="18" {...fine} fill={BLUE} />
        ) : (
          <rect x="31" y="17" width="9" height="18" {...fine} fill={BLUE} />
        )}
        <path d="M20 46 L50 18 L80 46 Z" {...outline} fill={SOFT} />
        <path d="M50 64 V84" {...fine} />
      </>
    ),
  },
  {
    id: 'book',
    group: '居家',
    name: '书本',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M24 30 Q50 22 50 30 Q50 22 76 30 V76 Q50 68 50 76 Q50 68 24 76 Z" {...outline} fill={FILL} />
        <path d="M50 30 V76" {...fine} />
        {v === 'common' ? (
          <path d="M62 28 V46 L66 42 L70 46 V29" {...fine} fill={BLUE} />
        ) : (
          <path d="M30 28 V46 L34 42 L38 46 V29" {...fine} fill={BLUE} />
        )}
      </>
    ),
  },
  {
    id: 'clock',
    group: '居家',
    name: '时钟',
    subtlety: 3,
    render: (v) => (
      <>
        <circle cx="50" cy="50" r="30" {...outline} fill={FILL} />
        <path d="M50 20 V25 M50 75 V80 M20 50 H25 M75 50 H80" {...fine} />
        <path d="M50 50 V29" {...fine} />
        {v === 'common' ? (
          <path d="M50 50 L70 40" {...fine} />
        ) : (
          <path d="M50 50 L58 34" {...fine} />
        )}
      </>
    ),
  },

  // ---------------- 符号组 ----------------
  {
    id: 'heart',
    group: '符号',
    name: '爱心',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M50 82 Q20 62 20 40 Q20 22 36 22 Q46 22 50 32 Q54 22 64 22 Q80 22 80 40 Q80 62 50 82 Z" {...outline} fill={FILL} />
        {v === 'common' ? (
          <circle cx="38" cy="38" r="4" {...fine} fill={BLUE} />
        ) : (
          <circle cx="62" cy="38" r="4" {...fine} fill={BLUE} />
        )}
      </>
    ),
  },
  {
    id: 'bell',
    group: '符号',
    name: '铃铛',
    subtlety: 2,
    render: (v) => (
      <>
        <path d="M32 64 Q32 40 50 36 Q68 40 68 64 Q74 64 74 70 Q74 74 68 74 H32 Q26 74 26 70 Q26 64 32 64 Z" {...outline} fill={FILL} />
        <path d="M46 34 Q50 28 54 34" {...fine} />
        {v === 'common' ? (
          <circle cx="50" cy="80" r="5" {...fine} fill={BLUE} />
        ) : (
          <circle cx="56" cy="80" r="5" {...fine} fill={BLUE} />
        )}
      </>
    ),
  },
  {
    id: 'arrow',
    group: '符号',
    name: '箭头',
    subtlety: 3,
    render: (v) => (
      <>
        <circle cx="50" cy="50" r="30" {...outline} fill={FILL} />
        <g transform={v === 'odd' ? 'rotate(15 50 50)' : undefined}>
          <path d="M31 50 H67" {...outline} />
          <path d="M57 40 L69 50 L57 60" {...outline} />
        </g>
      </>
    ),
  },
];
