import { useEffect, useRef, useState } from 'react';
import type { CheckpointProgressDto } from '../types/GameStateDto';
import { playSound } from './useSound';

const BURST_MS = 1800;

/** Players who just reached a checkpoint, for a short celebration on the board. */
export function useCheckpointBursts(progress: readonly CheckpointProgressDto[] | undefined) {
  const [celebrating, setCelebrating] = useState<ReadonlySet<string>>(new Set());
  const reached = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    if (!progress) return;
    const previous = reached.current;
    reached.current = new Map(progress.map((entry) => [entry.playerId, entry.completedCheckpoints.length]));
    // The first progress seen is where the game already stands, not something new to celebrate.
    if (!previous) return;
    const newcomers = progress
      .filter((entry) => entry.completedCheckpoints.length > (previous.get(entry.playerId) ?? 0))
      .map((entry) => entry.playerId);
    if (!newcomers.length) return;
    playSound('checkpoint');
    setCelebrating((current) => new Set([...current, ...newcomers]));
    const timer = setTimeout(
      () => setCelebrating((current) => new Set([...current].filter((id) => !newcomers.includes(id)))),
      BURST_MS,
    );
    return () => clearTimeout(timer);
  }, [progress]);

  return celebrating;
}
