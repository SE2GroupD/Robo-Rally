import { useEffect, useRef } from 'react';
import { reportRegisterProgress } from '../api/gameApi';

interface Report {
  roomId: string;
  round: number;
  filled: number;
}

const keyOf = (report: Report) => `${report.roomId}/${report.round}/${report.filled}`;

/**
 * Tells the server how many registers the player has filled, so the other players can see it in the player list.
 * Only the number is sent, never the cards. Reports go out one at a time and the latest count always wins, so quickly
 * placing and removing cards cannot leave an old number behind. Nothing is sent while `active` is false (no round to
 * program, or the program is already submitted).
 */
export function useRegisterProgressReport(roomId: string, round: number | null, filled: number, active: boolean) {
  const latest = useRef<Report | null>(null);
  const lastSent = useRef('');
  const sending = useRef(false);

  useEffect(() => {
    if (!active || round === null) return;
    latest.current = { roomId, round, filled };

    async function flush() {
      if (sending.current) return;
      sending.current = true;
      try {
        while (latest.current && keyOf(latest.current) !== lastSent.current) {
          const next = latest.current;
          lastSent.current = keyOf(next);
          try {
            await reportRegisterProgress(next.roomId, next.filled, next.round);
          } catch {
            // The count is only a hint for the other players: programming goes on without it.
          }
        }
      } finally {
        sending.current = false;
      }
    }
    void flush();
  }, [roomId, round, filled, active]);
}
