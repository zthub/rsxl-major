import React from 'react';
import { GameComponentProps } from '../../types';
import { LegacyGameHost } from '../stimulation/LegacyGameHost';

const FILTER_ID = 'legacy-simultaneous-red-blue';

interface WrapOptions {
  filter?: boolean;
  background?: string;
}

const wrap = (folder: string, options: WrapOptions = {}): React.FC<GameComponentProps> => {
  const {
    filter = true,
    background = 'radial-gradient(circle at 25% 18%, #ffe4f3 0%, #fbcfe8 45%, #f9a8d4 100%)',
  } = options;

  const C: React.FC<GameComponentProps> = (props) => (
    <div
      className="relative w-full h-full overflow-hidden"
      style={{ width: props.width, height: props.height, background }}
    >
      {filter && (
        <svg aria-hidden="true" width="0" height="0" style={{ position: 'absolute' }}>
          <filter id={FILTER_ID} colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="0.33 0.33 0.33 0 0
                      0.33 0.33 0.33 0 0
                      0.33 0.33 0.33 0 0
                      0    0    0    1 0"
            />
            <feComponentTransfer>
              <feFuncR type="table" tableValues="0.95 0.06" />
              <feFuncG type="table" tableValues="0.10 0.16" />
              <feFuncB type="table" tableValues="0.18 0.96" />
            </feComponentTransfer>
          </filter>
        </svg>
      )}
      <LegacyGameHost
        {...props}
        gameFolder={folder}
        hideGrating
        iframeStyle={filter ? { filter: `url(#${FILTER_ID})` } : undefined}
      />
    </div>
  );
  C.displayName = `LegacySimultaneous(${folder})`;
  return C;
};

// 红蓝乒乓球：源码自带左红右蓝配色与粉紫背景，无需 SVG 滤镜
export const SimultaneousPingPongLegacy = wrap('g1-39-rb', {
  filter: false,
  background: '#e15ad9',
});
export const SimultaneousPacManLegacy = wrap('g1-33');

// 别踩白块 / 叠高楼 / 井字棋：源码自带纯红纯蓝分视配色 + 粉色背景，无需 SVG 滤镜
const PINK_BG = 'radial-gradient(circle at 25% 18%, #ffe4f3 0%, #fbcfe8 45%, #f9a8d4 100%)';
export const SimultaneousPianoTilesLegacy = wrap('g1-53-rb', {
  filter: false,
  background: PINK_BG,
});
export const SimultaneousTowerBlocksLegacy = wrap('g1-54-rb', {
  filter: false,
  background: PINK_BG,
});
export const SimultaneousTicTacToeLegacy = wrap('g1-59-rb', {
  filter: false,
  background: PINK_BG,
});
