
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { renderCommonBackground } from '../../utils/visualRendering';
import { ODD_ONE_LEVELS, ODD_ONE_TOTAL_LEVELS, type DifferenceTier, type OddOneLevelConfig } from './oddOneOutConfig';
import { ODD_ONE_ICON_FAMILIES, type IconVariant, type OddOneIconFamily } from './oddOneOutIcons';

interface LevelData {
    items: IconVariant[];
    targetIndex: number;
    family: OddOneIconFamily;
}

interface OddPosition {
    index: number;
    row: number;
    col: number;
    quadrant: number;
}

// 与渲染层一致：竖屏且横向关卡片更宽时转置为「少列多行」
const getDisplayCols = (cfg: OddOneLevelConfig, w: number, h: number) =>
    h >= w && cfg.cols > cfg.rows ? cfg.rows : cfg.cols;

const getQuadrant = (row: number, col: number, rows: number, cols: number) =>
    (row < rows / 2 ? 0 : 2) + (col < cols / 2 ? 0 : 1);

export const OddOneOutGame: React.FC<GameComponentProps> = ({ width, height, isPlaying, onScore }) => {
    // --- 关卡状态（roundIndex 会一直递增；配置索引在第 6 关后固定为大师档） ---
    const [roundIndex, setRoundIndex] = useState(0);
    const [levelData, setLevelData] = useState<LevelData | null>(null);
    const [timeLeft, setTimeLeft] = useState(ODD_ONE_LEVELS[0].timeLimitSec);
    const [wrongCount, setWrongCount] = useState(0);
    const [shakingIndex, setShakingIndex] = useState<number | null>(null);
    const [celebrating, setCelebrating] = useState(false);
    const [revealing, setRevealing] = useState(false);

    const configIndex = Math.min(roundIndex, ODD_ONE_TOTAL_LEVELS - 1);
    const config = ODD_ONE_LEVELS[configIndex];

    // 用 ref 保存关卡与忙状态，避免点击/计时闭包读到旧值
    const roundIndexRef = useRef(0);
    const wrongCountRef = useRef(0);
    const busyRef = useRef(false);
    const advanceTimerRef = useRef<number | null>(null);
    const shakeTimerRef = useRef<number | null>(null);

    // 图标组洗牌袋：每个差异层级独立抽签，整池抽完再洗牌复用；不新增图标资源
    const familyBagRef = useRef<Record<DifferenceTier, string[]>>({ 1: [], 2: [], 3: [] });
    // 上一轮异类所在格位：用于保证相邻两轮 odd 不在同一格/行/列/象限
    const lastOddRef = useRef<OddPosition | null>(null);

    const pickFamily = useCallback((tier: DifferenceTier): OddOneIconFamily => {
        const pool = ODD_ONE_ICON_FAMILIES.filter((f) => f.subtlety === tier);
        let bag = familyBagRef.current[tier];

        if (bag.length === 0) {
            // 池子用尽：直接复用已出现过的组重新洗牌，不追加新素材
            bag = pool.map((f) => f.id);
            for (let i = bag.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [bag[i], bag[j]] = [bag[j], bag[i]];
            }
            familyBagRef.current[tier] = bag;
        }

        // 允许相邻两轮复用同一组；画面差异由 odd 位置去重保证
        const id = bag.shift() as string;
        return pool.find((f) => f.id === id) ?? pool[0];
    }, []);

    // Canvas / 背景状态
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const requestRef = useRef<number>(0);
    const frameCountRef = useRef(0);
    const visualAcuity = localStorage.getItem('visualAcuity') || '0.2-0.4';

    const clearPendingTimers = useCallback(() => {
        if (advanceTimerRef.current !== null) {
            window.clearTimeout(advanceTimerRef.current);
            advanceTimerRef.current = null;
        }
        if (shakeTimerRef.current !== null) {
            window.clearTimeout(shakeTimerRef.current);
            shakeTimerRef.current = null;
        }
    }, []);

    // --- 背景动画循环 ---
    const animate = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        frameCountRef.current++;
        ctx.clearRect(0, 0, width, height);
        renderCommonBackground(ctx, width, height, frameCountRef.current, visualAcuity);

        requestRef.current = requestAnimationFrame(animate);
    }, [width, height, visualAcuity]);

    // 设置Canvas高DPI支持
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
        if (isPlaying) {
            requestRef.current = requestAnimationFrame(animate);
        }
        return () => {
            if (requestRef.current) cancelAnimationFrame(requestRef.current);
        };
    }, [isPlaying, animate]);

    // --- 关卡生成 ---
    const generateLevel = useCallback((round: number) => {
        clearPendingTimers();
        // 第 7 关起沿用第 6 关（大师档）参数，不再继续收紧
        const cfg = ODD_ONE_LEVELS[Math.min(round, ODD_ONE_TOTAL_LEVELS - 1)];
        const family = pickFamily(cfg.differenceTier);

        const totalItems = cfg.rows * cfg.cols;
        const displayCols = getDisplayCols(cfg, width, height);
        const displayRows = Math.ceil(totalItems / displayCols);
        const lastOdd = lastOddRef.current;

        // odd 位置去重：相邻两轮不再落在同一格；同时避开上一轮的行、列、象限
        // （整组图标共用一个洗牌袋复用，因此这里只管“位置/画面”不同）
        let candidates = Array.from({ length: totalItems }, (_, i) => i);
        if (lastOdd) {
            let deduped = candidates.filter((i) => {
                const row = Math.floor(i / displayCols);
                const col = i % displayCols;
                return i !== lastOdd.index
                    && row !== lastOdd.row
                    && col !== lastOdd.col
                    && getQuadrant(row, col, displayRows, displayCols) !== lastOdd.quadrant;
            });
            if (deduped.length === 0) {
                deduped = candidates.filter((i) => i !== lastOdd.index);
            }
            candidates = deduped.length > 0 ? deduped : candidates;
        }

        const targetIndex = candidates[Math.floor(Math.random() * candidates.length)];
        const targetRow = Math.floor(targetIndex / displayCols);
        const targetCol = targetIndex % displayCols;
        lastOddRef.current = {
            index: targetIndex,
            row: targetRow,
            col: targetCol,
            quadrant: getQuadrant(targetRow, targetCol, displayRows, displayCols),
        };

        const swap = Math.random() > 0.5;
        const commonVariant: IconVariant = swap ? 'odd' : 'common';
        const oddVariant: IconVariant = swap ? 'common' : 'odd';

        const items = new Array<IconVariant>(totalItems).fill(commonVariant);
        items[targetIndex] = oddVariant;

        roundIndexRef.current = round;
        wrongCountRef.current = 0;
        busyRef.current = false;

        setRoundIndex(round);
        setLevelData({ items, targetIndex, family });
        setTimeLeft(cfg.timeLimitSec);
        setWrongCount(0);
        setCelebrating(false);
        setRevealing(false);
        setShakingIndex(null);
    }, [clearPendingTimers, pickFamily, width, height]);

    const advanceLevel = useCallback((fromRound: number) => {
        // 不再结算：到顶后无限续关，参数由 generateLevel 固定为大师档
        generateLevel(fromRound + 1);
    }, [generateLevel]);

    // 开局（暂停后继续不会重置当前关）
    useEffect(() => {
        if (isPlaying && !levelData) {
            generateLevel(0);
        }
    }, [isPlaying, levelData, generateLevel]);

    // 卸载清理
    useEffect(() => clearPendingTimers, [clearPendingTimers]);

    // --- 单关倒计时 ---
    useEffect(() => {
        if (!isPlaying || !levelData) return;
        const id = window.setInterval(() => {
            if (busyRef.current) return;
            setTimeLeft((prev) => (prev <= 1 ? 0 : prev - 1));
        }, 1000);
        return () => window.clearInterval(id);
    }, [isPlaying, levelData]);

    // 超时/容错用尽：亮出答案停顿一下，再进入下一关（不中断游戏）
    const revealAndAdvance = useCallback(() => {
        if (!levelData || busyRef.current) return;
        busyRef.current = true;
        setRevealing(true);
        const fromRound = roundIndexRef.current;
        advanceTimerRef.current = window.setTimeout(() => {
            advanceTimerRef.current = null;
            advanceLevel(fromRound);
        }, 1400);
    }, [levelData, advanceLevel]);

    useEffect(() => {
        if (levelData && timeLeft === 0 && !busyRef.current) {
            revealAndAdvance();
        }
    }, [timeLeft, levelData, revealAndAdvance]);

    // --- 点击判定 ---
    const handleItemClick = (index: number) => {
        if (!isPlaying || !levelData || busyRef.current) return;
        const cfg = config;

        if (index === levelData.targetIndex) {
            busyRef.current = true;
            playSound('correct');
            setCelebrating(true);
            onScore(cfg.scoreReward);
            const fromRound = roundIndexRef.current;
            advanceTimerRef.current = window.setTimeout(() => {
                advanceTimerRef.current = null;
                advanceLevel(fromRound);
            }, 900);
        } else {
            playSound('wrong');
            setShakingIndex(index);
            onScore(-cfg.wrongPenalty);
            if (shakeTimerRef.current !== null) window.clearTimeout(shakeTimerRef.current);
            shakeTimerRef.current = window.setTimeout(() => {
                shakeTimerRef.current = null;
                setShakingIndex(null);
            }, 500);

            const nextWrong = wrongCountRef.current + 1;
            wrongCountRef.current = nextWrong;
            setWrongCount(nextWrong);
            if (nextWrong >= cfg.wrongLimit) {
                revealAndAdvance();
            }
        }
    };

    // --- 自适应布局 ---
    const isMobile = width < 480;
    const gap = isMobile ? 6 : 10;
    const horizontalPadding = isMobile ? 12 : 24;
    const topReserve = isMobile ? 104 : 92; // 顶栏 + HUD
    const bottomReserve = 20;

    // 竖屏时把较宽的关卡片转置为「少列多行」，给移动端争取更大的点击格
    const totalItems = config.rows * config.cols;
    const displayCols = getDisplayCols(config, width, height);
    const displayRows = Math.ceil(totalItems / displayCols);

    const availableW = width - horizontalPadding * 2;
    const availableH = height - topReserve - bottomReserve;
    const byWidth = (availableW - gap * (displayCols - 1)) / displayCols;
    const byHeight = (availableH - gap * (displayRows - 1)) / displayRows;
    const cellSize = Math.max(26, Math.floor(Math.min(byWidth, byHeight, isMobile ? 64 : 90)));
    const iconSize = Math.max(22, Math.floor(cellSize * 0.84));

    const timerRatio = timeLeft / config.timeLimitSec;
    const timerColor = timerRatio <= 0.25 ? 'text-red-300' : timerRatio <= 0.5 ? 'text-amber-200' : 'text-white';

    return (
        <div className="relative w-full h-full overflow-hidden select-none">
            {/* 背景层 Canvas */}
            <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none z-0" />

            {/* 游戏层 */}
            <div
                className="absolute inset-0 z-10 flex flex-col items-center justify-center"
                style={{ paddingTop: topReserve, paddingBottom: bottomReserve }}
            >
                {/* 关卡 HUD */}
                <div className={`mb-3 flex flex-wrap items-center justify-center rounded-full bg-slate-900/65 backdrop-blur-sm shadow-lg ${isMobile ? 'gap-x-2.5 px-3 py-1.5' : 'gap-x-4 px-5 py-2'}`}>
                    <span className="text-white font-bold text-xs md:text-sm">
                        {roundIndex >= ODD_ONE_TOTAL_LEVELS
                            ? `大师 · 第 ${roundIndex + 1} 轮`
                            : `第 ${roundIndex + 1}/${ODD_ONE_TOTAL_LEVELS} 关 · ${config.label}`}
                    </span>
                    <span className="text-white/75 text-[11px] md:text-xs">{config.rows * config.cols} 个图案</span>
                    <span className={`font-bold text-xs md:text-sm ${timerColor}`}>剩余 {timeLeft}s</span>
                    <span className="text-white/75 text-[11px] md:text-xs">失误 {wrongCount}/{config.wrongLimit}</span>
                </div>

                {/* 网格 */}
                {levelData && (
                    <div
                        className="transition-all duration-300"
                        style={{
                            display: 'grid',
                            gridTemplateColumns: `repeat(${displayCols}, ${cellSize}px)`,
                            gridAutoRows: `${cellSize}px`,
                            gap: `${gap}px`,
                        }}
                    >
                        {levelData.items.map((variant, index) => {
                            const isTarget = index === levelData.targetIndex;
                            const isCelebrating = celebrating && isTarget;
                            const isRevealed = revealing && isTarget;
                            return (
                                <button
                                    key={index}
                                    aria-label={`图案 ${index + 1}`}
                                    onClick={() => handleItemClick(index)}
                                    className={`
                                        flex items-center justify-center rounded-xl border transition-all duration-200
                                        ${shakingIndex === index ? 'animate-shake bg-red-400/80 ring-2 ring-red-400 border-red-200/60' : ''}
                                        ${isCelebrating ? 'scale-125 bg-emerald-300/85 ring-4 ring-emerald-400 rotate-12 z-20 shadow-2xl border-emerald-200/70' : ''}
                                        ${isRevealed ? 'scale-110 bg-amber-200/85 ring-4 ring-amber-400 z-20 shadow-xl border-amber-200/70' : ''}
                                        ${!isCelebrating && !isRevealed && shakingIndex !== index ? 'bg-white/75 border-white/70 hover:scale-105 active:scale-95' : ''}
                                    `}
                                    style={{ width: `${cellSize}px`, height: `${cellSize}px` }}
                                >
                                    <svg
                                        viewBox="0 0 100 100"
                                        width={iconSize}
                                        height={iconSize}
                                        aria-hidden="true"
                                        style={{ display: 'block' }}
                                    >
                                        {levelData.family.render(variant)}
                                    </svg>
                                </button>
                            );
                        })}
                    </div>
                )}

                {/* 过关/跳过提示 */}
                {(celebrating || revealing) && (
                    <div className={`mt-3 rounded-full px-4 py-1.5 text-xs md:text-sm font-bold shadow-lg ${revealing ? 'bg-amber-300/90 text-amber-950' : 'bg-emerald-300/90 text-emerald-950'}`}>
                        {revealing
                            ? (roundIndex + 1 >= ODD_ONE_TOTAL_LEVELS ? '本轮已结束，正在进入下一轮…' : '本关已结束，正在进入下一关…')
                            : (roundIndex + 1 >= ODD_ONE_TOTAL_LEVELS ? '找到了！继续深入…' : '找到了！进入下一关…')}
                    </div>
                )}
            </div>

            <style>{`
                @keyframes shake {
                    0%, 100% { transform: translateX(0); }
                    25% { transform: translateX(-6px) rotate(-5deg); }
                    75% { transform: translateX(6px) rotate(5deg); }
                }
                .animate-shake {
                    animation: shake 0.4s cubic-bezier(.36,.07,.19,.97) both;
                }
            `}</style>
        </div>
    );
};
