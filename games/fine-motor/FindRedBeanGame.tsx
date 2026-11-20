import React, { useState, useEffect, useCallback } from 'react';
import { GameComponentProps } from '../../types';
import { playSound } from '../../utils/gameUtils';
import { DateIcon, RedBeanIcon } from './components/GameAssets';
import { Trophy, CheckCircle2, X } from 'lucide-react';

// 视觉精细：小豆子 + 适量干扰豆，保证目标豆「难找但可辨认」
const HEADER_HEIGHT = 60; // Header 高度
const HINT_HEIGHT = 52; // 顶部目标样式提示条高度（含间距）
const TARGET_CELL_SIZE = 48; // 单颗豆子的目标格边长（px）
const MAX_BEANS = 300; // 控制干扰豆总数：既保持难度，又不至于无从下手
const FAINT_MARK_RATIO = 7; // 带弱种脐的干扰豆比例（%），避免目标豆独一无二

export const FindRedBeanGame: React.FC<GameComponentProps> = ({
  width,
  height,
  isPlaying,
  onScore,
  onGameOver,
}) => {
  const [score, setScore] = useState(0);

  // 根据屏幕尺寸动态计算网格：豆子尺寸随格子一起缩小
  const boardWidth = width;
  const boardHeight = height - HEADER_HEIGHT - HINT_HEIGHT;
  const cellSize = Math.max(
    TARGET_CELL_SIZE,
    Math.sqrt((boardWidth * boardHeight) / MAX_BEANS)
  );
  const COLS = Math.max(6, Math.floor(boardWidth / cellSize));
  const ROWS = Math.max(5, Math.floor(boardHeight / cellSize));
  const totalItems = ROWS * COLS;
  // 每格浮现的错峰时间，总时长控制在 1s 内
  const revealStaggerMs = Math.min(12, Math.max(1, Math.round(900 / totalItems)));
  const [targetIndex, setTargetIndex] = useState(0);
  const [isSuccess, setIsSuccess] = useState(false);
  const [showVictory, setShowVictory] = useState(false);
  const [wrongClickIndex, setWrongClickIndex] = useState<number | null>(null);
  // 视觉精细：豆子数量多，用一次状态切换 + CSS 延时完成逐个浮现，避免逐格刷新卡顿
  const [revealed, setRevealed] = useState(false);
  const isFirstStartRef = React.useRef(true);

  // Initialize a round
  const generateRound = useCallback(() => {
    setTargetIndex(Math.floor(Math.random() * totalItems));
    setIsSuccess(false);
    setShowVictory(false);
    setWrongClickIndex(null);
  }, [totalItems]);

  // Initial Start
  useEffect(() => {
    if (isPlaying) {
      // 只在游戏第一次启动时重置分数
      if (isFirstStartRef.current) {
        setScore(0);
        isFirstStartRef.current = false;
      }
      generateRound();
    } else {
      // 游戏结束时重置标志，以便下次重新开始
      isFirstStartRef.current = true;
    }
  }, [isPlaying, generateRound]);

  // 逐个显示格子：一次状态切换，靠 CSS transition-delay 形成波浪式出现
  useEffect(() => {
    if (!isPlaying) return;

    setRevealed(false);
    const timer = window.setTimeout(() => setRevealed(true), 80);
    return () => window.clearTimeout(timer);
  }, [isPlaying, targetIndex, totalItems]);

  const handleItemClick = (index: number) => {
    if (!isPlaying || isSuccess || showVictory) return;

    if (index === targetIndex) {
      // Correct!
      setIsSuccess(true);
      playSound('correct');
      
      // Show victory indicator
      setTimeout(() => {
        setShowVictory(true);
        setIsSuccess(false);
        
        // Auto advance to next round after showing victory
        setTimeout(() => {
          const newScore = score + 1;
          setScore(newScore);
          onScore(10);
          setShowVictory(false);
          generateRound();
        }, 1500); // 显示1.5秒胜利标识后进入下一关
      }, 500);
    } else {
      // Wrong click - show error and deduct points, but don't end game
      playSound('wrong');
      setWrongClickIndex(index);
      onScore(-5); // 扣分
      
      // Clear error indicator after a short time
      setTimeout(() => {
        setWrongClickIndex(null);
      }, 800);
    }
  };

  // 铺满整个可用空间

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center bg-red-50 pt-14">
      {/* Victory Modal */}
      {showVictory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-gradient-to-b from-yellow-100 to-white p-8 rounded-3xl shadow-2xl text-center transform transition-all scale-100">
            <div className="mb-6">
              <div className="text-6xl animate-bounce">🎉</div>
            </div>
            <h2 className="text-3xl font-black mb-2 text-yellow-600">
              找到了!
            </h2>
            <p className="text-gray-600 text-lg mb-4 font-medium">
              红豆被你找到了！
            </p>
            <div className="flex items-center justify-center gap-2 text-red-900 font-bold text-xl">
              <CheckCircle2 className="text-green-600" size={24} />
              <span>进入下一关</span>
            </div>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 flex items-center gap-6 z-10">
        <div className="flex items-center gap-2 bg-red-100 px-4 py-1 rounded-full border border-red-200">
          <Trophy className="text-yellow-600" size={20} />
          <span className="text-red-900 font-mono font-bold text-xl">{score}</span>
        </div>
      </div>

      {/* 目标样式提示：只说明要找「带种脐」的豆，预览刻意做得不抢眼 */}
      <div className="flex h-11 mb-2 items-center gap-2 rounded-full bg-white/55 border border-white/70 px-4 z-10">
        <div className="w-9 h-6">
          <RedBeanIcon className="w-full h-full pointer-events-none opacity-80" />
        </div>
        <span className="text-sm md:text-base font-medium text-red-900/80">
          找出带种脐的红豆
        </span>
      </div>

      {/* Game Grid - 铺满整个屏幕 */}
      <div 
        className={`grid gap-[1px] p-[1px] bg-white/40 rounded-3xl shadow-sm border border-white/50 transition-opacity ${showVictory ? 'opacity-50' : ''}`}
        style={{
          gridTemplateColumns: `repeat(${COLS}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${ROWS}, minmax(0, 1fr))`,
          width: boardWidth,
          height: boardHeight,
          maxWidth: '100%',
          maxHeight: '100%',
        }}
      >
        {Array.from({ length: totalItems }).map((_, i) => {
          const isTarget = i === targetIndex;
          const isWrongClick = wrongClickIndex === i;
          // 用索引散列出少量「弱种脐」干扰豆，避免目标豆成为唯一带特征的豆
          const hasFaintMark = !isTarget && ((i * 37 + 11) % 100) < FAINT_MARK_RATIO;
          const revealDelay = revealed ? Math.min(i * revealStaggerMs, 1000) : 0;
          return (
            <div 
              key={i} 
              className="relative w-full h-full flex items-center justify-center"
              style={{
                opacity: revealed ? 1 : 0,
                transform: revealed ? 'scale(1)' : 'scale(0.3)',
                transition: 'opacity 0.3s ease-out, transform 0.3s ease-out',
                transitionDelay: `${revealDelay}ms`,
                pointerEvents: revealed ? 'auto' : 'none', // 未显示的格子不可点击
              }}
            >
              <div className={`w-full h-full transition-all duration-300 ${isTarget && isSuccess ? 'scale-125 brightness-110 drop-shadow-xl z-10' : ''} ${isWrongClick ? 'opacity-70 scale-95' : ''}`}>
                  {isTarget ? (
                      <RedBeanIcon 
                          className="w-full h-full" 
                          onClick={() => handleItemClick(i)} 
                      />
                  ) : (
                      <DateIcon 
                          className="w-full h-full" 
                          faintMark={hasFaintMark}
                          onClick={() => handleItemClick(i)} 
                      />
                  )}
              </div>

              {/* Victory Identifier */}
              {isTarget && isSuccess && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                  <div className="bg-white/90 rounded-full p-1 animate-bounce shadow-lg">
                    <CheckCircle2 className="text-green-600 w-8 h-8 md:w-12 md:h-12" strokeWidth={3} />
                  </div>
                </div>
              )}

              {/* Wrong Click Indicator */}
              {isWrongClick && (
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-30">
                  <div className="bg-red-500/90 rounded-full p-1 animate-pulse shadow-lg">
                    <X className="text-white w-8 h-8 md:w-12 md:h-12" strokeWidth={3} />
                  </div>
                  <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-red-500 text-white px-2 py-1 rounded text-xs font-bold whitespace-nowrap">
                    -5分
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

