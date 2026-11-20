/**
 * 融合视通用红蓝相对运动模块
 *
 * 所有融合视游戏都可以复用这一套运动：
 * - 每个元素由红色版本与蓝色版本组成，两者沿水平方向做相对运动。
 * - spread = 0 时两版完全重合；spread = 1 时达到配置的最大分离距离。
 * - reverseAt 控制“分开到什么程度就开始往回融合”：
 *   - 叠猫猫 / 空投物资等：reverseAt < 1，不用全部分开就开始融合。
 *   - 太空探密 / 小猫融合等：reverseAt = 1，完全分开后才融合。
 *
 * 该文件只负责运动学，不依赖 React 或具体游戏。
 */

export type FusionDirection = 'red-left' | 'blue-left';

export const FUSION_DIRECTION_STORAGE_KEY = 'fusion_direction';

export interface FusionMotionConfig {
    /** 一个完整“分开 → 融合”循环的时长（毫秒） */
    cycleMs: number;
    /** 最大分离距离占元素宽度的比例（两个版本中心线的总距离） */
    maxOffsetRatio: number;
    /** 向外阶段折返点，0~1；1 表示完全分开后才开始融合 */
    reverseAt: number;
    /** 完全融合后的停留时长（毫秒） */
    holdFusedMs: number;
    /** 达到最大分离后的停留时长（毫秒） */
    holdSpreadMs: number;
    /** 红蓝各自的方位 */
    direction: FusionDirection;
}

export const DEFAULT_FUSION_CONFIG: FusionMotionConfig = {
    cycleMs: 3400,
    maxOffsetRatio: 0.13,
    reverseAt: 1,
    holdFusedMs: 180,
    holdSpreadMs: 0,
    direction: 'red-left',
};

export type FusionPhase = 'spreading' | 'spread-hold' | 'fusing' | 'fused-hold';

export interface FusionFrame {
    /** 0 = 完全融合，1 = 达到配置的最大分离距离 */
    spread: number;
    /** 当前阶段 */
    phase: FusionPhase;
    /** 当前循环内的进度 0~1 */
    cycleProgress: number;
    /** 是否处于完全融合状态 */
    fused: boolean;
    /** 本帧是否刚刚完成融合（用于计分 / 特效） */
    justFused: boolean;
    /** 本帧是否完成了一个完整循环 */
    cycleCompleted: boolean;
    /** 已完成循环次数 */
    cycles: number;
}

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
const easeInOutSine = (p: number) => -(Math.cos(Math.PI * clamp(p, 0, 1)) - 1) / 2;

/** 给渲染层使用的红蓝水平偏移（相对元素中心，单位 px） */
export function getFusionPairOffsets(
    frame: FusionFrame,
    elementWidth: number,
    config: Pick<FusionMotionConfig, 'maxOffsetRatio' | 'direction'>
): { red: number; blue: number } {
    const separation = elementWidth * config.maxOffsetRatio * frame.spread;
    const half = separation / 2;
    return config.direction === 'red-left'
        ? { red: -half, blue: half }
        : { red: half, blue: -half };
}

export class FusionMotion {
    config: FusionMotionConfig;
    private elapsedMs = 0;
    private running = true;
    private lastFrame: FusionFrame;

    constructor(config: Partial<FusionMotionConfig> = {}, phaseOffsetMs = 0) {
        this.config = { ...DEFAULT_FUSION_CONFIG, ...config };
        this.elapsedMs = Math.max(0, phaseOffsetMs);
        this.lastFrame = this.sample(false, false);
    }

    reset(phaseOffsetMs = 0): void {
        this.elapsedMs = Math.max(0, phaseOffsetMs);
        this.lastFrame = this.sample(false, false);
    }

    play(): void {
        this.running = true;
    }

    pause(): void {
        this.running = false;
    }

    get isRunning(): boolean {
        return this.running;
    }

    /** 供游戏切换难度 / 设置时使用 */
    setDirection(direction: FusionDirection): void {
        this.config.direction = direction;
        this.lastFrame = this.sample(false, false);
    }

    setCycleMs(cycleMs: number): void {
        this.config.cycleMs = Math.max(400, cycleMs);
    }

    update(dtMs: number): FusionFrame {
        const dt = clamp(dtMs, 0, 100);
        if (this.running) {
            const beforeCycle = Math.floor(this.elapsedMs / Math.max(1, this.config.cycleMs));
            this.elapsedMs += dt;
            const afterCycle = Math.floor(this.elapsedMs / Math.max(1, this.config.cycleMs));
            const prevPhase = this.lastFrame.phase;
            const frame = this.sample(true, afterCycle !== beforeCycle);
            frame.justFused = frame.phase === 'fused-hold' && prevPhase !== 'fused-hold';
            frame.cycles = afterCycle;
            this.lastFrame = frame;
            return frame;
        }
        return this.lastFrame;
    }

    get frame(): FusionFrame {
        return this.lastFrame;
    }

    private sample(justFused: boolean, cycleCompleted: boolean): FusionFrame {
        const cfg = this.config;
        const cycleMs = Math.max(400, cfg.cycleMs);
        const holdFused = Math.max(0, cfg.holdFusedMs);
        const holdSpread = Math.max(0, cfg.holdSpreadMs);
        const activeMs = Math.max(100, cycleMs - holdFused - holdSpread);
        const half = activeMs / 2;
        const peakSpread = clamp(cfg.reverseAt, 0.05, 1);
        const cycleIndex = Math.floor(this.elapsedMs / cycleMs);
        const t = this.elapsedMs % cycleMs;

        let spread = 0;
        let phase: FusionPhase = 'fused-hold';

        if (t < half) {
            // 第一阶段：从完全融合向外分开
            spread = peakSpread * easeInOutSine(t / half);
            phase = 'spreading';
        } else if (t < half + holdSpread) {
            // 最大分离停留
            spread = peakSpread;
            phase = 'spread-hold';
        } else if (t < half + holdSpread + half) {
            // 第二阶段：从最大分离回到完全融合
            const p = (t - half - holdSpread) / half;
            spread = peakSpread * (1 - easeInOutSine(p));
            phase = 'fusing';
        } else {
            // 完全融合停留
            spread = 0;
            phase = 'fused-hold';
        }

        return {
            spread: clamp(spread, 0, 1),
            phase,
            cycleProgress: t / cycleMs,
            fused: spread <= 0.0001,
            justFused,
            cycleCompleted,
            cycles: cycleIndex,
        };
    }
}
