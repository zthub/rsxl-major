import React, { useCallback, useState } from 'react';
import {
    FUSION_DIRECTION_STORAGE_KEY,
    FusionDirection,
} from './fusionMotion';

const readStoredDirection = (): FusionDirection => {
    try {
        return localStorage.getItem(FUSION_DIRECTION_STORAGE_KEY) === 'blue-left'
            ? 'blue-left'
            : 'red-left';
    } catch {
        return 'red-left';
    }
};

/** 所有融合视游戏共用的红蓝方位设置（持久化到 localStorage） */
export const useFusionDirection = () => {
    const [direction, setDirection] = useState<FusionDirection>(readStoredDirection);

    const changeDirection = useCallback((next: FusionDirection) => {
        setDirection(next);
        try {
            localStorage.setItem(FUSION_DIRECTION_STORAGE_KEY, next);
        } catch {
            // localStorage 不可用时仅影响持久化，不影响本局游戏
        }
    }, []);

    return [direction, changeDirection] as const;
};

interface FusionDirectionToggleProps {
    value: FusionDirection;
    onChange: (direction: FusionDirection) => void;
}

/** 红蓝方位切换按钮，后续 6 个融合视游戏可直接复用 */
export const FusionDirectionToggle: React.FC<FusionDirectionToggleProps> = ({ value, onChange }) => {
    return (
        <div className="flex items-center gap-1 rounded-full bg-black/40 px-2 py-1 text-[11px] text-white/80 backdrop-blur-sm">
            <span className="px-1">红蓝</span>
            <button
                type="button"
                onClick={() => onChange('red-left')}
                className={`rounded-full px-2 py-0.5 font-bold transition-colors ${
                    value === 'red-left'
                        ? 'bg-red-500 text-white'
                        : 'bg-white/15 text-white/70 hover:bg-white/25'
                }`}
                aria-pressed={value === 'red-left'}
                title="红色在左、蓝色在右"
            >
                红左
            </button>
            <button
                type="button"
                onClick={() => onChange('blue-left')}
                className={`rounded-full px-2 py-0.5 font-bold transition-colors ${
                    value === 'blue-left'
                        ? 'bg-blue-500 text-white'
                        : 'bg-white/15 text-white/70 hover:bg-white/25'
                }`}
                aria-pressed={value === 'blue-left'}
                title="蓝色在左、红色在右"
            >
                蓝左
            </button>
        </div>
    );
};
