import { API_BASE_URL, getValidToken } from './apiClient';
import type { MatchHistoryItem } from '../types/MatchHistory';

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
