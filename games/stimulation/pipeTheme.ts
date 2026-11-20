// 接水管（g1-24）专用主题常量
// 仅本游戏使用，不修改共享的 visualRendering.ts，避免影响其他游戏。
// 换肤入口：改这里的配色 / 背景模式即可全局生效。

export type PipeState = 'idle' | 'connected' | 'path';

export const PIPE_THEME = {
  // 默认沿用视觉刺激模块共用的闪烁刺激背景；'garden' 仅作为可选皮肤保留
  backgroundMode: 'stimulation' as 'garden' | 'stimulation',

  font: '"PingFang SC", "Microsoft YaHei", system-ui, -apple-system, sans-serif',

  // 背景：清晨花园 / 水景，整体偏浅，保证顶部控制栏的深色文字可读
  scene: {
    skyTop: '#F3FBF7',
    skyMid: '#DDF3E7',
    skyBottom: '#B4DFCC',
    horizon: '#93CCB8',
    sunCore: 'rgba(255, 253, 238, 0.95)',
    sun: 'rgba(255, 240, 196, 0.78)',
    cloud: 'rgba(255, 255, 255, 0.52)',
    hillFar: 'rgba(56, 138, 118, 0.15)',
    hillNear: 'rgba(26, 100, 84, 0.18)',
    leaf: 'rgba(30, 112, 90, 0.16)',
    leafVein: 'rgba(20, 88, 70, 0.18)',
    bubbleFill: 'rgba(255, 255, 255, 0.30)',
    bubbleRim: 'rgba(96, 180, 165, 0.32)',
  },

  // 棋盘面板：深青色玻璃板，让水管在浅色背景上跳出来
  board: {
    top: 'rgba(11, 52, 47, 0.94)',
    bottom: 'rgba(8, 38, 36, 0.96)',
    border: 'rgba(160, 235, 215, 0.34)',
    shadow: 'rgba(6, 38, 33, 0.32)',
    divider: 'rgba(190, 240, 226, 0.10)',
    sheen: 'rgba(255, 255, 255, 0.055)',
    title: '#F0FFF9',
    titleAccent: '#7CEBC8',
    legendText: '#CDEFE5',
    legendBg: 'rgba(255, 255, 255, 0.07)',
    legendBorder: 'rgba(255, 255, 255, 0.14)',
    legendBgScene: 'rgba(9, 58, 52, 0.86)',
    legendBorderScene: 'rgba(150, 235, 212, 0.45)',
    legendTextScene: '#ECFFF8',
    hint: 'rgba(20, 84, 71, 0.72)',
  },

  // 每个格子底座：未连通 / 已连通 / 解通路
  tile: {
    idle: { top: '#1C4F48', bottom: '#123C38', border: 'rgba(195, 240, 228, 0.18)' },
    connected: { top: '#14525C', bottom: '#0C3944', border: 'rgba(103, 232, 249, 0.60)' },
    path: { top: '#145A49', bottom: '#0B3D33', border: 'rgba(94, 234, 165, 0.62)' },
  },

  // 水管材质：灰色金属 / 蓝色已连通 / 绿色解通路
  pipe: {
    idle: { body: '#93A9BA', light: '#E6F1F8', dark: '#415767', flange: '#7C93A5', glow: 'rgba(147, 169, 186, 0)' },
    connected: { body: '#38BDF8', light: '#D8F4FF', dark: '#0A5B84', flange: '#0E7CA0', glow: 'rgba(56, 189, 248, 0.30)' },
    path: { body: '#3ED9A4', light: '#D5FBEA', dark: '#0A6B54', flange: '#0B9C77', glow: 'rgba(62, 217, 164, 0.32)' },
  },

  ui: {
    start: '#34D399',
    end: '#FB7185',
    badgeText: '#04251F',
    badgeRing: 'rgba(255, 255, 255, 0.85)',
    overlay: 'rgba(4, 32, 29, 0.70)',
    overlayTop: '#125A4E',
    overlayBottom: '#0A3B34',
    overlayBorder: 'rgba(124, 235, 200, 0.5)',
    overlayTitle: '#FFE08A',
    overlayText: '#E8FFF7',
  },

  motion: {
    bubbleCount: 16,
  },
};
