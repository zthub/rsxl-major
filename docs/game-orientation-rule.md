# 游戏横屏全屏通用规则

## 规则

**在手机和平板上，所有游戏默认以「横屏 + 全屏」打开。** 新增游戏时无需单独写任何全屏代码，除非该游戏横屏玩起来不合适。

只有满足以下情况才允许退出该默认规则：

- 游戏核心玩法依赖竖屏构图（例如纵向堆叠、纵向棋盘且横屏会被严重裁切）；
- 横屏下关键元素会重叠或无法点击，且无法通过布局适配解决；
- 游戏本身是视频/系统页面等不适合锁定方向的场景。

例外必须在 `utils/gameFullscreen.ts` 的 `LANDSCAPE_UNSUITABLE_GAMES` 中登记，并写明游戏 ID 与原因。不要在 `GamePlayer.tsx` 或单个游戏里再写一份黑名单。

## 实现位置

- 策略与例外清单：`utils/gameFullscreen.ts`
  - `shouldAutoLandscape(gameId)`：判断当前游戏是否应自动横屏全屏
  - `enterLandscapeFullscreen()`：先请求全屏，再调用 `screen.orientation.lock('landscape')`
  - `exitGameFullscreen()`：退出全屏并解除方向锁定
  - `LANDSCAPE_UNSUITABLE_GAMES`：横屏不合适的游戏清单
- 统一入口：`pages/GamePlayer.tsx`
  - 点击「开始训练」时按策略进入全屏；手动全屏按钮复用同一策略
  - 返回列表/组件卸载时解除方向锁并退出全屏

## 新增游戏时的检查清单

1. 在 `constants.ts` 注册游戏、在 `games/registry.tsx` 注册组件；无需改全屏逻辑。
2. 用手机横屏尺寸（如 812×375）和平板横屏尺寸（如 1024×768）检查：
   - 所有可交互元素在可视区内，不被顶部控制栏或底部遮挡；
   - 游戏 HUD 避开通用工具栏与右上角图层按钮，规则见 `docs/game-ui-safe-area.md`；
   - 点击/拖拽坐标映射正确；
   - 关键文字与图案没有因为高度过小而重叠。
3. 如果横屏确实不可玩，把游戏 ID 加入 `LANDSCAPE_UNSUITABLE_GAMES` 并注明原因；优先调整布局适配横屏，而不是直接豁免。

## 浏览器限制

`screen.orientation.lock()` 在 Android Chrome 等浏览器可用；iOS Safari 目前不支持网页强制锁定方向。此时游戏仍会进入全屏，并在页面上方显示「请横屏以获得最佳体验」提示，由用户手动旋转设备。该行为不需要游戏单独处理。
