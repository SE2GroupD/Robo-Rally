import { useRef, type ReactNode } from 'react';
import { ProgramRegisters } from './register/ProgramRegisters';
import { RegisterButtons } from './register/RegisterButtons';
import { CardPiles } from './CardPiles';
import { DrawRegister } from './register/DrawRegister';
import { useProgramming } from '../../hooks/useProgramming';
import { GameHeading } from '../gameplay/GameHeading';
import { cn } from '../../../../utils/cn';

interface ProgrammingPhaseProps {
  board?: ReactNode;
  roomId: string;
  round: number | null;
  completed?: boolean;
  onCardsLocked?: () => void; // Made optional
  /** Takes the hand's place while the round needs something from the player (e.g. a Weasel or Sandbox Routine action). */
  pendingAction?: ReactNode;
}

export function ProgrammingPhase({
  board,
  roomId,
  round,
  completed = false,
  onCardsLocked,
  pendingAction,
}: ProgrammingPhaseProps) {
  const root = useRef<HTMLDivElement>(null);
  const {
    hand,
    registers,
    drawPileCount,
    discardPileCount,
    isLockedIn,
    isSubmitting,
    placeCardInRegister,
    returnCardToHand,
    clearProgram,
    submitProgram,
  } = useProgramming(roomId, completed ? null : round);

  const isDisabled = completed || isLockedIn || isSubmitting;
  const selectedCount = registers.filter(Boolean).length;

  const restoreFocus = (action: () => void, keyboard: boolean) => {
    action();
    if (keyboard)
      requestAnimationFrame(() => {
        const target =
          root.current?.querySelector<HTMLButtonElement>('[aria-label="Programming Hand"] button:not(:disabled)') ??
          root.current?.querySelector<HTMLButtonElement>('[aria-label="Program Register"] button:not(:disabled)');
        target?.focus();
      });
  };

  const handleSubmit = () => {
    submitProgram();
    onCardsLocked?.(); // Safe optional call
  };

  return (
    <div ref={root} className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_256px] text-white">
      <div className="game-floor relative min-h-0 min-w-0 overflow-hidden" aria-label="Board area">
        <GameHeading className="pointer-events-none absolute left-4 top-4 z-20 rounded-full bg-slate-950/70 px-3 py-1.5 ring-1 ring-white/5 backdrop-blur-sm">
          Factory floor
        </GameHeading>
        {board}
      </div>
      <footer
        aria-label="Programming controls"
        className="relative z-10 grid min-h-0 min-w-0 grid-cols-[336px_minmax(0,1fr)] gap-3 border-t border-white/5 bg-slate-950/75 p-3 shadow-[0_-12px_30px_rgba(0,0,0,0.5)] backdrop-blur-md xl:grid-cols-[424px_minmax(0,1fr)]"
      >
        <section
          aria-label="Program registers"
          className={cn(
            'lobby-fade-in flex min-h-0 min-w-0 flex-col rounded-xl bg-slate-900/60 p-3 ring-1 transition-[box-shadow] duration-300',
            'shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_30px_rgba(0,0,0,0.35)]',
            isLockedIn ? 'ring-emerald-400/50 shadow-[0_0_24px_rgba(52,211,153,0.2)]' : 'ring-white/5',
          )}
        >
          <div className="flex items-center gap-3 text-xs font-bold">
            <GameHeading>Program registers</GameHeading>
            <span className="tabular-nums text-text-muted">{selectedCount} / 5</span>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <ProgramRegisters
              cards={registers}
              disabled={isDisabled}
              waitingIndex={isDisabled ? undefined : registers.indexOf(null)}
              onRemoveCard={(index, keyboard) => restoreFocus(() => returnCardToHand(index), keyboard)}
            />
          </div>
          <RegisterButtons
            completed={completed}
            onSubmit={handleSubmit}
            onClear={clearProgram}
            selectedCount={selectedCount}
            isSubmitting={isSubmitting}
            isLockedIn={isLockedIn}
          />
        </section>
        {pendingAction ?? (
          <section
            aria-label="Your hand and piles"
            className="lobby-fade-in flex min-h-0 min-w-0 flex-col rounded-xl bg-slate-900/60 p-3 ring-1 ring-white/5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_10px_30px_rgba(0,0,0,0.35)] [animation-delay:80ms]"
          >
            <div className="flex min-w-0 items-center gap-3 text-xs">
              <GameHeading className="shrink-0">Your hand</GameHeading>
              <span className="truncate text-text-muted">{hand.filter(Boolean).length} cards · Select to fill a register</span>
            </div>
            <DrawRegister
              cards={hand}
              disabled={isDisabled}
              onSelectCard={(index, keyboard) => restoreFocus(() => placeCardInRegister(index), keyboard)}
            />
            <CardPiles drawPileCount={drawPileCount} discardPileCount={discardPileCount} />
          </section>
        )}
      </footer>
    </div>
  );
}
