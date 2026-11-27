import React from 'react';
import { GameComponentProps } from '../../types';
import { LegacyGameHost } from './LegacyGameHost';

/** 每个游戏一个薄包装，仅指定 public/games 下的源码目录 */
const wrap = (folder: string): React.FC<GameComponentProps> => {
  const C: React.FC<GameComponentProps> = (props) => <LegacyGameHost {...props} gameFolder={folder} />;
  C.displayName = `LegacyGame(${folder})`;
  return C;
};

export const PacManLegacy = wrap('g1-33');
export const ChessLegacy = wrap('g1-34');
export const CrossyRoadLegacy = wrap('g1-35');
export const RockPaperScissorsLegacy = wrap('g1-36');
export const FlappyBirdLegacy = wrap('g1-37');
export const NumberGuessingLegacy = wrap('g1-38');
export const PingPongLegacy = wrap('g1-39');
export const TiltingMazeLegacy = wrap('g1-40');
export const BlackjackLegacy = wrap('g1-41');
export const MastermindLegacy = wrap('g1-42');
export const FroggerLegacy = wrap('g1-43');
export const LightsOutLegacy = wrap('g1-44');
export const SetSizesAnimalsLegacy = wrap('g1-45');
export const PatternDetectiveLegacy = wrap('g1-46');
export const CatQuestLegacy = wrap('g1-47');
export const SimonSaysLegacy = wrap('g1-48');
export const BattleshipLegacy = wrap('g1-49');
export const NonogramLegacy = wrap('g1-50');
export const MahjongSolitaireLegacy = wrap('g1-51');
export const DefenderLegacy = wrap('g1-52');
export const PianoTilesLegacy = wrap('g1-53');
export const TowerBlocksLegacy = wrap('g1-54');
export const CandyCrushLegacy = wrap('g1-55');
export const ShapeClickerLegacy = wrap('g1-56');
export const ArcheryLegacy = wrap('g1-58');
export const TicTacToeLegacy = wrap('g1-59');
