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
  WORM: 'Worm',
  TROJAN_HORSE: 'Trojan Horse',
};

/** Damage cards come from taking damage; a Worm or Trojan Horse can also be in a starting deck if the host chose so. */
export function isDamageCard(type: CardType): boolean {
  return type === 'SPAM' || type === 'WORM' || type === 'TROJAN_HORSE';
}

interface RobotPlay {
  playedCard?: CardType;
  /** The card played in place of a damage card, or of an Again that followed a Trojan Horse. */
  replacementCard?: CardType | null;
  damageTaken?: number;
  rebooted?: boolean;
}

/**
 * What to say next to a robot during the replay: the card it played (and what replaced a damage card or an Again
 * after a Trojan Horse), that it rebooted and how much damage it took. `text` is drawn, `label` is read out.
 * Null when there is nothing to say.
 */
export function describeRobotPlay({ playedCard, replacementCard, damageTaken = 0, rebooted = false }: RobotPlay) {
  const shown: string[] = [];
  const spoken: string[] = [];
  if (playedCard) {
    const name = CARD_LABELS[playedCard];
    const replacement = replacementCard ? CARD_LABELS[replacementCard] : null;
    // A Worm reboots instead of playing a card, so "nothing" would mislead: the reboot is shown after it.
    const replaced = (isDamageCard(playedCard) && playedCard !== 'WORM') || Boolean(replacement);
    shown.push(replaced ? `${name} → ${replacement ?? 'nothing'}` : name);
    spoken.push(replaced ? `Played ${name}, replaced by ${replacement ?? 'no card'}` : `Played ${name}`);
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
