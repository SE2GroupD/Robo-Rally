import type { CSSProperties } from 'react';
import { RegisterSlot } from './RegisterSlot';
import { ProgrammingCard } from '../ProgrammingCard';
import type { CardType } from '../../../types/CardType';

interface DrawRegisterProps {
  cards: readonly (CardType | null)[];
  disabled: boolean;
  replacementIndex?: number | null;
  onSelectCard: (handIndex: number, keyboard: boolean) => void;
}

export function DrawRegister({ cards, disabled, replacementIndex, onSelectCard }: DrawRegisterProps) {
  return (
    <div className="@container-size min-h-0 min-w-0">
      <h2 className="sr-only">Your Hand</h2>
      <ol aria-label="Programming Hand" className="m-0 flex h-full list-none items-center justify-center gap-1.5 px-4 pt-4 pb-5">
        {Array.from({ length: 9 }, (_, index) => (
          <li
            // Nine cards always fit, fan and hover lift included: as wide as the row allows, as tall as the console allows.
            className="relative aspect-2/3 w-[min(calc((100cqw-80px)/9),calc((100cqh-36px)*2/3))] shrink-0 hover:z-20 focus-within:z-20"
            key={index}
            aria-label={`Hand slot ${index + 1}`}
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
