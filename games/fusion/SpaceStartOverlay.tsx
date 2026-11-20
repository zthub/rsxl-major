import React from 'react';
import { FusionDirection } from './fusionMotion';

interface SpaceStartOverlayProps {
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

/** 两颗小卫星，直观展示红色版 / 蓝色版各自的左右位置 */
const MiniSatellitePair: React.FC<{ leftColor: string; rightColor: string }> = ({
    leftColor,
    rightColor,
}) => (
    <div className="flex flex-col items-center">
        <div className="flex items-center justify-center gap-2">
            {[leftColor, rightColor].map((color, index) => (
                <svg key={index} viewBox="0 0 36 30" className="h-9 w-9" aria-hidden="true">
                    <rect x="13" y="10" width="10" height="10" rx="2.5" fill={color} />
                    <rect x="1.5" y="12" width="10" height="6" rx="1.5" fill={color} />
                    <rect x="24.5" y="12" width="10" height="6" rx="1.5" fill={color} />
                    <rect x="16.8" y="3" width="2.4" height="7" fill={color} />
                    <ellipse cx="18" cy="3.2" rx="5.2" ry="2.6" fill={color} />
                    <circle cx="18" cy="15" r="2" fill="#FFFFFF" opacity="0.85" />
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
 * 太空探密专用的开局方向选择遮罩。
 * 通用 FusionDirectionStartOverlay 的图标与按钮文案是叠猫猫专用的（共用文件只读），
 * 这里单独实现以保持语义准确：选「左红右蓝」就是红色在左。
 */
export const SpaceStartOverlay: React.FC<SpaceStartOverlayProps> = ({
    value,
    onChange,
    onStart,
}) => {
    return (
        <div className="absolute inset-0 z-[19] flex items-center justify-center bg-[#8E165B]/45 px-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-3xl bg-white/95 p-5 shadow-2xl">
                <h3 className="text-center text-lg font-bold text-slate-800">选择红蓝方位</h3>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
                    每个太空物体都由红色版和蓝色版组成，完全分开后再融合，重叠部分显示为黑色。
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
                                <MiniSatellitePair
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
                    开始太空探密
                </button>
            </div>
        </div>
    );
};
