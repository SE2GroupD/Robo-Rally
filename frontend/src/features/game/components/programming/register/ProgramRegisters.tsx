/* oxlint-disable jsx-a11y/no-noninteractive-element-interactions -- dragging is a mouse extra; clicking still does everything */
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
  /** Whether filled registers can be picked up and dragged. */
  dragEnabled?: boolean;
  /** Whether the card being dragged may be dropped on this register, which then lights up. */
  canDropOn?: (registerIndex: number) => boolean;
  onCardDragStart?: (registerIndex: number) => void;
  onCardDragEnd?: () => void;
  onDropCard?: (registerIndex: number) => void;
  className?: string;
}

export function ProgramRegisters({
  cards = [],
  disabled = false,
  waitingIndex,
  activeIndex,
  onRemoveCard,
  onReplaceCard,
  dragEnabled = false,
  canDropOn,
  onCardDragStart,
  onCardDragEnd,
  onDropCard,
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
          draggable={dragEnabled && !!cards[index]}
          onDragStart={(event) => {
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', String(index)); // Firefox only starts a drag when data is set.
            onCardDragStart?.(index);
          }}
          onDragEnd={onCardDragEnd}
          onDragOver={(event) => {
            if (!canDropOn?.(index)) return;
            event.preventDefault(); // Allows the drop.
            event.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(event) => {
            event.preventDefault();
            onDropCard?.(index);
          }}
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
                canDropOn?.(index) && 'ring-2 ring-cyan-300/70',
              )}
            >
              {cards[index] ? (
                <ProgrammingCard
                  type={cards[index]}
                  disabled={disabled}
                  actionLabel={onReplaceCard ? `Replace register ${index + 1}: ${CARD_LABELS[cards[index]]}` : undefined}
                  onClick={(event) => (onReplaceCard ?? onRemoveCard)?.(index, event.detail === 0)}
                />
              ) : null}
            </RegisterSlot>
          </div>
        </li>
      ))}
    </ol>
  );
}
