import { useCallback, useState } from 'react';

/**
 * A room that starts while the player is watching the lobby shows the countdown before the game opens;
 * a room that had already started when the page opened (such as after a refresh) goes straight in.
 */
export function useStartCountdown(status: 'WAITING' | 'STARTED' | undefined) {
  const [startedOnOpen] = useState(status === 'STARTED');
  const [finished, setFinished] = useState(false);
  const finish = useCallback(() => setFinished(true), []);
  const started = status === 'STARTED';
  return {
    counting: started && !startedOnOpen && !finished,
    enterGame: started && (startedOnOpen || finished),
    finish,
  };
}
