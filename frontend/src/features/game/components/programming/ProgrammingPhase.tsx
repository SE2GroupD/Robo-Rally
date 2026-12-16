import type { RecoveredHand } from '../../types/GameRecoveryResponse';
import { useRef, useState, type ReactNode } from 'react';
import { ProgramRegisters } from './register/ProgramRegisters';
import { RegisterButtons } from './register/RegisterButtons';
import { CardPiles } from './CardPiles';
import { DrawRegister } from './register/DrawRegister';
import { useProgramming } from '../../hooks/useProgramming.ts';
import { canProgramInRegister } from '../../data/registerRules.ts';
import { GameHeading } from '../gameplay/GameHeading';
import { cn } from '../../../../utils/cn';
import { playSound } from '../../hooks/useSound';

interface ProgrammingPhaseProps {
  board?: ReactNode;
  roomId: string;
  round: number | null;
  completed?: boolean;
  recoveredHand?: RecoveredHand | null;
  synchronized?: boolean;
  onSettled?: () => void;
  onCardsLocked?: () => void; // Made optional
  /** Takes the hand's place while the round needs something from the player (e.g. a Weasel or Sandbox Routine action). */
  pendingAction?: ReactNode;
  /** The register (1 to 5) the round replay is running, which lights up. */
  activeRegister?: number;
  /** Replaces the programming console while a completed match replay is open. */
  footer?: ReactNode;
}

export function ProgrammingPhase({
  board,
  roomId,
  round,
  completed = false,
  recoveredHand,
  synchronized = true,
  onSettled,
  onCardsLocked,
  pendingAction,
  activeRegister,
  footer,
}: ProgrammingPhaseProps) {
  const root = useRef<HTMLDivElement>(null);
  const {
    hand,
    registers,
    drawPileCount,
    discardPileCount,
    isLockedIn,
    isUnavailable,
    isSubmitting,
    placeCardInRegister,
    returnCardToHand,
    moveRegisterCard,
    clearProgram,
    submitProgram,
    error,
  } = useProgramming(roomId, completed ? null : round, recoveredHand, synchronized, onSettled);

  const isDisabled = completed || isLockedIn || isUnavailable || isSubmitting;
  const selectedCount = registers.filter(Boolean).length;
  const canReplace = !isDisabled && !pendingAction && selectedCount > 0 && hand.some(Boolean);
  const programmingKey = `${roomId}/${round}`;
  const [edit, setEdit] = useState<{ key: string; hand: typeof hand; index: number | null } | null>(null);
  const activeReplacement = edit?.key === programmingKey && edit.hand === hand && canReplace ? edit : null;
  if (edit && !activeReplacement) setEdit(null);
  const replacementIndex = activeReplacement?.index ?? null;

  // A card being dragged, from the hand or from a register.
  const [drag, setDrag] = useState<{ from: 'hand' | 'register'; index: number } | null>(null);
  const canDrag = !isDisabled && !pendingAction && !activeReplacement;

  const canDropOn = (target: number) => {
    if (!drag) return false;
    if (drag.from === 'hand') {
      const card = hand[drag.index];
      return !!card && canProgramInRegister(card, target);
    }
    const moving = registers[drag.index];
    const other = registers[target];
    // A swap sends the other card back to where the dragged one came from, so both must be allowed there.
    return (
      !!moving &&
      drag.index !== target &&
      canProgramInRegister(moving, target) &&
      (!other || canProgramInRegister(other, drag.index))
    );
  };

  const dropOnRegister = (target: number) => {
    if (!drag || !canDropOn(target)) return;
    if (drag.from === 'hand') placeCardInRegister(drag.index, target);
    else moveRegisterCard(drag.index, target);
    setDrag(null);
    playSound('snap');
  };

  const dropOnHand = () => {
    if (drag?.from === 'register') returnCardToHand(drag.index);
    setDrag(null);
  };

  const selectHandCard = (index: number, keyboard: boolean) => {
    if (!activeReplacement) {
      restoreFocus(() => flyIntoRegister(index), keyboard);
      return;
    }
    setEdit({ ...activeReplacement, index });
    if (keyboard)
      requestAnimationFrame(() => {
        root.current?.querySelector<HTMLButtonElement>('[aria-label="Program Register"] button:not(:disabled)')?.focus();
      });
  };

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

  // The picked card flies from its hand slot into the register, then clicks into place.
  const flyIntoRegister = (handIndex: number) => {
    const target = registers.findIndex((slot, index) => slot === null && canProgramInRegister(hand[handIndex]!, index));
    // Only a card in the hand can be picked, so its slot always holds a button.
    const source = root.current!.querySelector(`[aria-label="Hand slot ${handIndex + 1}"] button`)!.getBoundingClientRect();
    placeCardInRegister(handIndex);
    if (target === -1) return;
    requestAnimationFrame(() => {
      const card = root.current?.querySelector<HTMLElement>(`[aria-label="Program Register slot ${target + 1}"] button`);
      if (!card) return;
      if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || typeof card.animate !== 'function') {
        playSound('snap');
        return;
      }
      const end = card.getBoundingClientRect();
      const flight = card.animate(
        [
          {
            transformOrigin: 'top left',
            transform: `translate(${source.left - end.left}px, ${source.top - end.top}px) scale(${source.width / end.width}) rotate(-6deg)`,
          },
          { transformOrigin: 'top left', transform: 'none' },
        ],
        { duration: 340, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1.1)' },
      );
      flight.onfinish = () => playSound('snap');
    });
  };

  const handleSubmit = async () => {
    setEdit(null);
    if (await submitProgram()) {
      playSound('lockIn');
      onCardsLocked?.();
    }
  };

  return (
    <div
      ref={root}
      // The console grows with the window, and every card in it is sized from its height.
      className="grid min-h-0 min-w-0 grid-rows-[minmax(0,1fr)_var(--console-h)] text-white [--console-h:clamp(232px,27vh,320px)]"
    >
      <div className="game-floor relative min-h-0 min-w-0 overflow-clip" aria-label="Board area">
        <GameHeading className="pointer-events-none absolute left-4 top-4 z-20 rounded-full bg-slate-950/70 px-3 py-1.5 ring-1 ring-white/5 backdrop-blur-sm">
          Factory floor
        </GameHeading>
        {board}
        {error && (
          <p role="alert" className="absolute bottom-2 left-4 text-hazard">
            {error}
          </p>
        )}
      </div>
      {footer ?? (
        <footer
          aria-label="Programming controls"
          className="game-console relative z-10 grid min-h-0 min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-3 overflow-clip p-3"
        >
          <section
            aria-label="Program registers"
            className={cn(
              'game-panel lobby-fade-in flex min-h-0 min-w-0 flex-col gap-2 p-3 ring-1 transition-[box-shadow] duration-300',
              isLockedIn ? 'ring-emerald-400/50 shadow-[0_0_24px_rgba(52,211,153,0.2)]' : 'ring-transparent',
            )}
          >
            <header className="flex min-w-0 items-center gap-2 text-xs font-bold">
              <GameHeading className="min-w-0">
                <span className="truncate">Program registers</span>
              </GameHeading>
              <span className="shrink-0 tabular-nums text-text-muted">{selectedCount} / 5</span>
              <button
                type="button"
                aria-pressed={activeReplacement !== null}
                disabled={!canReplace}
                onClick={() => setEdit(activeReplacement ? null : { key: programmingKey, hand, index: null })}
                className="ml-auto shrink-0 rounded-md border border-hazard bg-hazard px-3 py-1.5 text-xs font-bold text-text-dark enabled:cursor-pointer enabled:hover:bg-hazard/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hazard disabled:border-white/10 disabled:bg-slate-800 disabled:text-text-muted aria-pressed:ring-2 aria-pressed:ring-cyan-300"
              >
                Replace
              </button>
            </header>
            <div className="flex min-h-0 flex-1 items-center justify-center">
              <ProgramRegisters
                cards={registers}
                disabled={isDisabled || (activeReplacement !== null && replacementIndex === null)}
                waitingIndex={isDisabled || activeReplacement ? undefined : registers.indexOf(null)}
                activeIndex={activeRegister === undefined ? undefined : activeRegister - 1}
                dragEnabled={canDrag}
                canDropOn={canDropOn}
                onCardDragStart={(index) => setDrag({ from: 'register', index })}
                onCardDragEnd={() => setDrag(null)}
                onDropCard={dropOnRegister}
                onRemoveCard={(index, keyboard) => restoreFocus(() => returnCardToHand(index), keyboard)}
                onReplaceCard={
                  replacementIndex === null
                    ? undefined
                    : (index, keyboard) => {
                        setEdit(null);
                        restoreFocus(() => placeCardInRegister(replacementIndex, index), keyboard);
                      }
                }
              />
            </div>
            <RegisterButtons
              completed={completed}
              onSubmit={handleSubmit}
              onClear={() => {
                setEdit(null);
                clearProgram();
              }}
              selectedCount={selectedCount}
              isSubmitting={isSubmitting}
              isLockedIn={isLockedIn}
              isUnavailable={isUnavailable}
            />
          </section>
          {pendingAction ?? (
            <section
              aria-label="Your hand and piles"
              className="game-panel lobby-fade-in grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)_auto] grid-rows-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 p-3 [animation-delay:80ms]"
            >
              <div className="flex min-w-0 items-center gap-3 text-xs">
                <GameHeading className="shrink-0">Your hand</GameHeading>
                <span aria-live="polite" className="truncate text-text-muted">
                  {activeReplacement
                    ? replacementIndex === null
                      ? 'Choose a card from your hand'
                      : 'Choose a filled register'
                    : `${hand.filter(Boolean).length} cards · Click or drag to a register`}
                </span>
              </div>
              <DrawRegister
                cards={hand}
                disabled={isDisabled}
                replacementIndex={activeReplacement ? replacementIndex : undefined}
                onSelectCard={selectHandCard}
                dragEnabled={canDrag}
                onCardDragStart={(index) => setDrag({ from: 'hand', index })}
                onCardDragEnd={() => setDrag(null)}
                onReturnDrop={drag?.from === 'register' ? dropOnHand : undefined}
              />
              <div className="col-start-2 row-span-2 row-start-1 flex">
                <CardPiles drawPileCount={drawPileCount} discardPileCount={discardPileCount} />
              </div>
            </section>
          )}
        </footer>
      )}
    </div>
  );
}
