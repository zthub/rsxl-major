import { useCallback, useEffect, useState } from 'react';

// ---------------------------------------------------------------------------
// 背景音乐曲目表
// 所有曲目均为 CC0 公共领域素材，来源与作者见 public/audio/SOURCES.md
// ---------------------------------------------------------------------------

export type MusicTrackId =
    | 'sunny-picnic'
    | 'little-adventure'
    | 'happy-adventure'
    | 'summer-sunday'
    | 'flowerbed-bounce'
    | 'winter-synths'
    | 'bell-lullaby'
    | 'town-theme'
    | 'green-hills';

export interface MusicTrack {
    id: MusicTrackId;
    title: string;
    file: string;
    author: string;
    license: string;
    sourceUrl: string;
}

export const MUSIC_TRACKS: Record<MusicTrackId, MusicTrack> = {
    'sunny-picnic': {
        id: 'sunny-picnic',
        title: 'Sunny Picnic',
        file: 'sunny-picnic.mp3',
        author: 'heartade',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/childrens-game-music-1-picnic',
    },
    'little-adventure': {
        id: 'little-adventure',
        title: 'Little Adventure',
        file: 'little-adventure.mp3',
        author: 'heartade',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/childrens-game-music-2-adventure',
    },
    'happy-adventure': {
        id: 'happy-adventure',
        title: 'Happy Adventure',
        file: 'happy-adventure.mp3',
        author: 'TinyWorlds',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/happy-adventure-loop',
    },
    'summer-sunday': {
        id: 'summer-sunday',
        title: 'Summer Sunday',
        file: 'summer-sunday.mp3',
        author: 'celestialghost8',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/summer-sunday',
    },
    'flowerbed-bounce': {
        id: 'flowerbed-bounce',
        title: 'Flowerbed Bounce',
        file: 'flowerbed-bounce.mp3',
        author: 'Zane Little Music',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/flowerbed-fields-loop',
    },
    'winter-synths': {
        id: 'winter-synths',
        title: 'Winter Synths',
        file: 'winter-synths.mp3',
        author: '3xBlast',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/happy-synths-loop-with-slight-christmas-feeling',
    },
    'bell-lullaby': {
        id: 'bell-lullaby',
        title: 'Bell Lullaby',
        file: 'bell-lullaby.mp3',
        author: 'cynicmusic',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/happy-lullaby-song17',
    },
    'town-theme': {
        id: 'town-theme',
        title: 'Town Theme',
        file: 'town-theme.mp3',
        author: 'cynicmusic',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/town-theme-rpg',
    },
    'green-hills': {
        id: 'green-hills',
        title: 'Green Hills',
        file: 'green-hills.mp3',
        author: 'Igor Gundarev',
        license: 'CC0 1.0',
        sourceUrl: 'https://opengameart.org/content/green-hills',
    },
};

// 模块默认曲目（未单独指定的游戏沿用所属模块的曲目）
const MODULE_DEFAULT_TRACK: Record<string, MusicTrackId | null> = {
    stimulation: 'sunny-picnic',
    'fine-motor': 'flowerbed-bounce',
    simultaneous: 'winter-synths',
    fusion: 'little-adventure',
    stereoscopic: 'bell-lullaby',
    // 光栅播放器内是用户自己的视频音轨，叠加背景乐会串音，故不启用 BGM
    'grating-player': null,
};

// 按玩法风味单独分组的游戏
const GAME_TRACK_MAP: Record<string, MusicTrackId | null> = {
    // 视觉刺激：动作 / 街机类
    'g1-7': 'happy-adventure',
    'g1-9': 'happy-adventure',
    'g1-11': 'happy-adventure',
    'g1-14': 'happy-adventure',
    'g1-32': 'happy-adventure',
    'g1-13': 'summer-sunday',
    'g1-27': 'summer-sunday',
    'g1-30': 'summer-sunday',
    'g1-28': 'green-hills',
    'g1-15': 'flowerbed-bounce',
    'g1-20': 'flowerbed-bounce',
    'g1-25': 'flowerbed-bounce',
    'g1-10': 'bell-lullaby',
    // 视觉刺激：需要静心观察 / 思考的玩法
    'g1-16': 'town-theme',
    'g1-21': 'town-theme',
    'g1-22': 'town-theme',
    'g1-23': 'town-theme',
    'g1-24': 'town-theme',
    'g1-26': 'town-theme',
    'g1-31': 'town-theme',

    // 视觉精细
    'g2-1': 'bell-lullaby',
    'g2-3': 'town-theme',
    'g2-5': 'summer-sunday',
    'g2-6': 'summer-sunday',
    'g2-8': 'happy-adventure',
    'g2-9': 'happy-adventure',
    'g2-10': 'bell-lullaby',
    'g2-11': 'sunny-picnic',
    'g2-12': 'bell-lullaby',
    'g2-13': 'town-theme',

    // 同时视
    'g3-1': 'summer-sunday',
    'g3-2': 'happy-adventure',
    'g3-4': 'green-hills',
    'g3-5': 'winter-synths',
    // 吃豆人红蓝版沿用原版设定，不叠加背景音乐
    'g3-6': null,

    // 融合视
    'g4-3': 'little-adventure',
    'g4-4': 'flowerbed-bounce',

    // 疯狂吃豆人：原版音效已较丰富，关闭额外背景音乐
    'g1-33': null,

    // 疯狂吃豆人及之后新增：街机动作类
    'g1-37': 'little-adventure',
    'g1-43': 'happy-adventure',
    'g1-39': 'summer-sunday',

    // 疯狂吃豆人及之后新增：轻松/弹跳类
    'g1-35': 'flowerbed-bounce',
    'g1-36': 'sunny-picnic',
    'g1-41': 'summer-sunday',

    // 疯狂吃豆人及之后新增：观察/思考类
    'g1-34': 'town-theme',
    'g1-38': 'green-hills',
    'g1-40': 'winter-synths',
    'g1-42': 'green-hills',
    'g1-44': 'bell-lullaby',

    // 第二批新增：刺激类视觉观察/记忆游戏
    'g1-45': 'green-hills',
    'g1-46': 'town-theme',
    'g1-47': 'happy-adventure',
    'g1-48': 'winter-synths',
    'g1-49': 'summer-sunday',
    'g1-50': 'town-theme',
    'g1-51': 'flowerbed-bounce',

    // 疯狂吃豆人及之后新增：融合视记忆/观察类
    'g4-5': 'sunny-picnic',
    'g4-6': 'happy-adventure',
    'g4-7': 'little-adventure',
    'g4-8': 'winter-synths',
    'g4-9': 'happy-adventure',
    'g4-10': 'green-hills',
};

export function resolveMusicTrack(
    gameId: string | undefined | null,
    moduleId: string | undefined | null,
): MusicTrack | null {
    if (gameId && Object.prototype.hasOwnProperty.call(GAME_TRACK_MAP, gameId)) {
        const trackId = GAME_TRACK_MAP[gameId];
        return trackId ? MUSIC_TRACKS[trackId] : null;
    }
    if (!moduleId) return null;

    const defaultId = MODULE_DEFAULT_TRACK[moduleId];
    return defaultId ? MUSIC_TRACKS[defaultId] : null;
}

// ---------------------------------------------------------------------------
// 音频管理器（单例）
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'rsxl_bgm_muted';
const DEFAULT_VOLUME = 0.3; // 温和音量
const AUDIO_BASE = `${(import.meta as any).env?.BASE_URL || '/'}audio/`;

let audioEl: HTMLAudioElement | null = null;
let currentTrackId: MusicTrackId | null = null;
let desiredPlay = false;
let pendingPlay = false;
let userUnlocked = false;
let pageHidden = typeof document !== 'undefined' ? document.hidden : false;
let wasPlayingBeforeHidden = false;
let muted = readMutedPreference();
let gestureCleanup: (() => void) | null = null;
let visibilityInstalled = false;

function readMutedPreference(): boolean {
    try {
        return localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
        return false;
    }
}

function ensureAudio(): HTMLAudioElement {
    if (audioEl) return audioEl;

    const el = new Audio();
    el.loop = true;
    el.preload = 'auto';
    el.volume = DEFAULT_VOLUME;
    el.muted = muted;
    el.setAttribute('playsinline', '');
    el.dataset.gameMusic = 'true';
    el.style.display = 'none';
    el.addEventListener('error', () => {
        if (currentTrackId) {
            console.warn(`[GameAudio] 音频加载失败: ${currentTrackId}`);
        }
    });

    // 挂到 DOM 上便于部分移动端浏览器正常解码播放（隐藏节点，不参与布局）
    if (typeof document !== 'undefined' && document.body) {
        document.body.appendChild(el);
    }

    audioEl = el;
    return el;
}

function installVisibilityHandler() {
    if (visibilityInstalled || typeof document === 'undefined') return;
    visibilityInstalled = true;

    document.addEventListener('visibilitychange', () => {
        pageHidden = document.hidden;
        if (pageHidden) {
            const el = audioEl;
            if (el && !el.paused) {
                wasPlayingBeforeHidden = true;
                el.pause();
            }
        } else if (wasPlayingBeforeHidden && desiredPlay) {
            wasPlayingBeforeHidden = false;
            tryPlay();
        }
    });
}

function installGestureUnlock() {
    if (gestureCleanup || typeof document === 'undefined' || userUnlocked) return;

    const unlock = () => {
        userUnlocked = true;
        gestureCleanup?.();
        gestureCleanup = null;
        if (desiredPlay && !pageHidden) {
            tryPlay();
        }
    };
    const events: Array<keyof DocumentEventMap> = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((name) => document.addEventListener(name, unlock, true));
    gestureCleanup = () => {
        events.forEach((name) => document.removeEventListener(name, unlock, true));
    };
}

function tryPlay() {
    pendingPlay = false;
    if (!desiredPlay || pageHidden || !currentTrackId) return;

    const el = ensureAudio();
    if (!userUnlocked) {
        pendingPlay = true;
        return;
    }

    const result = el.play();
    if (result) {
        result.catch(() => {
            // 浏览器自动播放策略或文件尚未就绪时静默等待下一次交互/加载
            pendingPlay = true;
        });
    }
}

/**
 * 在用户点击/触摸时调用，提前解除浏览器的自动播放限制。
 */
export function unlockGameAudio(): void {
    userUnlocked = true;
    gestureCleanup?.();
    gestureCleanup = null;
    if (desiredPlay && !pageHidden) {
        tryPlay();
    }
}

/**
 * 根据当前游戏与播放状态同步背景音乐：切歌、播放、暂停。
 */
export function syncGameMusic(track: MusicTrack | null, shouldPlay: boolean): void {
    installVisibilityHandler();

    if (!track) {
        desiredPlay = false;
        pendingPlay = false;
        audioEl?.pause();
        currentTrackId = null;
        return;
    }

    const el = ensureAudio();

    if (currentTrackId !== track.id) {
        el.pause();
        el.currentTime = 0;
        el.src = `${AUDIO_BASE}${track.file}`;
        el.load();
        currentTrackId = track.id;
    }

    desiredPlay = shouldPlay;

    if (shouldPlay) {
        installGestureUnlock();
        tryPlay();
    } else {
        pendingPlay = false;
        el.pause();
    }
}

/**
 * 离开游戏页时调用：停止播放并释放音频资源。
 */
export function releaseGameMusic(): void {
    desiredPlay = false;
    pendingPlay = false;
    wasPlayingBeforeHidden = false;
    gestureCleanup?.();
    gestureCleanup = null;

    if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute('src');
        audioEl.load();
        audioEl.remove();
        audioEl = null;
    }
    currentTrackId = null;
}

export function setMusicMuted(value: boolean): void {
    muted = value;
    if (audioEl) audioEl.muted = value;
    try {
        localStorage.setItem(STORAGE_KEY, value ? '1' : '0');
    } catch {
        // localStorage 不可用时仅本次生效
    }
}

export function isMusicMuted(): boolean {
    return muted;
}

export function setGameMusicVolume(value: number): void {
    const safe = Math.max(0, Math.min(1, value));
    if (audioEl) audioEl.volume = safe;
}

// ---------------------------------------------------------------------------
// React 接入
// ---------------------------------------------------------------------------

/**
 * 在游戏页面使用：自动按 gameId/moduleId 选择曲目，并跟随 isPlaying 播放/暂停。
 * 组件卸载时停止并释放音频。
 */
export function useGameMusic(
    gameId: string | undefined | null,
    moduleId: string | undefined | null,
    isPlaying: boolean,
): MusicTrack | null {
    const track = resolveMusicTrack(gameId, moduleId);

    useEffect(() => {
        syncGameMusic(track, isPlaying);
    }, [track, isPlaying]);

    useEffect(() => {
        return () => releaseGameMusic();
    }, []);

    return track;
}

export function useMusicMute(): { muted: boolean; toggleMuted: () => void } {
    const [mutedState, setMutedState] = useState<boolean>(() => isMusicMuted());

    const toggleMuted = useCallback(() => {
        setMutedState((prev) => {
            const next = !prev;
            setMusicMuted(next);
            return next;
        });
    }, []);

    return { muted: mutedState, toggleMuted };
}
