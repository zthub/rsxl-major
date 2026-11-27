import React, { useEffect, useRef, useCallback } from 'react';
import { GameComponentProps } from '../../types';
import { requestGameFullscreen } from '../../utils/gameFullscreen';

interface LegacyGameHostProps extends GameComponentProps {
  /** public/games 下的游戏目录名，例如 g1-33 */
  gameFolder: string;
  /** 可选：用于同时视红蓝分视等场景的 iframe 样式 */
  iframeStyle?: React.CSSProperties;
  /** 可选：隐藏通用光栅背景，便于使用自定义背景 */
  hideGrating?: boolean;
}

/**
 * 通用“原版源码移植”宿主组件。
 * 通过同源 iframe 加载 public/games/<gameFolder>/index.html，
 * 原游戏逻辑保持不变；光栅背景、中文化、移动端适配由 grating-bridge.js 负责。
 * 分数/结束通过 postMessage 桥接回 React。
 */
export const LegacyGameHost: React.FC<LegacyGameHostProps> = ({
  width,
  height,
  isPlaying,
  onScore,
  onSetScore,
  onGameOver,
  onBackToList,
  gameFolder,
  iframeStyle,
  hideGrating,
}) => {
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const iframe = iframeRef.current;
      if (!iframe || event.source !== iframe.contentWindow) return;
      const data = event.data;
      if (!data || data.__gameBridge !== true) return;
      if (data.type === 'score') {
        const v = Number(data.value);
        if (Number.isFinite(v)) onScore(Math.max(0, Math.round(v)));
      } else if (data.type === 'setscore') {
        const v = Number(data.value);
        if (Number.isFinite(v) && typeof onSetScore === 'function') {
          onSetScore(Math.max(0, Math.round(v)));
        }
      } else if (data.type === 'gameover') {
        onGameOver();
      } else if (data.type === 'backtolist') {
        if (typeof onBackToList === 'function') onBackToList();
      } else if (data.type === 'fullscreen') {
        // 游戏内部请求全屏：iframe 若进入原生全屏，父页面工具栏会被浏览器隐藏，
        // 因此统一改为父页面整页全屏，工具栏保持可见。
        void requestGameFullscreen();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [onScore, onSetScore, onGameOver, onBackToList]);

  const post = useCallback((type: string, value?: unknown) => {
    try {
      iframeRef.current?.contentWindow?.postMessage({ __gameBridge: true, type, value }, '*');
    } catch {
      /* iframe 尚未就绪时忽略 */
    }
  }, []);

  useEffect(() => {
    post(isPlaying ? 'resume' : 'pause');
  }, [isPlaying, post]);

  // 电脑键盘：把父页面所有按键原样转发到 iframe 内的 document，
  // 各游戏自行处理（方向键/WASD/数字/空格/字母等），保证所有新增游戏都能用键盘。
  useEffect(() => {
    if (!isPlaying) return;
    const KEY_CODES: Record<string, number> = {
      ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39,
      ' ': 32, Enter: 13, Escape: 27, Backspace: 8, Tab: 9,
    };
    const onKey = (e: KeyboardEvent) => {
      // 浏览器功能键（F5、Ctrl+R 等）不转发，避免干扰刷新/开发者工具
      if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'F5' || e.key === 'F12') return;
      const iframe = iframeRef.current;
      let doc: Document | null = null;
      try { doc = iframe?.contentDocument ?? null; } catch { return; }
      if (!doc) return;
      try {
        const keyCode = KEY_CODES[e.key] ?? (e.key.length === 1
          ? e.key.toUpperCase().charCodeAt(0) : 0);
        const synth = new KeyboardEvent(e.type, {
          key: e.key, code: e.code, bubbles: true, cancelable: true,
        });
        Object.defineProperty(synth, 'keyCode', { get: () => keyCode });
        Object.defineProperty(synth, 'which', { get: () => keyCode });
        doc.dispatchEvent(synth);
      } catch { /* 忽略构造失败 */ }
      // 只在游戏确实会消费的键上阻止页面滚动
      if (e.key.indexOf('Arrow') === 0 || e.key === ' ') e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, [isPlaying]);

  const handleLoad = useCallback(() => {
    if (!hideGrating) return;
    const doc = iframeRef.current?.contentDocument;
    if (!doc || !doc.head) return;
    const style = doc.createElement('style');
    style.textContent = [
      '#__gratingBg{display:none!important;}',
      'html,body{background:transparent!important;}',
      'canvas:not(#__gratingBg){background:transparent!important;}',
    ].join('');
    doc.head.appendChild(style);
  }, [hideGrating]);

  const src = `${import.meta.env.BASE_URL}games/${gameFolder}/index.html`;

  return (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ width, height }}
    >
      <iframe
        ref={iframeRef}
        key={gameFolder}
        src={src}
        onLoad={handleLoad}
        title={gameFolder}
        className="w-full h-full border-0 bg-transparent"
        style={{ width: '100%', height: '100%', display: 'block', ...iframeStyle }}
        allow="fullscreen; autoplay"
        allowFullScreen
        scrolling="yes"
        sandbox="allow-scripts allow-same-origin allow-modals allow-downloads"
      />
    </div>
  );
};
