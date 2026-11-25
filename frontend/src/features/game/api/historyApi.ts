import { API_BASE_URL, getValidToken } from './apiClient';
import type { MatchHistoryItem, MatchReplayData } from '../types/MatchHistory';

export async function fetchMatchHistory(signal?: AbortSignal): Promise<MatchHistoryItem[]> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL?.replace(/\/$/, '')}/history`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
    signal,
  });

  if (!response.ok) {
    throw new Error('Failed to load match history.');
  }

  return response.json();
}

export async function fetchMatchReplay(matchId: string, signal?: AbortSignal): Promise<MatchReplayData> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL?.replace(/\/$/, '')}/history/${encodeURIComponent(matchId)}/replay`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });

  if (response.status === 404) throw new Error('This replay is unavailable. It may be from an older match.');
  if (!response.ok) throw new Error('Failed to load this match replay.');
  return response.json();
}
