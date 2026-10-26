import { useState } from 'react';
import { submitChoice } from '../../api/gameApi';
import type { CardType } from '../../types/CardType';
import type { PendingChoiceDto } from '../../types/GameStateDto';
import { ProgrammingCard } from '../programming/ProgrammingCard';

interface WeaselChoiceProps {
  roomId: string;
  choice: PendingChoiceDto;
}

// Shown over the board while the round waits for this player's Weasel Routine turn.
export function WeaselChoice({ roomId, choice }: WeaselChoiceProps) {
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  const choose = async (option: CardType) => {
    setSending(true);
    setError('');
    try {
      await submitChoice(roomId, option);
    } catch {
      setError('Could not send your choice. Try again.');
      setSending(false);
    }
  };

  return (
    // Non-modal on purpose: the player can still look at the board while deciding.
    <dialog
      open
      aria-labelledby="weasel-choice-title"
      className="absolute inset-x-0 top-12 z-30 mx-auto w-[min(28rem,calc(100%-2rem))] rounded border border-hazard/60 bg-factory-bg/95 p-4 text-center shadow-2xl backdrop-blur-sm"
    >
      <p className="m-0 text-[10px] font-bold uppercase tracking-widest text-hazard">
        Weasel Routine · Register {choice.registerNumber}
      </p>
      <h2 id="weasel-choice-title" className="m-0 mt-1 text-lg font-black uppercase">
        Choose your turn
      </h2>
      <div className="mt-3 flex justify-center gap-3">
        {choice.options.map((option) => (
          <div key={option} className="h-28 w-20">
            <ProgrammingCard type={option} disabled={sending} onClick={() => void choose(option)} />
          </div>
        ))}
      </div>
      {sending && <output className="mt-2 block text-xs text-text-muted">Sending your choice…</output>}
      {error && (
        <p role="alert" className="m-0 mt-2 text-sm text-hazard">
          {error}
        </p>
      )}
    </dialog>
  );
}
