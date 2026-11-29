import { useEffect, useRef } from 'react';
import { saveProgramDraft } from '../api/gameApi';
import type { CardType } from '../types/CardType';

interface Report {
  roomId: string;
  round: number;
  registers: (CardType | null)[];
}

const keyOf = (report: Report) => `${report.roomId}/${report.round}/${JSON.stringify(report.registers)}`;

/**
 * Saves the private five-slot draft in order, with only its count broadcast to other players.
 * Reports go out one at a time so older drafts cannot overwrite newer ones.
 */
export function useRegisterProgressReport(roomId: string, round: number | null, registers: (CardType | null)[], active: boolean) {
  const latest = useRef<Report | null>(null);
  const lastSent = useRef('');
  const sending = useRef(false);
  const serializedRegisters = JSON.stringify(registers);

  useEffect(
    () => () => {
      latest.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!active || round === null) {
      latest.current = null;
      return;
    }
    latest.current = { roomId, round, registers: JSON.parse(serializedRegisters) as (CardType | null)[] };
    let retry: ReturnType<typeof setTimeout> | undefined;

    async function flush() {
      if (sending.current) return;
      sending.current = true;
      try {
        while (latest.current && keyOf(latest.current) !== lastSent.current) {
          const next = latest.current;
          try {
            await saveProgramDraft(next.roomId, next.registers, next.round);
            lastSent.current = keyOf(next);
          } catch {
            if (latest.current) retry = setTimeout(() => void flush(), 500);
            break;
          }
        }
      } finally {
        sending.current = false;
      }
    }
    void flush();
    return () => clearTimeout(retry);
  }, [roomId, round, serializedRegisters, active]);
}
