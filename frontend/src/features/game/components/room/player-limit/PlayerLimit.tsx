import { Button } from '../../../../../foundation/components/button/Button';

const PLAYER_LIMITS = [2, 3, 4, 5, 6];

interface PlayerLimitProps {
  value: number;
  /** Limits below this (the players already in the room) cannot be chosen. */
  minimum?: number;
  disabled: boolean;
  onChange: (maxPlayers: number) => void;
}

export function PlayerLimit({ value, minimum = 0, disabled, onChange }: PlayerLimitProps) {
  return (
    <section className="rounded border border-metal-light p-4" aria-labelledby="player-limit-heading">
      <h2 id="player-limit-heading" className="m-0 text-lg font-bold">
        Player limit
      </h2>
      <fieldset className="m-0 mt-3 grid grid-cols-5 gap-2 border-0 p-0" aria-label="Player limit">
        {PLAYER_LIMITS.map((limit) => (
          <Button
            key={limit}
            variant="secondary"
            size="small"
            aria-label={`${limit} players`}
            aria-pressed={value === limit}
            disabled={disabled || limit < minimum}
            onClick={() => onChange(limit)}
          >
            {limit}
          </Button>
        ))}
      </fieldset>
      <p className="mb-0 mt-3 text-sm text-text-muted" aria-live="polite">
        Up to {value} pilots, including you.
      </p>
    </section>
  );
}
