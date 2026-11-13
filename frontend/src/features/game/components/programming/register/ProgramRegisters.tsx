import { RegisterSlot } from './RegisterSlot';
import { ProgrammingCard } from '../ProgrammingCard';
import type { CardType } from '../../../types/CardType';
import { CARD_LABELS } from '../../../data/cardLabels';
import { cn } from '../../../../../utils/cn';

interface ProgramRegistersProps {
  cards?: readonly (CardType | null)[];
  disabled?: boolean;
  /** The empty register the next card will go into, which pulses. */
  waitingIndex?: number;
  /** The register being run in the replay, which lights up; earlier ones have already run. */
  activeIndex?: number;
  onRemoveCard?: (registerIndex: number, keyboard: boolean) => void;
  onReplaceCard?: (registerIndex: number, keyboard: boolean) => void;
  onMoveCard?: (registerIndex: number, keyboard: boolean) => void;
  moveSourceIndex?: number | null;
  className?: string;
}

export function ProgramRegisters({
  cards = [],
  disabled = false,
  waitingIndex,
  activeIndex,
  onRemoveCard,
  onReplaceCard,
  onMoveCard,
  moveSourceIndex = null,
  className,
}: ProgramRegistersProps) {
  return (
    <ol aria-label="Program Register" className={cn('m-0 flex list-none items-end justify-center gap-2 p-0', className)}>
      {Array.from({ length: 5 }, (_, index) => (
        <li
          aria-current={index === activeIndex ? 'step' : undefined}
          className={cn(
            'relative flex w-[calc((var(--console-h,232px)-150px)*2/3)] shrink-0 flex-col transition-opacity duration-300 hover:z-20 focus-within:z-20',
            activeIndex !== undefined && index < activeIndex && 'opacity-45',
          )}
          key={index}
          aria-label={`Program Register slot ${index + 1}`}
        >
          <span aria-hidden="true" className="mb-1.5 flex justify-center">
            <span
              className={cn(
                'flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-black tabular-nums',
                index === activeIndex
                  ? 'scale-125 bg-hazard text-text-dark shadow-[0_0_14px_rgba(246,201,69,0.9)]'
                  : cards[index]
                    ? 'bg-hazard text-text-dark shadow-[0_0_8px_rgba(246,201,69,0.5)]'
                    : 'bg-slate-800 text-metal ring-1 ring-white/10',
              )}
            >
              {index + 1}
            </span>
          </span>
          <div className="h-[calc(var(--console-h,232px)-150px)]">
            <RegisterSlot
              size="fill"
              placeholder={index + 1}
              className={cn(
                index === waitingIndex && 'game-slot-waiting border-hazard/40',
                index === activeIndex && 'game-card-flip shadow-[0_0_0_2px_rgba(246,201,69,0.9),0_0_24px_rgba(246,201,69,0.6)]',
              )}
            >
              {cards[index] ? (
                <ProgrammingCard
                  type={cards[index]}
                  disabled={disabled}
                  selected={onMoveCard ? index === moveSourceIndex : undefined}
                  actionLabel={
                    onMoveCard
                      ? `Register ${index + 1}: ${CARD_LABELS[cards[index]]}`
                      : onReplaceCard
                        ? `Replace register ${index + 1}: ${CARD_LABELS[cards[index]]}`
                        : undefined
                  }
                  onClick={(event) => (onMoveCard ?? onReplaceCard ?? onRemoveCard)?.(index, event.detail === 0)}
                />
              ) : onMoveCard && moveSourceIndex !== null ? (
                <button
                  type="button"
                  aria-label={`Register ${index + 1}: Empty`}
                  disabled={disabled}
                  onClick={(event) => onMoveCard(index, event.detail === 0)}
                  className="h-full w-full cursor-pointer rounded-md border border-dashed border-cyan-300/60 bg-slate-950/80 text-xs text-text-light hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-cyan-300"
                >
                  Empty
                </button>
              ) : null}
            </RegisterSlot>
          </div>
        </li>
      ))}
    </ol>
  );
}
