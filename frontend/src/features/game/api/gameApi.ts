import type { GameRecoveryResponse } from '../types/GameRecoveryResponse';
import { validateMapLayout } from '../data/boardGeometry.ts';
import type { MapLayoutData } from '../types/MapLayout';
import { type BoardStateDto } from '../types/GameStateDto';
import { type CardType } from '../types/CardType';
import { type Direction } from '../types/Board';
import { type PlayerHandDto } from '../types/PlayerHandDto';
import { type ProgramRegisterDto } from '../types/ProgramRegisterDto';
import { API_BASE_URL, getValidToken } from './apiClient';
import { RoomRequestError } from './roomApi';

export async function fetchPlayerHand(roomId: string): Promise<PlayerHandDto> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL}/game/${roomId}/hand`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  if (!response.ok) throw new Error('Failed to fetch hand');
  return response.json();
}

/** Tell the server the round's activation has been shown; it deals the next hand only after that. */
export async function finishActivation(roomId: string, round: number): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(roomId)}/activation/${round}/finished`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Could not finish the activation');
}

export async function submitProgramRegister(roomId: string, payload: ProgramRegisterDto): Promise<void> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL}/game/${roomId}/registers`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  if (!response.ok) throw new Error('Failed to submit registers');
}

/**
 * Tells the other players how many registers are filled so far. Only the number is sent: which cards sit in
 * which registers stays on this player's screen until activation.
 */
export async function reportRegisterProgress(roomId: string, filledRegisters: number, expectedRound?: number): Promise<void> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL}/game/${roomId}/register-progress`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ filledRegisters, expectedRound }),
  });

  if (!response.ok) throw new Error('Failed to report register progress');
}

/** Save the current player's private five-slot draft on the server. */
export async function saveProgramDraft(roomId: string, registers: (CardType | null)[], expectedRound: number): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${roomId}/program-draft`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ registers, expectedRound }),
  });
  if (!response.ok) throw new Error('Failed to save program draft');
}

/** Start the server-owned deadline only when the choosing player can see the prompt. */
export async function startChoiceTimer(roomId: string, presentationId: string): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(
    `${API_BASE_URL}/game/${encodeURIComponent(roomId)}/choice/${encodeURIComponent(presentationId)}/ready`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw new Error('Could not start the choice timer');
}

export async function submitChoice(
  roomId: string,
  choice: CardType,
  expectedRound?: number,
  expectedDeadline?: string | null,
): Promise<void> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL}/game/${roomId}/choice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ choice, ...(expectedRound === undefined ? {} : { expectedRound }), expectedDeadline }),
  });

  if (!response.ok) throw new Error('Failed to submit choice');
}

/** The player of a rebooted robot picks which way it faces; the round carries on once nobody is left choosing. */
export async function submitRebootDirection(roomId: string, direction: Direction, expectedRound?: number): Promise<void> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL}/game/${roomId}/choice`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ direction, ...(expectedRound === undefined ? {} : { expectedRound }) }),
  });

  if (!response.ok) throw new Error('Failed to submit direction');
}

export async function fetchBoardState(gameId: string, signal?: AbortSignal): Promise<BoardStateDto> {
  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(gameId)}/state`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
  });
  if (!response.ok) throw new RoomRequestError('Board state request failed.', response.status);
  return response.json();
}

export async function fetchMaps(signal?: AbortSignal, gameId?: string): Promise<MapLayoutData[]> {
  const token = await getValidToken();
  const path = gameId ? `/games/${encodeURIComponent(gameId)}/maps` : '/maps';
  const response = await fetch(`${API_BASE_URL?.replace(/\/$/, '')}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });

  if (!response.ok) throw new Error('Could not load maps.');

  const maps: MapLayoutData[] = await response.json();
  if (!Array.isArray(maps) || maps.some((map) => !map.mapId || !map.name || validateMapLayout(map).length)) {
    throw new Error('Invalid map catalog.');
  }

  return maps;
}

/** Public state and the authenticated player's hand captured at the same revision. */
export async function fetchGameSnapshot(gameId: string, signal?: AbortSignal): Promise<GameRecoveryResponse> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(gameId)}/snapshot`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new RoomRequestError('Game snapshot request failed.', response.status);
  return response.json();
}

export async function requestGamePause(roomId: string, resumeAtEpochMs?: number): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(roomId)}/pause/request`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(resumeAtEpochMs === undefined ? {} : { resumeAtEpochMs }),
  });
  if (!response.ok) throw new Error('Failed to request pause');
}

export async function submitPauseVote(roomId: string, approve: boolean): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(roomId)}/pause/vote`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ approve }),
  });
  if (!response.ok) throw new Error('Failed to submit pause vote');
}

export async function submitPauseResumeReady(roomId: string, ready: boolean): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(roomId)}/pause/ready`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ ready }),
  });
  if (!response.ok) throw new Error('Failed to submit resume readiness');
}

export async function prolongGamePause(roomId: string, resumeAtEpochMs: number): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(roomId)}/pause/prolong`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ resumeAtEpochMs }),
  });
  if (!response.ok) throw new Error('Failed to prolong pause');
}

export async function resumeGameEarly(roomId: string): Promise<void> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL}/game/${encodeURIComponent(roomId)}/pause/resume-early`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error('Failed to resume game early');
}
