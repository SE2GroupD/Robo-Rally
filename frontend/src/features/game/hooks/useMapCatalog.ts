import { useEffect, useMemo, useState } from 'react';
import { fetchMaps } from '../api/gameApi';
import type { MapLayoutData } from '../types/MapLayout';

export function useMapCatalog(gameId?: string, selectedMapId?: string) {
  const [catalog, setCatalog] = useState<{ gameId?: string; maps: MapLayoutData[] } | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const maps = catalog?.gameId === gameId ? catalog?.maps : undefined;
  const needsFetch = selectedMapId === undefined || !maps?.some((map) => map.mapId === selectedMapId);
  const missingMapId = needsFetch ? (selectedMapId ?? null) : undefined;
  // Keep the request stable while room polling repeats the same selection.
  const request = useMemo(() => ({ gameId, missingMapId, retryCount }), [gameId, missingMapId, retryCount]);
  const [attempt, setAttempt] = useState<{ request: typeof request; error: string } | null>(null);

  useEffect(() => {
    if (request.missingMapId === undefined) return;

    const controller = new AbortController();
    void fetchMaps(controller.signal, request.gameId)
      .then((result) => {
        if (controller.signal.aborted) return;
        setCatalog({ gameId: request.gameId, maps: result });
        setAttempt({ request, error: '' });
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setAttempt({ request, error: 'Could not load maps. Please try again.' });
      });

    return () => controller.abort();
  }, [request]);

  const settled = attempt?.request === request;
  return {
    maps: maps ?? [],
    error: settled ? attempt.error : '',
    loading: needsFetch && !settled,
    retry: () => setRetryCount((count) => count + 1),
  };
}
