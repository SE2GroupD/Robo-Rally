import { cn } from '../../../../../utils/cn';
import { LobbyPanel } from '../lobby/LobbyPanel';
import { tileClasses } from '../lobby/tileClasses';

const PLAYER_LIMITS = [2, 3, 4, 5, 6];

interface PlayerLimitProps {
  value: number;
  /** Limits below this (the players already in the room) cannot be chosen. */
  minimum?: number;
  onChange: (maxPlayers: number) => void;
}

export function PlayerLimit({ value, minimum = 0, onChange }: PlayerLimitProps) {
  return (
    <LobbyPanel title="Player limit" hint="How many robots can join. You can change it until the battle starts.">
      <fieldset className="m-0 grid grid-cols-5 gap-2 border-0 p-0" aria-label="Player limit">
        {PLAYER_LIMITS.map((limit) => {
          const selected = value === limit;
          return (
            <button
              key={limit}
              type="button"
              aria-label={`${limit} players`}
              aria-pressed={selected}
              disabled={limit < minimum}
              onClick={() => onChange(limit)}
              className={cn('group flex flex-col items-center gap-2 px-2 py-3', tileClasses(selected))}
            >
              <span className="text-2xl font-black leading-none tabular-nums">{limit}</span>
              <span className="flex gap-1" aria-hidden="true">
                {Array.from({ length: limit }, (_, seat) => (
                  <span
                    key={seat}
                    className={cn('h-1.5 w-1.5 rounded-full', selected ? 'bg-hazard' : 'bg-white/20 group-hover:bg-white/40')}
                  />
                ))}
              </span>
            </button>
          );
        })}
      </fieldset>
    </LobbyPanel>
  );
}
