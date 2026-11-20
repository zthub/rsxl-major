import React from 'react';
import { FusionDirection } from '../fusionMotion';

interface AirdropDirectionOverlayProps {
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

/** 迷你空投包图标：伞衣 + 伞绳 + 物资箱，直观展示红 / 蓝各自的左右位置 */
const MiniAirdrop: React.FC<{ color: string }> = ({ color }) => (
    <svg viewBox="0 0 34 34" className="h-9 w-9" aria-hidden="true">
        <path
            d="M2.5 12 Q2.5 2.5 17 2.5 Q31.5 2.5 31.5 12 Q25 15.5 17 12 Q9 15.5 2.5 12 Z"
            fill={color}
        />
        <line x1="7.5" y1="13" x2="13.5" y2="19.5" stroke={color} strokeWidth="1.6" />
        <line x1="26.5" y1="13" x2="20.5" y2="19.5" stroke={color} strokeWidth="1.6" />
        <rect x="13" y="19.5" width="8" height="11" rx="1.4" fill={color} />
        <rect x="11.5" y="18.3" width="11" height="3" rx="1" fill={color} />
        <rect x="16.2" y="20" width="1.8" height="10.5" fill="#FFFFFF" opacity="0.45" />
        <rect x="13" y="24.2" width="8" height="1.8" fill="#FFFFFF" opacity="0.45" />
    </svg>
);

/**
 * 空投物资的方向选择遮罩。
 * 与通用遮罩保持同一交互，但按钮文案与图标属于本游戏，避免复用共用组件里
 * 写死的「开始叠猫猫」文案造成语义错误。
 */
export const AirdropDirectionOverlay: React.FC<AirdropDirectionOverlayProps> = ({
    value,
    onChange,
    onStart,
}) => {
    return (
        <div className="absolute inset-0 z-[19] flex items-center justify-center bg-[#8E165B]/45 px-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-3xl bg-white/95 p-5 shadow-2xl">
                <h3 className="text-center text-lg font-bold text-slate-800">选择红蓝方位</h3>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
                    运输机与空投包都由红色版和蓝色版组成，融合时重叠部分显示为黑色。
                    先选好红蓝方位，再开始空投。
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
                                <div className="flex items-center justify-center gap-1">
                                    <MiniAirdrop color={option.leftColor} />
                                    <MiniAirdrop color={option.rightColor} />
                                </div>
                                <div className="mt-2 flex items-center justify-center gap-4 text-[10px] font-bold text-slate-400">
                                    <span>左</span>
                                    <span>右</span>
                                </div>
                                <div className="mt-1 text-sm font-bold text-slate-800">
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
                    开始空投
                </button>
            </div>
        </div>
    );
};
