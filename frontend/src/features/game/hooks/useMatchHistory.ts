import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchMatchHistory } from '../api/historyApi';
import type { MatchHistoryItem } from '../types/MatchHistory';

export function useMatchHistory() {
  const [history, setHistory] = useState<MatchHistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');
  const mounted = useRef(true);

  const loadHistory = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setError('');
    try {
      const data = await fetchMatchHistory(signal);
      if (mounted.current && !signal?.aborted) {
        setHistory(data);
      }
    } catch (err) {
      if (mounted.current && !signal?.aborted) {
        setError(err instanceof Error ? err.message : 'Could not load match history.');
      }
    } finally {
      if (mounted.current && !signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    void Promise.resolve().then(() => loadHistory(controller.signal));
    return () => {
      mounted.current = false;
      controller.abort();
    };
  }, [loadHistory]);

  return {
    history,
    isLoading,
    error,
    refresh: () => void loadHistory(),
  };
}
