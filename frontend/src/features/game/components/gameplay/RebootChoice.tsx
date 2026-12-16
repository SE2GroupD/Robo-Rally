import { useRef, useState } from 'react';
import { submitRebootDirection } from '../../api/gameApi';
import type { Direction } from '../../types/Board';
import type { PendingChoiceDto } from '../../types/GameStateDto';
import { cn } from '../../../../utils/cn';

const ALL_DIRECTIONS: Direction[] = ['NORTH', 'EAST', 'SOUTH', 'WEST'];

// North is up on the board, so the arrows point the way the robot will face on screen.
const DIRECTION_LABELS: Record<Direction, { label: string; arrow: string }> = {
  NORTH: { label: 'North', arrow: '↑' },
  EAST: { label: 'East', arrow: '→' },
  SOUTH: { label: 'South', arrow: '↓' },
  WEST: { label: 'West', arrow: '←' },
};

interface RebootChoiceProps {
  roomId: string;
  choice: PendingChoiceDto;
  expectedRound?: number;
  disabled?: boolean;
  pauseVoteOpen?: boolean;
  onSettled?: () => void;
}

// Shown next to the board while the round waits for this player to pick the facing of their rebooted robot.
export function RebootChoice({
  roomId,
  choice,
  expectedRound,
  disabled = false,
  pauseVoteOpen = false,
  onSettled,
}: RebootChoiceProps) {
  const [picked, setPicked] = useState<Direction | null>(null);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const directions = choice.directions?.length ? choice.directions : ALL_DIRECTIONS;

  const choose = async (direction: Direction) => {
    if (disabled || pending.current) return;
    pending.current = true;
    setPicked(direction);
    setError('');
    try {
      await submitRebootDirection(roomId, direction, expectedRound);
    } catch {
      setError('Could not send your choice. Try again.');
      setPicked(null);
    } finally {
      pending.current = false;
      onSettled?.();
    }
  };

  return (
    // Sits where the (locked, empty) hand was, so the whole board stays in view while deciding.
    <dialog
      open
      aria-labelledby="reboot-choice-title"
      className="routine-choice-dialog relative m-0 flex h-full min-h-0 w-full min-w-0 overflow-hidden rounded-lg border-2 border-hazard bg-[#161d23] p-0 text-text-light"
    >
      <div
        aria-hidden
        className="w-3 shrink-0 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,#14181d_10px_20px)]"
      />
      <div className="flex min-w-0 flex-1 items-center gap-5 px-5 py-3">
        <div className="min-w-0 flex-1">
          <p className="m-0 inline-block rounded bg-hazard px-2 py-0.5 text-[11px] font-black uppercase tracking-widest text-text-dark">
            Reboot · Register {choice.registerNumber}
          </p>
          <h2
            id="reboot-choice-title"
            className="m-0 mt-2 text-3xl font-black uppercase leading-none tracking-wide text-hazard drop-shadow-[0_0_12px_rgba(246,201,69,0.45)]"
          >
            Choose your facing
          </h2>
          <p className="m-0 mt-2 text-sm text-text-light">
            Your robot rebooted. It took 2 SPAM cards, lost its remaining registers and sits out the rest of the round. Pick the
            direction it faces.
          </p>
          {pauseVoteOpen && (
            <output className="m-0 mt-2 block text-sm font-semibold text-hazard">
              Pause vote in progress — choice will continue after the vote.
            </output>
          )}
          {picked && (
            <output className="mt-2 flex items-center gap-2 text-sm text-text-muted">
              <span className="inline-block h-2 w-2 animate-ping rounded-full bg-hazard" />
              Sending your choice…
            </output>
          )}
          {error && (
            <p role="alert" className="m-0 mt-2 text-sm text-hazard">
              {error}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-3">
          {directions.map((direction) => {
            const { label, arrow } = DIRECTION_LABELS[direction];
            const isPicked = picked === direction;
            return (
              <button
                key={direction}
                type="button"
                disabled={disabled || picked !== null}
                onClick={() => void choose(direction)}
                className={cn(
                  'group flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-metal-dark bg-black/40 p-2',
                  'transition-[transform,border-color,background-color,opacity] duration-150 motion-reduce:transition-none',
                  'enabled:hover:-translate-y-1 enabled:hover:border-hazard enabled:hover:bg-hazard/10 enabled:hover:shadow-[0_0_20px_rgba(246,201,69,0.35)]',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                  'enabled:active:translate-y-0 enabled:active:scale-95 disabled:cursor-not-allowed',
                  isPicked && 'border-hazard bg-hazard/15 shadow-[0_0_18px_rgba(246,201,69,0.35)]',
                  picked !== null && !isPicked && 'opacity-35',
                )}
              >
                <span aria-hidden="true" className="text-4xl font-black leading-none text-hazard">
                  {arrow}
                </span>
                <span
                  className={cn(
                    'text-xs font-black uppercase tracking-wide text-text-light group-enabled:group-hover:text-hazard',
                    isPicked && 'text-hazard',
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </dialog>
  );
}
