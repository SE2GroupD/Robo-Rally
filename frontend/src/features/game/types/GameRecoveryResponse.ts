import type { BoardStateDto } from './GameStateDto';
import type { PlayerHandDto } from './PlayerHandDto';

export interface LiveGameState extends BoardStateDto {
  revision: number;
  readyPlayers: Record<string, boolean>;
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
