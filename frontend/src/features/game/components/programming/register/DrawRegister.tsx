import type { CSSProperties } from 'react';
import { RegisterSlot } from './RegisterSlot';
import { ProgrammingCard } from '../ProgrammingCard';
import type { CardType } from '../../../types/CardType';

interface DrawRegisterProps {
  cards: readonly (CardType | null)[];
  disabled: boolean;
  onSelectCard: (handIndex: number, keyboard: boolean) => void;
}

export function DrawRegister({ cards, disabled, onSelectCard }: DrawRegisterProps) {
  return (
    <div className="min-h-0 min-w-0 flex-1 overflow-x-auto overflow-y-hidden">
      <h2 className="sr-only">Your Hand</h2>
      <ol aria-label="Programming Hand" className="m-0 flex h-full list-none items-center justify-center-safe gap-1 px-2 py-2">
        {Array.from({ length: 9 }, (_, index) => (
          <li
            className="relative h-24 w-16 shrink-0 hover:z-20 focus-within:z-20 xl:h-[108px] xl:w-[72px]"
            key={index}
            aria-label={`Hand slot ${index + 1}`}
            // The hand fans out in a gentle arc, like cards held in a hand.
            style={
              {
                '--deal-delay': `${index * 45}ms`,
                rotate: `${(index - 4) * 2}deg`,
                translate: `0 ${(index - 4) ** 2 * 1.2}px`,
              } as CSSProperties
            }
          >
            {/* An emptied slot fades back so the remaining cards stand out. */}
            <RegisterSlot size="fill" className={cards[index] ? undefined : 'opacity-25 grayscale'}>
              {cards[index] ? (
                <ProgrammingCard
                  variant="hand"
                  type={cards[index]}
                  disabled={disabled}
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
