// 「火眼金睛」专用关卡配置（仅被 OddOneOutGame 使用）
// 设计原则：图标数量逐关上升；差异层级逐关收窄；单局时间与容错逐步收紧。

export type DifferenceTier = 1 | 2 | 3;

export interface OddOneLevelConfig {
  /** 关卡序号，从 1 开始 */
  level: number;
  /** 关卡片段名，用于 HUD 展示 */
  label: string;
  rows: number;
  cols: number;
  /** 该关只会抽取对应差异层级的图标组 */
  differenceTier: DifferenceTier;
  /** 单局倒计时（秒） */
  timeLimitSec: number;
  /** 单局允许的误点次数，超过后本局按失误处理 */
  wrongLimit: number;
  /** 每次误点扣分 */
  wrongPenalty: number;
  /** 找对一次得分 */
  scoreReward: number;
}

// 蜂巢式递进：
// 数量 16 → 20 → 25 → 30 → 36 → 42
// 差异层级 1 → 1 → 2 → 2 → 3 → 3
// 时间 50s → 45s → 40s → 36s → 32s → 28s
export const ODD_ONE_LEVELS: OddOneLevelConfig[] = [
  { level: 1, label: '入门', rows: 4, cols: 4, differenceTier: 1, timeLimitSec: 50, wrongLimit: 5, wrongPenalty: 8, scoreReward: 100 },
  { level: 2, label: '熟悉', rows: 4, cols: 5, differenceTier: 1, timeLimitSec: 45, wrongLimit: 5, wrongPenalty: 10, scoreReward: 110 },
  { level: 3, label: '进阶', rows: 5, cols: 5, differenceTier: 2, timeLimitSec: 40, wrongLimit: 4, wrongPenalty: 12, scoreReward: 120 },
  { level: 4, label: '挑战', rows: 5, cols: 6, differenceTier: 2, timeLimitSec: 36, wrongLimit: 4, wrongPenalty: 14, scoreReward: 130 },
  { level: 5, label: '高手', rows: 6, cols: 6, differenceTier: 3, timeLimitSec: 32, wrongLimit: 3, wrongPenalty: 16, scoreReward: 140 },
  { level: 6, label: '大师', rows: 6, cols: 7, differenceTier: 3, timeLimitSec: 28, wrongLimit: 3, wrongPenalty: 18, scoreReward: 150 },
];

export const ODD_ONE_TOTAL_LEVELS = ODD_ONE_LEVELS.length;

/** 差异层级说明，仅用于文案/调参对照 */
export const DIFFERENCE_TIER_DESC: Record<DifferenceTier, string> = {
  1: '部件有无 / 左右镜像（同风格、同粗细，约 1 处结构差异）',
  2: '局部元素位置或数量微调（同一图形只改一处细节）',
  3: '小角度旋转 / 数像素位移 / 轻微色阶（需逐格扫视）',
};
