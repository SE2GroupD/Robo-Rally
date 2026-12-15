import type { CardType } from '../types/CardType';

/** Again repeats the previous register, so it cannot be programmed in the first. */
export function canProgramInRegister(card: CardType, registerIndex: number): boolean {
  return card !== 'AGAIN' || registerIndex > 0;
}
