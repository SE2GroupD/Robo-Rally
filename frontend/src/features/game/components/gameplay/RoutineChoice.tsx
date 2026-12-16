import { useRef, useState } from 'react';
import { submitChoice } from '../../api/gameApi';
import type { CardType } from '../../types/CardType';
import type { PendingChoiceDto } from '../../types/GameStateDto';
import { cn } from '../../../../utils/cn';
import leftTurnImage from '../../../../assets/cards/leftTurn.png';
import move1Image from '../../../../assets/cards/move1.png';
import move2Image from '../../../../assets/cards/move2.png';
import move3Image from '../../../../assets/cards/move3.png';
import moveBackImage from '../../../../assets/cards/moveBack.png';
import rightTurnImage from '../../../../assets/cards/rightTurn.png';
import sandboxRoutineImage from '../../../../assets/cards/sandboxRoutine.png';
import uTurnImage from '../../../../assets/cards/uturn.png';
import weaselRoutineImage from '../../../../assets/cards/weaselRoutine.png';

// Every action printed on the Weasel and Sandbox Routine cards (the server says which ones a card offers).
const ACTIONS: Record<string, { label: string; image: string }> = {
  MOVE_1: { label: 'Move 1', image: move1Image },
  MOVE_2: { label: 'Move 2', image: move2Image },
  MOVE_3: { label: 'Move 3', image: move3Image },
  BACK_UP: { label: 'Back Up', image: moveBackImage },
  TURN_LEFT: { label: 'Turn Left', image: leftTurnImage },
  TURN_RIGHT: { label: 'Turn Right', image: rightTurnImage },
  U_TURN: { label: 'U-Turn', image: uTurnImage },
};

// The card that needs a choice, and what the panel asks for.
const ROUTINES: Record<string, { name: string; image: string; title: string }> = {
  WEASEL_ROUTINE: { name: 'Weasel Routine', image: weaselRoutineImage, title: 'Choose your turn' },
  SANDBOX_ROUTINE: { name: 'Sandbox Routine', image: sandboxRoutineImage, title: 'Choose your action' },
};

interface RoutineChoiceProps {
  roomId: string;
  choice: PendingChoiceDto;
  expectedRound?: number;
  disabled?: boolean;
  /** True while a pause vote is open; freezes the choice timer and prevents racing submissions. */
  pauseVoteOpen?: boolean;
  onSettled?: () => void;
}

// Shown next to the board while the round waits for this player's Weasel or Sandbox Routine.
export function RoutineChoice({
  roomId,
  choice,
  expectedRound,
  disabled = false,
  pauseVoteOpen = false,
  onSettled,
}: RoutineChoiceProps) {
  const [picked, setPicked] = useState<CardType | null>(null);
  const [error, setError] = useState('');
  const pending = useRef(false);
  const routine = choice.card ? ROUTINES[choice.card] : undefined;
  // Seven Sandbox actions don't fit beside the text like three Weasel turns, so they go below it, smaller.
  const isCompact = choice.options.length > 3;

  const choose = async (option: CardType) => {
    if (disabled || pending.current) return;
    pending.current = true;
    setPicked(option);
    setError('');
    try {
      if (choice.deadline) await submitChoice(roomId, option, expectedRound, choice.deadline);
      else await submitChoice(roomId, option, expectedRound);
    } catch {
      setError('Could not send your choice. Try again.');
      setPicked(null);
    } finally {
      pending.current = false;
      onSettled?.();
    }
  };

  // A choice for something else (e.g. a reboot facing) has its own panel; draw nothing rather than crash.
  if (!routine) return null;

  const actions = (
    <div className={cn('flex shrink-0', isCompact ? 'gap-2' : 'gap-3')}>
      {choice.options.map((option) => {
        const action = ACTIONS[option];
        const isPicked = picked === option;
        return (
          <button
            key={option}
            type="button"
            disabled={disabled || picked !== null}
            onClick={() => void choose(option)}
            className={cn(
              'group flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border-2 border-metal-dark bg-black/40',
              isCompact ? 'p-1.5' : 'p-2',
              'transition-[transform,border-color,background-color,opacity] duration-150 motion-reduce:transition-none',
              'enabled:hover:-translate-y-1 enabled:hover:border-hazard enabled:hover:bg-hazard/10 enabled:hover:shadow-[0_0_20px_rgba(246,201,69,0.35)]',
              'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard',
              'enabled:active:translate-y-0 enabled:active:scale-95 disabled:cursor-not-allowed',
              isPicked && 'border-hazard bg-hazard/15 shadow-[0_0_18px_rgba(246,201,69,0.35)]',
              picked !== null && !isPicked && 'opacity-35',
            )}
          >
            <img src={action.image} alt="" className={cn('w-auto rounded', isCompact ? 'h-16' : 'h-28')} />
            <span
              className={cn(
                'whitespace-nowrap font-black',
                isCompact ? 'text-[10px]' : 'text-xs',
                'uppercase tracking-wide text-text-light group-enabled:group-hover:text-hazard',
                isPicked && 'text-hazard',
              )}
            >
              {action.label}
            </span>
          </button>
        );
      })}
    </div>
  );

  return (
    // Sits where the (locked, empty) hand was, so the whole board stays in view while deciding.
    <dialog
      open
      aria-labelledby="routine-choice-title"
      className="routine-choice-dialog relative m-0 flex h-full min-h-0 w-full min-w-0 overflow-hidden rounded-lg border-2 border-hazard bg-[#161d23] p-0 text-text-light"
    >
      <div
        aria-hidden
        className="w-3 shrink-0 bg-[repeating-linear-gradient(135deg,var(--color-hazard)_0_10px,#14181d_10px_20px)]"
      />
      <div className="flex min-w-0 flex-1 items-center gap-5 px-5 py-3">
        <img
          src={routine.image}
          alt=""
          className="hidden h-36 w-auto shrink-0 -rotate-3 rounded shadow-[0_8px_24px_rgba(0,0,0,0.6)] ring-2 ring-hazard/70 xl:block"
        />
        <div className="min-w-0 flex-1">
          <div className={cn(isCompact && 'flex flex-wrap items-center gap-x-3')}>
            <p className="m-0 inline-block rounded bg-hazard px-2 py-0.5 text-[11px] font-black uppercase tracking-widest text-text-dark">
              {routine.name} · Register {choice.registerNumber}
            </p>
            <h2
              id="routine-choice-title"
              className={cn(
                'm-0 font-black uppercase leading-none tracking-wide text-hazard drop-shadow-[0_0_12px_rgba(246,201,69,0.45)]',
                isCompact ? 'text-2xl' : 'mt-2 text-3xl',
              )}
            >
              {routine.title}
            </h2>
          </div>
          <p className={cn('m-0 text-sm text-text-light', isCompact ? 'mt-1' : 'mt-2')}>
            It's your robot's turn. Check the board, then pick the action it performs this register.
          </p>
          {pauseVoteOpen ? (
            <output className="m-0 mt-2 block text-sm font-semibold text-hazard">
              Pause vote in progress — your choice timer is paused.
            </output>
          ) : (
            choice.presentationId &&
            !choice.deadline && <output className="m-0 mt-2 block text-sm text-text-muted">Preparing your choice…</output>
          )}
          {isCompact && <div className="mt-2">{actions}</div>}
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

        {!isCompact && actions}
      </div>
    </dialog>
  );
}
