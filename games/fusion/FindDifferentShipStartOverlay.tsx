import React from 'react';
import { FusionDirection } from './fusionMotion';

/**
 * 找不同-飞船专用的「开局方向选择」遮罩。
 *
 * 通用 FusionDirectionStartOverlay 的标题 / 副标题可传参，但开始按钮文案被固定为
 * 「开始叠猫猫」，无法在本游戏复用，因此这里新建一个只属于本游戏的小组件：
 * - props 与通用版一致（value / onChange / onStart），便于后续抽象回通用组件；
 * - 选项文案与预览图形严格对应「左红右蓝 / 左蓝右红」，避免语义歧义。
 */

interface FindDifferentShipStartOverlayProps {
    value: FusionDirection;
    onChange: (direction: FusionDirection) => void;
    onStart: () => void;
}

interface DirectionOption {
    id: FusionDirection;
    label: string;
    hint: string;
    leftColor: string;
    rightColor: string;
}

const OPTIONS: DirectionOption[] = [
    {
        id: 'red-left',
        label: '左红右蓝',
        hint: '红色在左，蓝色在右',
        leftColor: '#FF2A2A',
        rightColor: '#2C6BFF',
    },
    {
        id: 'blue-left',
        label: '左蓝右红',
        hint: '蓝色在左，红色在右',
        leftColor: '#2C6BFF',
        rightColor: '#FF2A2A',
    },
];

/**
 * 小火箭预览：与游戏内飞船同一套线条造型（viewBox 36×44 取自精灵 360×440 的 1/10），
 * 只有线条、线内透明，用线条颜色直观展示左右归属。
 */
const MiniRocket: React.FC<{ color: string; label: string }> = ({ color, label }) => (
    <div className="flex flex-col items-center">
        <svg
            viewBox="0 0 36 44"
            className="h-10 w-9"
            aria-label={label}
            fill="none"
            stroke={color}
            strokeWidth={1.15}
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {/* 舱体 + 机头 */}
            <path d="M18 3.4 C20.7 5.1 23.3 9.5 23.76 15.2 L23.76 33.4 Q23.76 35.4 22.14 35.4 L13.86 35.4 Q12.24 35.4 12.24 33.4 L12.24 15.2 C12.7 9.5 15.3 5.1 18 3.4 Z" />
            {/* 左右尾翼 */}
            <path d="M12.42 22.9 C9 26.6 4.14 30.8 2.52 36.9 L7.2 35.4 C9.72 34.4 11.52 33.5 12.89 32.1 Z" />
            <path d="M23.58 22.9 C27 26.6 31.86 30.8 33.48 36.9 L28.8 35.4 C26.28 34.4 24.48 33.5 23.11 32.1 Z" />
            {/* 双推进器 + 尾焰 */}
            <path d="M13.39 35 L16.63 35 L17.06 39.6 L12.96 39.6 Z" strokeWidth={1.05} />
            <path d="M19.37 35 L22.61 35 L23.04 39.6 L18.94 39.6 Z" strokeWidth={1.05} />
            <path d="M13.68 39.8 Q13.39 41.8 15.01 42.8 Q16.63 41.8 16.34 39.8" strokeWidth={0.8} />
            <path d="M19.66 39.8 Q19.37 41.8 20.99 42.8 Q22.61 41.8 22.32 39.8" strokeWidth={0.8} />
            {/* 座舱盖 */}
            <ellipse cx="18" cy="13.3" rx="2.7" ry="2.2" strokeWidth={0.85} />
            {/* 三扇舷窗 */}
            <circle cx="14.76" cy="24.6" r="1.8" strokeWidth={0.85} />
            <circle cx="18" cy="24.6" r="1.8" strokeWidth={0.85} />
            <circle cx="21.24" cy="24.6" r="1.8" strokeWidth={0.85} />
            {/* 舱体接缝 / 机头中线 */}
            <path d="M12.67 18.7 H23.33 M12.6 21.6 H23.4 M18 6.2 V8.8" strokeWidth={0.6} />
            {/* 尾翼肋线 */}
            <path d="M5.58 35.2 L7.38 32.3 M9.18 34.5 L10.8 31.7" strokeWidth={0.6} />
            <path d="M30.42 35.2 L28.62 32.3 M26.82 34.5 L25.2 31.7" strokeWidth={0.6} />
        </svg>
        <span className="mt-1 text-[10px] text-slate-400">{label}</span>
    </div>
);

export const FindDifferentShipStartOverlay: React.FC<FindDifferentShipStartOverlayProps> = ({
    value,
    onChange,
    onStart,
}) => {
    return (
        <div className="absolute inset-0 z-[19] flex items-center justify-center bg-[#8E165B]/45 px-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-3xl bg-white/95 p-5 shadow-2xl">
                <h3 className="text-center text-lg font-bold text-slate-800">找不同 · 飞船</h3>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
                    多艘飞船会缓缓落下，其中只有一艘的细节不一样，找到它并点一下。
                    每艘飞船都有红色版和蓝色版，融合时重叠部分显示为黑色。
                </p>

                <div className="mt-4 grid grid-cols-2 gap-3">
                    {OPTIONS.map((option) => {
                        const active = value === option.id;
                        return (
                            <button
                                key={option.id}
                                type="button"
                                onClick={() => onChange(option.id)}
                                aria-pressed={active}
                                className={`rounded-2xl border-2 p-3 text-center transition-colors ${
                                    active
                                        ? 'border-pink-500 bg-pink-50'
                                        : 'border-slate-200 bg-white hover:border-pink-300'
                                }`}
                            >
                                <div className="flex items-start justify-center gap-1">
                                    <MiniRocket color={option.leftColor} label="左" />
                                    <MiniRocket color={option.rightColor} label="右" />
                                </div>
                                <div className="mt-2 text-sm font-bold text-slate-800">
                                    {option.label}
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                    {option.hint}
                                </div>
                            </button>
                        );
                    })}
                </div>

                <p className="mt-3 rounded-xl bg-slate-100 px-3 py-2 text-center text-[11px] leading-relaxed text-slate-500">
                    选「左红右蓝」时红色在左、蓝色在右；融合完成后红色回左侧、蓝色回右侧，反之亦然。
                </p>

                <button
                    type="button"
                    onClick={onStart}
                    className="mt-4 w-full rounded-full bg-pink-500 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-pink-600"
                >
                    开始找不同
                </button>
            </div>
        </div>
    );
};
