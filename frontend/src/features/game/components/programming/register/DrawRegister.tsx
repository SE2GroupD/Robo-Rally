/* oxlint-disable jsx-a11y/no-noninteractive-element-interactions -- dragging is a mouse extra; clicking still does everything */
import type { CSSProperties } from 'react';
import { RegisterSlot } from './RegisterSlot';
import { ProgrammingCard } from '../ProgrammingCard';
import type { CardType } from '../../../types/CardType';

interface DrawRegisterProps {
  cards: readonly (CardType | null)[];
  disabled: boolean;
  replacementIndex?: number | null;
  onSelectCard: (handIndex: number, keyboard: boolean) => void;
  dragEnabled?: boolean;
  onCardDragStart?: (handIndex: number) => void;
  onCardDragEnd?: () => void;
  /** Set while a register card is being dragged, so it can be dropped back into the hand. */
  onReturnDrop?: () => void;
}

export function DrawRegister({
  cards,
  disabled,
  replacementIndex,
  onSelectCard,
  dragEnabled = false,
  onCardDragStart,
  onCardDragEnd,
  onReturnDrop,
}: DrawRegisterProps) {
  return (
    <div className="@container-size min-h-0 min-w-0">
      <h2 className="sr-only">Your Hand</h2>
      <ol
        aria-label="Programming Hand"
        className="m-0 flex h-full list-none items-center justify-center gap-1.5 px-4 pt-4 pb-5"
        onDragOver={onReturnDrop ? (event) => event.preventDefault() : undefined}
        onDrop={
          onReturnDrop
            ? (event) => {
                event.preventDefault();
                onReturnDrop();
              }
            : undefined
        }
      >
        {Array.from({ length: 9 }, (_, index) => (
          <li
            // Nine cards always fit, fan and hover lift included: as wide as the row allows, as tall as the console allows.
            className="relative aspect-2/3 w-[min(calc((100cqw-80px)/9),calc((100cqh-36px)*2/3))] shrink-0 hover:z-20 focus-within:z-20"
            key={index}
            aria-label={`Hand slot ${index + 1}`}
            draggable={dragEnabled && !!cards[index]}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData('text/plain', String(index)); // Firefox only starts a drag when data is set.
              onCardDragStart?.(index);
            }}
            onDragEnd={onCardDragEnd}
            // The hand fans out in a gentle arc, like cards held in a hand.
            style={
              {
                '--deal-delay': `${index * 45}ms`,
                rotate: `${(index - 4) * 1.5}deg`,
                translate: `0 ${(index - 4) ** 2 * 0.6}px`,
              } as CSSProperties
            }
          >
            <RegisterSlot size="fill" className={cards[index] ? undefined : 'opacity-50'}>
              {cards[index] ? (
                <ProgrammingCard
                  variant="hand"
                  type={cards[index]}
                  disabled={disabled}
                  selected={replacementIndex === undefined ? undefined : replacementIndex === index}
                  onClick={(event) => onSelectCard(index, event.detail === 0)}
                />
              ) : null}
            </RegisterSlot>
          </li>
        ))}
      </ol>
    </div>
  );
}
