import type { CSSProperties } from 'react';

/**
 * 通用工具栏安全区（逻辑像素）
 *
 * GamePlayer 顶部控制栏与 BackgroundSettingsOverlay 的图层按钮属于所有游戏共用的 UI，
 * 游戏内 HUD / 按钮不得压在这些区域上。规则文档：docs/game-ui-safe-area.md
 */
export const GAME_UI_SAFE_AREA = {
    /** 顶部控制栏高度（p-4 + 按钮高度） */
    toolbarTop: 64,
    /** 右上角图层按钮占用高度：top-20(80) + 按钮约 48 */
    topRightHeight: 136,
    /** 右上角图层按钮占用宽度：right-4(16) + 按钮约 48 + 余量 */
    topRightWidth: 72,
    /** 屏幕边缘基础留白 */
    edge: 16,
} as const;

/** 游戏内 HUD 推荐位置：顶部控制栏下方左侧，避开右上角图层按钮 */
export const gameHudStyle = (): CSSProperties => ({
    top: GAME_UI_SAFE_AREA.toolbarTop + GAME_UI_SAFE_AREA.edge,
    left: GAME_UI_SAFE_AREA.edge,
});
