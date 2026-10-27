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
    <div className="@container-size min-h-0 min-w-0 overflow-hidden">
      <h2 className="sr-only">Your Hand</h2>
      <ol aria-label="Programming Hand" className="m-0 flex h-full list-none items-center justify-center gap-1.5 p-0">
        {Array.from({ length: 9 }, (_, index) => (
          <li
            // Nine cards always fit: as wide as the row allows, as tall as the console allows.
            className="relative aspect-2/3 w-[min(calc((100cqw-48px)/9),calc((100cqh-28px)*2/3))] shrink-0 hover:z-20 focus-within:z-20"
            key={index}
            aria-label={`Hand slot ${index + 1}`}
            // The hand fans out in a gentle arc, like cards held in a hand.
            style={
              {
                '--deal-delay': `${index * 45}ms`,
                rotate: `${(index - 4) * 2}deg`,
                translate: `0 ${(index - 4) ** 2 * 0.8}px`,
              } as CSSProperties
            }
          >
            <RegisterSlot size="fill" className={cards[index] ? undefined : 'opacity-50'}>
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
