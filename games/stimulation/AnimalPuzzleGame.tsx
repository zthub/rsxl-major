import React, { useRef, useEffect, useCallback, useState } from 'react';
import { GameComponentProps } from '../../types';
import { renderCommonBackground } from '../../utils/visualRendering';
import { playSound } from '../../utils/gameUtils';
import { ANIMAL_LEVELS, AnimalPuzzlePartDef } from './animalPuzzleLevels';

// --- 类型定义 ---
interface PuzzlePart extends AnimalPuzzlePartDef {
    currentX: number; // 屏幕绝对坐标
    currentY: number;
    homeX: number;    // 侧边托盘中的固定位置（错误放置后归位）
    homeY: number;
    isLocked: boolean;
    isDragging: boolean;
}

// 侧边托盘中零件的显示比例（窄屏放大，避免眼睛/鼻子等小零件看不清）
const TRAY_SCALE_DESKTOP = 0.52;
const TRAY_SCALE_NARROW = 0.72;

// 图案坐标以“单位”绘制，这里统一用画布变换做整体缩放
const drawScaled = (
    ctx: CanvasRenderingContext2D,
    drawFn: AnimalPuzzlePartDef['draw'],
    screenX: number,
    screenY: number,
    scale: number,
    localX = 0,
    localY = 0,
) => {
    ctx.save();
    ctx.translate(screenX, screenY);
    ctx.scale(scale, scale);
    drawFn(ctx, localX, localY, 1);
    ctx.restore();
};

export const AnimalPuzzleGame: React.FC<GameComponentProps> = ({ width, height, isPlaying, onScore }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const requestRef = useRef<number>(0);
    const frameCountRef = useRef(0);
    const visualAcuity = localStorage.getItem('visualAcuity') || '0.2-0.4';

    const [currentLevelIdx, setCurrentLevelIdx] = useState(0);
    const partsRef = useRef<PuzzlePart[]>([]);
    const [completed, setCompleted] = useState(false);
    const initializedRef = useRef(false); // Track if game has been initialized

    // 布局参数：手机端缩窄侧栏，给主舞台留出足够空间
    const isNarrow = width < 640;
    const sidebarWidth = isNarrow ? Math.max(140, width * 0.36) : Math.max(280, width * 0.34);
    const trayScale = isNarrow ? TRAY_SCALE_NARROW : TRAY_SCALE_DESKTOP;
    const mainWidth = width - sidebarWidth;
    const animalScale = Math.min(mainWidth * 0.82, height * 0.62) / 210;
    const animalX = mainWidth / 2;
    const animalY = height / 2;

    // 参考图与零件托盘
    const refSize = Math.min(sidebarWidth * 0.42, height * 0.16);
    const refY = Math.max(refSize + (isNarrow ? 140 : 92), height * (isNarrow ? 0.23 : 0.16));
    const refScale = Math.min(animalScale * 0.5, refSize / 130);
    const trayTop = refY + refSize + 34;

    const initLevel = useCallback(() => {
        const level = ANIMAL_LEVELS[currentLevelIdx];
        const cols = sidebarWidth >= 300 ? 2 : 1;
        const rows = Math.max(1, Math.ceil(level.parts.length / cols));
        const cellW = sidebarWidth / cols;
        const cellH = Math.max(52, (height - trayTop - 16) / rows);

        partsRef.current = level.parts.map((p, i) => {
            const x = mainWidth + ((i % cols) + 0.5) * cellW;
            const y = trayTop + (Math.floor(i / cols) + 0.5) * cellH;
            return {
                ...p,
                currentX: x,
                currentY: y,
                homeX: x,
                homeY: y,
                isLocked: false,
                isDragging: false,
            };
        });
        setCompleted(false);
    }, [currentLevelIdx, height, mainWidth, sidebarWidth, trayTop]);

    // Init - 首次启动或关卡切换时初始化
    useEffect(() => {
        if (isPlaying) {
            if (!initializedRef.current) {
                initializedRef.current = true;
            }
            initLevel();
        }
    }, [isPlaying, currentLevelIdx, initLevel]);

    const handleLevelComplete = () => {
        setCompleted(true);
        playSound('correct');
        onScore(100);
        setTimeout(() => {
            setCompleted(false); // 重置 completed 状态，关闭遮罩
            setCurrentLevelIdx(prev => (prev + 1) % ANIMAL_LEVELS.length);
            // initLevel 会在 useEffect 中自动调用（因为 currentLevelIdx 变化）
        }, 1500);
    };

    const handlePointerDown = (e: React.PointerEvent) => {
        if (!isPlaying || completed) return;
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        // 检查点击了哪个部件 (反向遍历，优先点上面的)
        for (let i = partsRef.current.length - 1; i >= 0; i--) {
            const p = partsRef.current[i];
            if (p.isLocked) continue;

            const drawScale = p.isDragging ? animalScale : animalScale * trayScale;
            const halfW = Math.max(26, p.width * drawScale / 2);
            const halfH = Math.max(26, p.height * drawScale / 2);
            if (Math.abs(x - p.currentX) <= halfW && Math.abs(y - p.currentY) <= halfH) {
                p.isDragging = true;
                const part = partsRef.current.splice(i, 1)[0];
                partsRef.current.push(part);
                return;
            }
        }
    };

    const handlePointerMove = (e: React.PointerEvent) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return;
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;

        partsRef.current.forEach(p => {
            if (p.isDragging) {
                p.currentX = x;
                p.currentY = y;
            }
        });
    };

    const handlePointerUp = () => {
        let anyChange = false;
        let allLocked = true;
        const snapDistance = Math.max(56, 34 * animalScale);

        partsRef.current.forEach(p => {
            if (p.isDragging) {
                p.isDragging = false;

                // 检查吸附
                const targetScreenX = animalX + p.targetX * animalScale;
                const targetScreenY = animalY + p.targetY * animalScale;
                const dist = Math.hypot(p.currentX - targetScreenX, p.currentY - targetScreenY);

                if (dist < snapDistance) {
                    p.currentX = targetScreenX;
                    p.currentY = targetScreenY;
                    p.isLocked = true;
                    playSound('shoot');
                    anyChange = true;
                } else {
                    // 弹回托盘中的固定位置（不会与其它零件重叠）
                    p.currentX = p.homeX;
                    p.currentY = p.homeY;
                    playSound('wrong');
                }
            }
            if (!p.isLocked) allLocked = false;
        });

        if (anyChange && allLocked && !completed) {
            handleLevelComplete();
        }
    };

    const animate = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        frameCountRef.current++;
        const level = ANIMAL_LEVELS[currentLevelIdx];

        // 1. 全屏视觉刺激背景 (不再裁剪)
        renderCommonBackground(ctx, width, height, frameCountRef.current, visualAcuity);

        // 2. 侧边栏背景 (极通透的磨砂玻璃效果)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)'; // 20% 透明度白色
        ctx.fillRect(mainWidth, 0, sidebarWidth, height);
        // 侧边栏分割线
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(mainWidth, 0); ctx.lineTo(mainWidth, height); ctx.stroke();

        // 3. 绘制参考图 (右侧顶部)
        const refX = mainWidth + sidebarWidth / 2;

        // 参考图底座 (半透明白底，防止背景干扰)
        ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
        ctx.beginPath();
        ctx.roundRect(refX - refSize, refY - refSize, refSize * 2, refSize * 2, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'; ctx.lineWidth = 2; ctx.stroke();

        ctx.save();
        // 绘制完整参考图
        drawScaled(ctx, level.drawBase, refX, refY, refScale);
        level.parts.forEach(p => drawScaled(ctx, p.draw, refX, refY, refScale, p.targetX, p.targetY));
        ctx.restore();

        ctx.fillStyle = '#fff'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center';
        ctx.shadowColor = 'black'; ctx.shadowBlur = 4;
        ctx.fillText('目标', refX, refY + refSize + 20);
        ctx.shadowBlur = 0;

        // 4. 绘制左侧主操作区的动物 (缺损状态)
        // 为了让动物在复杂背景上更清晰，加一个淡淡的光晕
        ctx.save();
        ctx.shadowColor = 'rgba(255, 255, 255, 0.8)'; ctx.shadowBlur = 40;
        drawScaled(ctx, level.drawBase, animalX, animalY, animalScale);
        ctx.restore();

        // 缺损部位提示：默认完全不显示（底板只呈现底图应有的部分）。
        // 只有当某个零件正被拖动、且已靠近它在底板上的目标位置时，才显示该位置的半透明影子用于对准。
        const hintDistance = Math.max(96, 104 * animalScale);
        partsRef.current.forEach(p => {
            if (p.isLocked || !p.isDragging) return;
            const targetScreenX = animalX + p.targetX * animalScale;
            const targetScreenY = animalY + p.targetY * animalScale;
            if (Math.hypot(p.currentX - targetScreenX, p.currentY - targetScreenY) > hintDistance) return;
            ctx.save();
            ctx.globalAlpha = 0.3;
            drawScaled(ctx, p.draw, animalX, animalY, animalScale, p.targetX, p.targetY);
            ctx.restore();
        });

        // 5. 绘制拼图部件
        partsRef.current.forEach(p => {
            ctx.save();
            // 阴影和高亮，增加立体感，防背景吞没
            if (p.isDragging) {
                ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 15;
                ctx.translate(0, -5); // 拿起效果
            } else {
                ctx.shadowColor = 'rgba(0,0,0,0.3)'; ctx.shadowBlur = 10;
            }

            // 锁定后按完整尺寸入位；托盘/拖动中使用对应尺寸
            const drawScale = p.isLocked ? animalScale : (p.isDragging ? animalScale : animalScale * trayScale);
            drawScaled(ctx, p.draw, p.currentX, p.currentY, drawScale);

            ctx.restore();
        });

        // 6. 成功动画
        if (completed) {
            ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
            ctx.fillRect(0, 0, width, height);

            ctx.fillStyle = '#fff';
            ctx.font = 'bold 64px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('🌟 太棒了! 🌟', width / 2, height / 2);

            ctx.font = '24px sans-serif';
            ctx.fillStyle = '#e2e8f0';
            ctx.fillText('准备迎接下一个动物朋友...', width / 2, height / 2 + 60);
        }

        requestRef.current = requestAnimationFrame(animate);
    }, [width, height, visualAcuity, currentLevelIdx, completed, mainWidth, sidebarWidth, trayScale, animalX, animalY, animalScale, refSize, refY, refScale]);

    // 设置Canvas高DPI支持
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const dpr = window.devicePixelRatio || 1;

        // 设置实际分辨率（物理像素）
        canvas.width = width * dpr;
        canvas.height = height * dpr;

        // 设置CSS显示尺寸（逻辑像素）
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;

        // 缩放上下文以匹配设备像素比
        const ctx = canvas.getContext('2d');
        if (ctx) {
            ctx.setTransform(1, 0, 0, 1, 0, 0); // 重置变换
            ctx.scale(dpr, dpr);
        }
    }, [width, height]);

    useEffect(() => {
        if (isPlaying) requestRef.current = requestAnimationFrame(animate);
        return () => { if (requestRef.current) cancelAnimationFrame(requestRef.current); };
    }, [isPlaying, animate]);

    return (
        <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerLeave={handlePointerUp}
            className="block touch-none cursor-move"
        />
    );
};
