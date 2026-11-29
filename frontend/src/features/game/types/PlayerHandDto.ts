import { type CardType } from './CardType';

export interface PlayerHandDto {
  playerId: string;
  cards: CardType[];
  drawPileCount: number;
  discardPileCount: number;
  lockedRegisters: CardType[];
  isLockedIn: boolean;
  draftRegisters?: (CardType | null)[];
  autoProgram?: CardType[];
  autoRegisterIndexes?: number[];
  autoProgramRound?: number | null;
}
