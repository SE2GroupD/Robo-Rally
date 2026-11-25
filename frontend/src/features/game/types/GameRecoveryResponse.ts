import type { BoardStateDto } from './GameStateDto';
import type { PlayerHandDto } from './PlayerHandDto';

export interface LiveGameState extends BoardStateDto {
  revision: number;
  readyPlayers: Record<string, boolean>;
  /** How many of the 5 registers each player has filled (5 once submitted). Only the number, never the cards. */
  registerCounts?: Record<string, number>;
  disconnectedPlayerIds?: readonly string[];
}

export interface GameRecoveryResponse {
  state: LiveGameState;
  hand: PlayerHandDto;
}

export interface RecoveredHand {
  round: number;
  hand: PlayerHandDto;
}
