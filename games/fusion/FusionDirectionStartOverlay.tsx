import React from 'react';
import { FusionDirection } from './fusionMotion';

interface FusionDirectionStartOverlayProps {
    value: FusionDirection;
    onChange: (direction: FusionDirection) => void;
    onStart: () => void;
    title?: string;
    subtitle?: string;
    /** 开始按钮文案；缺省沿用叠猫猫的文案，其他游戏传入自己的即可 */
    startLabel?: string;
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

/** 两只小圆猫，用来直观展示红 / 蓝各自的左右位置 */
const MiniCatPair: React.FC<{ leftColor: string; rightColor: string }> = ({
    leftColor,
    rightColor,
}) => (
    <div className="flex flex-col items-center">
        <div className="flex items-center justify-center gap-1">
            {[leftColor, rightColor].map((color, index) => (
                <svg
                    key={index}
                    viewBox="0 0 30 28"
                    className="h-8 w-8"
                    aria-hidden="true"
                >
                    <circle cx="15" cy="16" r="10.5" fill={color} />
                    <path d="M5.5 10 L6.5 1.5 L13 8 Z" fill={color} />
                    <path d="M24.5 10 L23.5 1.5 L17 8 Z" fill={color} />
                    <circle cx="11.2" cy="15" r="2.1" fill="#FFFFFF" />
                    <circle cx="18.8" cy="15" r="2.1" fill="#FFFFFF" />
                </svg>
            ))}
        </div>
        <div className="mt-1 flex items-center justify-center gap-4 text-[10px] font-bold text-slate-400">
            <span>左</span>
            <span>右</span>
        </div>
    </div>
);

/**
 * 融合视通用「开局方向选择」遮罩。
 * 后续 6 个游戏传入各自的标题与玩法说明即可复用。
 */
export const FusionDirectionStartOverlay: React.FC<FusionDirectionStartOverlayProps> = ({
    value,
    onChange,
    onStart,
    title = '选择红蓝方位',
    subtitle = '每只小猫都由红色版和蓝色版组成，融合时重叠部分显示为黑色。',
    startLabel = '开始叠猫猫',
}) => {
    return (
        <div className="absolute inset-0 z-[19] flex items-center justify-center bg-[#8E165B]/45 px-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-3xl bg-white/95 p-5 shadow-2xl">
                <h3 className="text-center text-lg font-bold text-slate-800">{title}</h3>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
                    {subtitle}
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
                                <MiniCatPair
                                    leftColor={option.leftColor}
                                    rightColor={option.rightColor}
                                />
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
                    选「左蓝右红」时：蓝色在左、红色在右；融合后红色回右侧、蓝色回左侧，反之亦然。
                </p>

                <button
                    type="button"
                    onClick={onStart}
                    className="mt-4 w-full rounded-full bg-pink-500 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-pink-600"
                >
                    {startLabel}
                </button>
            </div>
        </div>
    );
};
