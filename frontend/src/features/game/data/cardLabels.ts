import type { CardType } from '../types/CardType';

/** How each programming card is named on screen. */
export const CARD_LABELS: Record<CardType, string> = {
  MOVE_1: 'Move 1',
  MOVE_2: 'Move 2',
  MOVE_3: 'Move 3',
  BACK_UP: 'Back Up',
  TURN_LEFT: 'Turn Left',
  TURN_RIGHT: 'Turn Right',
  U_TURN: 'U-Turn',
  POWER_UP: 'Power Up',
  AGAIN: 'Again',
  WEASEL_ROUTINE: 'Weasel Routine',
  SANDBOX_ROUTINE: 'Sandbox Routine',
  SPAM: 'SPAM',
};

/** Damage cards come from taking damage, not from the starting deck. */
export function isDamageCard(type: CardType): boolean {
  return type === 'SPAM';
}

interface RobotPlay {
  playedCard?: CardType;
  /** The card played in place of a damage card. */
  replacementCard?: CardType | null;
  damageTaken?: number;
  rebooted?: boolean;
}

/**
 * What to say next to a robot during the replay: the card it played (and what replaced a SPAM), that it rebooted
 * and how much damage it took. `text` is drawn, `label` is read out. Null when there is nothing to say.
 */
export function describeRobotPlay({ playedCard, replacementCard, damageTaken = 0, rebooted = false }: RobotPlay) {
  const shown: string[] = [];
  const spoken: string[] = [];
  if (playedCard) {
    const replaced = playedCard && isDamageCard(playedCard);
    const replacement = replacementCard ? CARD_LABELS[replacementCard] : null;
    shown.push(replaced ? `${CARD_LABELS[playedCard]} → ${replacement ?? 'nothing'}` : CARD_LABELS[playedCard]);
    spoken.push(
      replaced
        ? `Played ${CARD_LABELS[playedCard]}, replaced by ${replacement ?? 'no card'}`
        : `Played ${CARD_LABELS[playedCard]}`,
    );
  }
  if (rebooted) {
    shown.push('Rebooted');
    spoken.push('Rebooted');
  }
  if (damageTaken > 0) {
    shown.push(`+${damageTaken} SPAM`);
    spoken.push(`Took ${damageTaken} SPAM ${damageTaken === 1 ? 'card' : 'cards'}`);
  }
  return shown.length ? { text: shown.join(' · '), label: spoken.join(', ') } : null;
}
