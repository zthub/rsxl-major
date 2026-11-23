// 预录语音播放工具
// 移动端（iOS Safari / 各类 WebView）的 speechSynthesis 极不可靠：
// 首次 getVoices() 为空、cancel 后立即 speak 静默失败、缺少中文语音包等。
// 推理游戏的台词是有限集合，改为直接播放本地 MP3，所有浏览器均支持。

const AUDIO_BASE = `${(import.meta as any).env?.BASE_URL || '/'}audio/clues/`;

const COLORS = [
    { key: 'blue', label: '蓝色' },
    { key: 'yellow', label: '黄色' },
    { key: 'red', label: '红色' },
    { key: 'green', label: '绿色' },
];

const PHRASE_TO_FILE: Record<string, string> = {};
for (const { key, label } of COLORS) {
    PHRASE_TO_FILE[`我喜欢${label}。`] = `like-${key}`;
    PHRASE_TO_FILE[`我不喜欢${label}。`] = `dislike-${key}`;
    for (const { key: key2, label: label2 } of COLORS) {
        if (key !== key2) {
            PHRASE_TO_FILE[`我不喜欢${label}和${label2}。`] = `dislike-${key}-and-${key2}`;
        }
    }
}
PHRASE_TO_FILE['我忘了。'] = 'forgot';
PHRASE_TO_FILE['不对哦'] = 'wrong';
PHRASE_TO_FILE['不对哦。'] = 'wrong';

let currentAudio: HTMLAudioElement | null = null;

/**
 * 播放与文本对应的预录语音。
 * @returns 是否存在对应录音；调用方可据此决定是否降级到 TTS。
 */
export const playRecordedSpeech = (text: string, onFailure?: () => void): boolean => {
    const file = PHRASE_TO_FILE[text];
    if (!file) return false;

    if (currentAudio) {
        currentAudio.pause();
        currentAudio.currentTime = 0;
        currentAudio.remove();
    }

    const audio = new Audio(`${AUDIO_BASE}${file}.mp3`);
    audio.preload = 'auto';
    audio.volume = 1;
    audio.setAttribute('playsinline', '');
    audio.style.display = 'none';
    // 部分移动端浏览器需要将 audio 挂到 DOM 才能正常解码播放
    if (typeof document !== 'undefined' && document.body) {
        document.body.appendChild(audio);
    }
    currentAudio = audio;

    // 必须在用户手势的同步调用栈中调用 play()
    const promise = audio.play();
    if (promise && typeof promise.catch === 'function') {
        promise.catch(() => {
            audio.remove();
            if (currentAudio === audio) currentAudio = null;
            onFailure?.();
        });
    }
    return true;
};
