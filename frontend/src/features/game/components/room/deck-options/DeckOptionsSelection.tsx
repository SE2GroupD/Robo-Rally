import type { DeckOptions } from '../../../api/roomApi';

interface DeckOptionsSelectionProps {
  value: DeckOptions;
  onChange: (change: DeckOptions) => void;
  disabled?: boolean;
}

const OPTIONS = [
  {
    key: 'wormInStartingDecks',
    label: 'Worm card in starting decks',
    hint: 'When it activates, the robot reboots at once and the rest of its program is lost.',
  },
  {
    key: 'trojanHorseInStartingDecks',
    label: 'Trojan Horse card in starting decks',
    hint: 'When it activates, you take 2 SPAM and the top card of your deck is played instead.',
  },
] as const;

/** Host only: one small row of checkboxes under the player limit. Both cards are off until the host turns them on. */
export function DeckOptionsSelection({ value, onChange, disabled = false }: DeckOptionsSelectionProps) {
  return (
    <fieldset className="m-0 mt-3 flex flex-wrap gap-x-5 gap-y-1 border-0 p-0" aria-label="Damage cards in starting decks">
      {OPTIONS.map(({ key, label, hint }) => (
        <label
          key={key}
          title={hint}
          className="flex cursor-pointer items-center gap-2 text-sm text-text-muted has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-50"
        >
          <input
            type="checkbox"
            checked={Boolean(value[key])}
            disabled={disabled}
            onChange={(event) => onChange({ [key]: event.target.checked })}
            className="h-4 w-4 shrink-0 cursor-pointer accent-hazard"
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}

/** What the other players see: one line naming the damage cards the decks start with. Nothing if there are none. */
export function DeckOptionsSummary({ wormInStartingDecks, trojanHorseInStartingDecks }: DeckOptions) {
  const cards = [wormInStartingDecks && 'Worm', trojanHorseInStartingDecks && 'Trojan Horse'].filter(Boolean);
  if (cards.length === 0) return null;
  return (
    <p className="m-0 text-sm text-text-muted" aria-label="Damage cards in starting decks">
      Starting decks also hold: {cards.join(' and ')}.
    </p>
  );
}
