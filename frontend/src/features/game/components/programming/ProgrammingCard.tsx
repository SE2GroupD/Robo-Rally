import type { MouseEvent } from 'react';
import { type CardType } from '../../types/CardType'; // Adjust path as needed
import { cn } from '../../../../utils/cn';
import { CARD_LABELS, isDamageCard } from '../../data/cardLabels.ts';
import againImage from '../../../../assets/cards/again.png';
import leftTurnImage from '../../../../assets/cards/leftTurn.png';
import move1Image from '../../../../assets/cards/move1.png';
import move2Image from '../../../../assets/cards/move2.png';
import move3Image from '../../../../assets/cards/move3.png';
import moveBackImage from '../../../../assets/cards/moveBack.png';
import powerUpImage from '../../../../assets/cards/powerUp.png';
import rightTurnImage from '../../../../assets/cards/rightTurn.png';
import sandboxRoutineImage from '../../../../assets/cards/sandboxRoutine.png';
import spamImage from '../../../../assets/cards/spam.png';
import uTurnImage from '../../../../assets/cards/uturn.png';
import weaselRoutineImage from '../../../../assets/cards/weaselRoutine.png';

interface ProgrammingCardProps {
  type: CardType;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
  variant?: 'hand' | 'program';
}

export function ProgrammingCard({ type, onClick, disabled, variant = 'program' }: ProgrammingCardProps) {
  // A card without artwork falls back to a text card.
  const cardImages: Partial<Record<CardType, string>> = {
    MOVE_1: move1Image,
    MOVE_2: move2Image,
    MOVE_3: move3Image,
    BACK_UP: moveBackImage,
    TURN_LEFT: leftTurnImage,
    TURN_RIGHT: rightTurnImage,
    U_TURN: uTurnImage,
    POWER_UP: powerUpImage,
    AGAIN: againImage,
    WEASEL_ROUTINE: weaselRoutineImage,
    SANDBOX_ROUTINE: sandboxRoutineImage,
    SPAM: spamImage,
  };

  const label = CARD_LABELS[type];
  const isDamage = isDamageCard(type);
  const image = cardImages[type];

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      data-damage={isDamage ? 'true' : undefined}
      className={cn(
        'pointer-events-auto flex h-full w-full min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300',
        image ? 'bg-transparent p-1' : 'border-2 p-2 text-center font-bold',
        // Artwork is left alone; a thin red ring is what marks a damage card in the hand and the registers.
        image && isDamage && 'ring-2 ring-red-600/80',
        !image && (isDamage ? 'border-red-600 bg-red-100 text-red-800' : 'border-blue-600 bg-slate-100 text-blue-900'),
        'game-card-sheen relative transition-[scale,translate,filter] duration-200 ease-out motion-reduce:transition-none',
        'enabled:cursor-pointer enabled:hover:scale-115 enabled:focus-visible:scale-115 enabled:hover:drop-shadow-[0_0_10px_rgba(246,201,69,0.6)] enabled:focus-visible:drop-shadow-[0_0_10px_rgba(246,201,69,0.6)]',
        variant === 'hand'
          ? 'game-card-deal origin-center enabled:hover:-translate-y-2 enabled:focus-visible:-translate-y-2'
          : 'origin-bottom',
        disabled && 'cursor-not-allowed brightness-75 saturate-50',
      )}
    >
      {image ? (
        <img src={image} alt={CARD_LABELS[type]} className="h-full w-full object-contain" />
      ) : (
        <>
          {isDamage && (
            <span className="mb-1 rounded bg-red-700 px-1.5 text-[9px] font-black uppercase leading-4 tracking-widest text-white">
              Damage
            </span>
          )}
          <span className="text-sm">{CARD_LABELS[type]}</span>
        </>
      )}
    </button>
  );
}
