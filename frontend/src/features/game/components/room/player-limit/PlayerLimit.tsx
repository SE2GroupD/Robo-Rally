import { cn } from '../../../../../utils/cn';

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
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="player-limit-heading" className="m-0 text-lg font-bold">
          Player limit
        </h2>
        <p className="m-0 text-sm text-text-muted" aria-live="polite">
          Up to {value} pilots, including you.
        </p>
      </div>
      <fieldset className="m-0 mt-3 grid grid-cols-5 gap-2 border-0 p-0" aria-label="Player limit">
        {PLAYER_LIMITS.map((limit) => {
          const selected = value === limit;
          return (
            <button
              key={limit}
              type="button"
              aria-label={`${limit} players`}
              aria-pressed={selected}
              disabled={disabled || limit < minimum}
              onClick={() => onChange(limit)}
              className={cn(
                'group flex cursor-pointer flex-col items-center gap-2 rounded border-2 px-2 py-3',
                'transition-[background-color,border-color,box-shadow,color] duration-200',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                'disabled:cursor-not-allowed disabled:opacity-40',
                selected
                  ? 'border-hazard bg-hazard/10 text-hazard shadow-[0_0_18px_rgba(246,201,69,0.25)]'
                  : 'border-metal-dark bg-black/25 text-metal-light enabled:hover:border-metal-light enabled:hover:bg-metal-ghost',
              )}
            >
              <span className="text-2xl font-black leading-none tabular-nums">{limit}</span>
              <span className="flex gap-1" aria-hidden="true">
                {Array.from({ length: limit }, (_, seat) => (
                  <span
                    key={seat}
                    className={cn('h-1.5 w-1.5 rounded-full', selected ? 'bg-hazard' : 'bg-metal-dark group-hover:bg-metal')}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </fieldset>
    </section>
  );
}
