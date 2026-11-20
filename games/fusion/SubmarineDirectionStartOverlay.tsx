import React from 'react';
import { FusionDirection } from './fusionMotion';

interface SubmarineDirectionStartOverlayProps {
    value: FusionDirection;
    onChange: (direction: FusionDirection) => void;
    onStart: () => void;
}

/**
 * 潜艇大战专用的开局方向遮罩。
 *
 * 说明：共用的 FusionDirectionStartOverlay 固定写着「开始叠猫猫」，
 * 且预览图是猫，直接拿来会误导玩家；共用文件只读，因此这里只新建本游戏
 * 自己的遮罩，方向和持久化语义仍复用 fusionMotion 的 FusionDirection /
 * useFusionDirection，游戏内切换仍使用共用 FusionDirectionToggle。
 */
const MiniSub: React.FC<{ color: string }> = ({ color }) => (
    <svg viewBox="0 0 56 30" className="h-8 w-11" aria-hidden="true">
        <ellipse cx="29" cy="18" rx="23" ry="8.5" fill={color} />
        <rect x="18" y="5" width="12" height="11" rx="5" fill={color} />
        <rect x="24" y="0" width="2.4" height="6" fill={color} />
        <circle cx="34" cy="18" r="2.2" fill="#FFFFFF" />
        <circle cx="41" cy="18" r="2.2" fill="#FFFFFF" />
        <path d="M52 18 L47 14.5 L47 21.5 Z" fill={color} />
    </svg>
);

const OPTIONS: Array<{
    id: FusionDirection;
    label: string;
    hint: string;
    leftColor: string;
    rightColor: string;
}> = [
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

export const SubmarineDirectionStartOverlay: React.FC<SubmarineDirectionStartOverlayProps> = ({
    value,
    onChange,
    onStart,
}) => {
    return (
        <div className="absolute inset-0 z-[19] flex items-center justify-center bg-[#8E165B]/45 px-4 backdrop-blur-[2px]">
            <div className="w-full max-w-md rounded-3xl bg-white/95 p-5 shadow-2xl">
                <h3 className="text-center text-lg font-bold text-slate-800">选择红蓝方位</h3>
                <p className="mt-1 text-center text-xs leading-relaxed text-slate-500">
                    战舰、潜艇、鱼雷、水雷都由红色版和蓝色版组成，融合时重叠部分显示为黑色。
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
                                <div className="flex flex-col items-center">
                                    <div className="flex items-center justify-center gap-1">
                                        <MiniSub color={option.leftColor} />
                                        <MiniSub color={option.rightColor} />
                                    </div>
                                    <div className="mt-1 flex items-center justify-center gap-8 text-[10px] font-bold text-slate-400">
                                        <span>左</span>
                                        <span>右</span>
                                    </div>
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
                    每关弹药有限，在弹药用完前击沉当关全部敌船即可过关。选「左红右蓝」时红色在左、蓝色在右；融合后红回左、蓝回右，开局后可随时在底部切换。
                </p>

                <button
                    type="button"
                    onClick={onStart}
                    className="mt-4 w-full rounded-full bg-pink-500 py-2.5 text-sm font-bold text-white shadow-md transition-colors hover:bg-pink-600"
                >
                    开始潜艇大战
                </button>
            </div>
        </div>
    );
};
