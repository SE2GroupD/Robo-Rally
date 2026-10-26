import { useState } from 'react';
import { submitChoice } from '../../api/gameApi';
import type { CardType } from '../../types/CardType';
import type { PendingChoiceDto } from '../../types/GameStateDto';
import { cn } from '../../../../utils/cn';
import leftTurnImage from '../../../../assets/cards/leftTurn.png';
import rightTurnImage from '../../../../assets/cards/rightTurn.png';
import uTurnImage from '../../../../assets/cards/uturn.png';
import weaselRoutineImage from '../../../../assets/cards/weaselRoutine.png';

// The three actions printed on the Weasel Routine card (the only options the server offers).
const TURNS: Record<string, { label: string; image: string }> = {
  TURN_LEFT: { label: 'Turn Left', image: leftTurnImage },
  TURN_RIGHT: { label: 'Turn Right', image: rightTurnImage },
  U_TURN: { label: 'U-Turn', image: uTurnImage },
};

interface WeaselChoiceProps {
  roomId: string;
  choice: PendingChoiceDto;
}

// Shown over the board while the round waits for this player's Weasel Routine turn.
export function WeaselChoice({ roomId, choice }: WeaselChoiceProps) {
  const [picked, setPicked] = useState<CardType | null>(null);
  const [error, setError] = useState('');

  const choose = async (option: CardType) => {
    setPicked(option);
    setError('');
    try {
      await submitChoice(roomId, option);
    } catch {
      setError('Could not send your choice. Try again.');
      setPicked(null);
    }
  };

  return (
    // Dims the board so the choice can't be missed, but leaves it visible.
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/65 p-4 backdrop-blur-[2px]">
      {/* Non-modal on purpose: the rest of the page (players, status) stays usable. */}
      <dialog
        open
        aria-labelledby="weasel-choice-title"
        className="weasel-choice-dialog relative m-0 w-[min(40rem,100%)] overflow-hidden rounded-xl border-2 border-hazard bg-[#161d23] p-0 text-text-light"
      >
        <div aria-hidden className="h-2.5 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,#14181d_10px_20px)]" />
        <header className="flex items-center gap-5 px-6 pt-5">
          <img
            src={weaselRoutineImage}
            alt=""
            className="hidden h-32 w-auto shrink-0 -rotate-3 rounded shadow-[0_8px_24px_rgba(0,0,0,0.6)] ring-2 ring-hazard/70 sm:block"
          />
          <div className="min-w-0 text-left">
            <p className="m-0 inline-block rounded bg-hazard px-2 py-0.5 text-[11px] font-black uppercase tracking-widest text-text-dark">
              Weasel Routine · Register {choice.registerNumber}
            </p>
            <h2
              id="weasel-choice-title"
              className="m-0 mt-2 text-4xl font-black uppercase leading-none tracking-wide text-hazard drop-shadow-[0_0_12px_rgba(246,201,69,0.45)]"
            >
              Choose your turn
            </h2>
            <p className="m-0 mt-2 text-base text-text-light">
              It's your robot's turn. Pick the action it performs this register.
            </p>
          </div>
        </header>

        <div className="grid grid-cols-3 gap-4 px-6 py-5">
          {choice.options.map((option) => {
            const turn = TURNS[option];
            const isPicked = picked === option;
            return (
              <button
                key={option}
                type="button"
                disabled={picked !== null}
                onClick={() => void choose(option)}
                className={cn(
                  'group flex cursor-pointer flex-col items-center gap-2 rounded-lg border-2 border-metal-dark bg-black/40 p-3',
                  'transition-[transform,border-color,background-color,opacity] duration-150 motion-reduce:transition-none',
                  'enabled:hover:-translate-y-1.5 enabled:hover:border-hazard enabled:hover:bg-hazard/10 enabled:hover:shadow-[0_0_20px_rgba(246,201,69,0.35)]',
                  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
                  'enabled:active:translate-y-0 enabled:active:scale-95 disabled:cursor-not-allowed',
                  isPicked && 'border-hazard bg-hazard/15 shadow-[0_0_18px_rgba(246,201,69,0.35)]',
                  picked !== null && !isPicked && 'opacity-35',
                )}
              >
                <img src={turn.image} alt="" className="h-32 w-auto rounded" />
                <span
                  className={cn(
                    'text-sm font-black uppercase tracking-wide text-text-light group-enabled:group-hover:text-hazard',
                    isPicked && 'text-hazard',
                  )}
                >
                  {turn.label}
                </span>
              </button>
            );
          })}
        </div>

        {(picked || error) && (
          <footer className="border-t border-metal-dark/60 px-6 py-3 text-sm">
            {picked && (
              <output className="flex items-center gap-2 text-text-muted">
                <span className="inline-block h-2 w-2 animate-ping rounded-full bg-hazard" />
                Sending your choice…
              </output>
            )}
            {error && (
              <p role="alert" className="m-0 text-hazard">
                {error}
              </p>
            )}
          </footer>
        )}
      </dialog>
    </div>
  );
}
