// 游戏全屏 / 横屏策略
// 规则文档：docs/game-orientation-rule.md
//
// 默认：手机或平板打开游戏时，横屏全屏。
// 例外：LANDSCAPE_UNSUITABLE_GAMES 中的游戏（横屏玩起来不合适），保持原有竖屏行为。

/** 横屏会明显影响可玩性、因此不自动横屏全屏的游戏 */
export const LANDSCAPE_UNSUITABLE_GAMES = new Set<string>([
    'g2-5',  // 经典俄罗斯方块
    'g2-6',  // 俄罗斯方块新
    'g2-7',  // 动物消消乐
    'g2-8',  // 拆炸弹
    'g2-9',  // 保护小鸡
    'g3-1',  // 红蓝俄罗斯方块
]);

type FullscreenElement = HTMLElement & {
    webkitRequestFullscreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
};

type OrientationWithLock = ScreenOrientation & {
    lock?: (orientation: string) => Promise<void>;
    unlock?: () => void;
};

const getOrientation = (): OrientationWithLock | undefined =>
    typeof screen !== 'undefined' ? (screen.orientation as OrientationWithLock | undefined) : undefined;

/** 手机或平板（含 iPadOS 13+ 的 Macintosh 触屏设备） */
export const isMobileOrTablet = (): boolean => {
    if (typeof navigator === 'undefined' || typeof window === 'undefined') return false;
    const ua = navigator.userAgent;
    const mobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    const ipadOS = /Macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
    return mobileUA || ipadOS || window.innerWidth <= 768;
};

/** 该游戏是否应在移动端自动横屏全屏 */
export const shouldAutoLandscape = (gameId?: string): boolean =>
    isMobileOrTablet() && !!(gameId && !LANDSCAPE_UNSUITABLE_GAMES.has(gameId));

/** 浏览器是否支持强制横屏（iOS Safari 目前不支持） */
export const canLockOrientation = (): boolean => typeof getOrientation()?.lock === 'function';

export const requestGameFullscreen = async (element: HTMLElement = document.documentElement): Promise<boolean> => {
    try {
        if (!document.fullscreenElement) {
            const el = element as FullscreenElement;
            if (typeof el.requestFullscreen === 'function') {
                await el.requestFullscreen();
            } else if (typeof el.webkitRequestFullscreen === 'function') {
                await el.webkitRequestFullscreen();
            } else if (typeof el.msRequestFullscreen === 'function') {
                await el.msRequestFullscreen();
            }
        }
        return true;
    } catch {
        return false;
    }
};

/** 先全屏再锁横屏；必须在用户手势（如点击开始）中调用 */
export const enterLandscapeFullscreen = async (element?: HTMLElement): Promise<boolean> => {
    const fullscreenOk = await requestGameFullscreen(element);
    if (!fullscreenOk) return false;

    const orientation = getOrientation();
    if (typeof orientation?.lock === 'function') {
        try {
            await orientation.lock('landscape');
        } catch {
            // 部分浏览器/设备即使支持 API 也会拒绝（例如未在全屏中），此时保持全屏即可
        }
    }
    return true;
};

export const exitGameFullscreen = async (): Promise<void> => {
    try {
        getOrientation()?.unlock?.();
        if (document.fullscreenElement && document.exitFullscreen) {
            await document.exitFullscreen();
        }
    } catch {
        // 退出全屏失败不影响导航
    }
};
