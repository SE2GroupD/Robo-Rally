import type { JoinedRoom } from '../../api/roomApi';
import type { BoardStateDto } from '../../types/GameStateDto';

// What the round asks of a player holding each interactive card.
const CHOICE_PROMPTS: Record<string, { yours: string; theirs: string }> = {
  WEASEL_ROUTINE: { yours: 'Choose your Weasel Routine turn', theirs: 'to pick a turn' },
  SANDBOX_ROUTINE: { yours: 'Choose your Sandbox Routine action', theirs: 'to pick an action' },
};

interface RoundStatusProps {
  state: BoardStateDto;
  players: JoinedRoom['players'];
  currentPlayerId: string;
  isReplaying: boolean;
}

export function RoundStatus({ state, players, currentPlayerId, isReplaying }: RoundStatusProps) {
  if (isReplaying) {
    return (
      <section
        aria-live="polite"
        className="rounded-full border border-slate-700 bg-slate-950/90 px-4 py-1.5 text-sm text-slate-200 shadow-lg"
      >
        <span className="font-black text-cyan-300">Round {state.lastResolution?.round}</span>
        <span className="mx-2 text-slate-500">•</span>
        Resolving moves…
      </section>
    );
  }

  if (state.winner) {
    return (
      <section
        aria-live="polite"
        className="rounded border border-metal-light bg-slate-950/90 px-4 py-1.5 text-sm text-metal-light"
      >
        Match complete
      </section>
    );
  }

  if (state.pendingChoices.length > 0) {
    const choosing = players.filter((player) => state.pendingChoices.some((choice) => choice.playerId === player.playerId));
    const isYourChoice = choosing.some((player) => player.playerId === currentPlayerId);
    // Robots take their turns one at a time, so the round only ever waits on one card.
    const prompt = CHOICE_PROMPTS[state.pendingChoices[0].card];
    return (
      <section
        aria-live="polite"
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-sm text-slate-200 shadow-lg backdrop-blur-sm"
      >
        <span className="font-black text-cyan-300">Round {state.round}</span>
        <span className="text-slate-500">•</span>
        {isYourChoice ? (
          <span className="font-black text-cyan-300">{prompt.yours}</span>
        ) : (
          <>
            <span className="text-slate-300">Waiting for</span>
            <span className="min-w-0 break-words font-medium text-white">
              {choosing.map((player) => player.playerName).join(', ')}
            </span>
            <span className="text-slate-300">{prompt.theirs}</span>
          </>
        )}
      </section>
    );
  }

  const waitingFor = players.filter((player) => !state.lockedInPlayerIds.includes(player.playerId));
  const isYourTurn = waitingFor.some((player) => player.playerId === currentPlayerId);

  return (
    <section
      aria-live="polite"
      className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/80 bg-slate-950/85 px-3 py-1.5 text-sm text-slate-200 shadow-lg backdrop-blur-sm"
    >
      <span className="font-black text-cyan-300">Round {state.round}</span>
      <span className="text-slate-500">•</span>
      {isYourTurn ? (
        <>
          <span className="font-black text-cyan-300">Your turn</span>
          <span className="text-slate-300">Choose 5 cards</span>
        </>
      ) : waitingFor.length > 0 ? (
        <>
          <span className="text-slate-300">Waiting for</span>
          <span className="min-w-0 break-words font-medium text-white">
            {waitingFor.map((player) => player.playerName).join(', ')}
          </span>
        </>
      ) : (
        <span className="text-slate-300">All players are ready</span>
      )}
    </section>
  );
}
