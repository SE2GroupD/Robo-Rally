import type { TileData } from '../types/Board';
import { API_BASE_URL, getValidToken } from './apiClient';

/**
 * Damage cards the host put in every player's starting deck, changed in the lobby until the game starts.
 * Both are off unless chosen. Absent from older servers, which have neither card.
 */
export interface DeckOptions {
  wormInStartingDecks?: boolean;
  trojanHorseInStartingDecks?: boolean;
}

export interface CreatedRoom extends DeckOptions {
  gameId: string;
  roomCode: string;
  playerId: string;
  hostPlayerId: string;
  status: 'WAITING' | 'STARTED';
  mapId?: string;
  startBoardConfig?: TileData[];
  publicRoom?: boolean;
  maxPlayers?: number;
  players: {
    playerId: string;
    playerName: string;
    avatarId: number | null;
    startPosition?: { x: number; y: number } | null;
    robotName?: string | null;
  }[];
  /** Robot names each player has saved or been offered, so no two robots share one. */
  reservedRobotNames?: ReservedRobotName[];
  /** Present on active-room responses: true when this is a solo training run. */
  training?: boolean;
  /** Present on active-room responses: true when this match is currently paused by vote. */
  paused?: boolean;
  /** Present on active-room responses: scheduled resume time in epoch ms while paused. */
  pauseEndsAtEpochMs?: number | null;
}

export interface ReservedRobotName {
  playerId: string;
  robotName: string | null;
}

export async function createRoom(playerName: string, training = false, maxPlayers?: number): Promise<CreatedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');

  const token = await getValidToken();

  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ playerName, ...(training ? { training: true } : {}), ...(maxPlayers ? { maxPlayers } : {}) }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) throw new Error('Could not create the room. Please try again.');

  const room = await response.json();
  if (
    !room ||
    typeof room.gameId !== 'string' ||
    !room.gameId ||
    typeof room.roomCode !== 'string' ||
    !room.roomCode ||
    typeof room.playerId !== 'string' ||
    !room.playerId ||
    typeof room.hostPlayerId !== 'string' ||
    room.hostPlayerId !== room.playerId ||
    room.status !== 'WAITING' ||
    !Array.isArray(room.players) ||
    !room.players.every(
      (player: CreatedRoom['players'][number]) =>
        player &&
        typeof player.playerId === 'string' &&
        typeof player.playerName === 'string' &&
        (player.avatarId === null || typeof player.avatarId === 'number'),
    ) ||
    !room.players.some((player: CreatedRoom['players'][number]) => player.playerId === room.playerId)
  ) {
    throw new Error('The room service returned an unexpected response.');
  }
  return room;
}

/** The largest squad a host can choose. */
const MAX_PLAYER_LIMIT = 6;

/** A join rejected because every seat in the room is taken. */
export class RoomFullError extends Error {
  readonly playerCount: number;
  readonly maxPlayers: number;

  constructor(playerCount: number, maxPlayers: number) {
    // A room already at the largest limit cannot grow, so asking the host is pointless.
    super(
      maxPlayers >= MAX_PLAYER_LIMIT
        ? 'All seats are taken. Find another battle.'
        : 'All seats are taken. Ask the host to make room, or find another battle.',
    );
    this.playerCount = playerCount;
    this.maxPlayers = maxPlayers;
  }
}

/** The server marks a join rejected for a full room with error ROOM_FULL plus the player count and limit. */
function roomFullError(body: { error?: string; playerCount: number; maxPlayers: number } | null): RoomFullError | null {
  return body?.error === 'ROOM_FULL' && Number.isInteger(body.playerCount) && Number.isInteger(body.maxPlayers)
    ? new RoomFullError(body.playerCount, body.maxPlayers)
    : null;
}

export interface JoinedRoom extends DeckOptions {
  gameId: string;
  roomCode: string;
  playerId: string;
  hostPlayerId: string;
  status: 'WAITING' | 'STARTED';
  mapId?: string;
  startBoardConfig?: TileData[];
  publicRoom?: boolean;
  maxPlayers?: number;
  players: {
    playerId: string;
    playerName: string;
    avatarId: number | null;
    startPosition?: { x: number; y: number } | null;
    robotName?: string | null;
  }[];
  reservedRobotNames?: ReservedRobotName[];
  training?: boolean;
  paused?: boolean;
  pauseEndsAtEpochMs?: number | null;
}

export async function joinRoom(roomCode: string, playerName: string): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');

  const token = await getValidToken();

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/join`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ roomCode: roomCode.trim(), playerName }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new Error('Could not reach the room service. Please try again.');
  }

  if (response.status === 400) throw new Error('Check your room code and try again.');
  if (response.status === 404) throw new Error('Could not find that room. Check the code with your host.');
  if (response.status === 409) {
    throw roomFullError(await response.json().catch(() => null)) ?? new Error('This game has already started.');
  }
  if (!response.ok) throw new Error('Could not join the room. Please try again.');

  const room = await response.json();
  if (
    !room ||
    typeof room.gameId !== 'string' ||
    !room.gameId ||
    typeof room.roomCode !== 'string' ||
    !room.roomCode ||
    typeof room.playerId !== 'string' ||
    !room.playerId ||
    typeof room.hostPlayerId !== 'string' ||
    !room.hostPlayerId ||
    !['WAITING', 'STARTED'].includes(room.status) ||
    !Array.isArray(room.players) ||
    !room.players.every(
      (player: JoinedRoom['players'][number]) =>
        player &&
        typeof player.playerId === 'string' &&
        typeof player.playerName === 'string' &&
        (player.avatarId === null || typeof player.avatarId === 'number'),
    ) ||
    !room.players.some((player: JoinedRoom['players'][number]) => player.playerId === room.playerId) ||
    !room.players.some((player: JoinedRoom['players'][number]) => player.playerId === room.hostPlayerId)
  ) {
    throw new Error('The room service returned an unexpected response.');
  }
  return room;
}

export const PUBLIC_ROOM_STATUSES = ['OPEN', 'FULL', 'STARTED', 'FINISHED'] as const;
export type PublicRoomStatus = (typeof PUBLIC_ROOM_STATUSES)[number];

export interface PublicRoom {
  gameId: string;
  roomName: string;
  hostPlayerName: string;
  playerCount: number;
  maxPlayers: number;
  status: PublicRoomStatus;
  mine: boolean;
}

function validateRoom(room: unknown, allowStarted = false): room is JoinedRoom {
  return Boolean(
    room &&
    typeof room === 'object' &&
    'gameId' in room &&
    typeof room.gameId === 'string' &&
    room.gameId &&
    'roomCode' in room &&
    typeof room.roomCode === 'string' &&
    room.roomCode &&
    'playerId' in room &&
    typeof room.playerId === 'string' &&
    room.playerId &&
    'hostPlayerId' in room &&
    typeof room.hostPlayerId === 'string' &&
    room.hostPlayerId &&
    'status' in room &&
    (room.status === 'WAITING' || (allowStarted && room.status === 'STARTED')) &&
    'players' in room &&
    Array.isArray(room.players) &&
    room.players.every(
      (player: JoinedRoom['players'][number]) =>
        player && typeof player.playerId === 'string' && typeof player.playerName === 'string',
    ) &&
    room.players.some((player: JoinedRoom['players'][number]) => player.playerId === room.playerId) &&
    room.players.some((player: JoinedRoom['players'][number]) => player.playerId === room.hostPlayerId),
  );
}

async function publicRoomError(response: Response): Promise<Error> {
  if (response.status === 400) return new Error('Check the room details and try again.');
  if (response.status === 403) return new Error('You are no longer in this room.');
  if (response.status === 404) return new Error('That public room is no longer available.');
  if (response.status === 409) {
    const body = await response.json().catch(() => null);
    if (body?.roomStatus === 'FINISHED') return new Error('This game has already finished.');
    return roomFullError(body) ?? new Error('This room has already started.');
  }
  return new Error('The public room request could not be completed. Please try again.');
}

export async function fetchActiveRoom(signal?: AbortSignal): Promise<JoinedRoom | null> {
  if (!API_BASE_URL) return null;

  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/active`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });
  if (response.status === 204 || !response.ok) return null;

  const room = await response.json();
  return validateRoom(room, true) && room.status === 'STARTED' ? room : null;
}

/**
 * Fetches all ongoing STARTED matches for the current account, including pause deadlines.
 * Returns null if the multi-room endpoint is unavailable and no active room was discovered via fallback,
 * so callers do not discard locally tracked rooms against older servers.
 */
export async function fetchActiveRooms(signal?: AbortSignal): Promise<JoinedRoom[] | null> {
  if (!API_BASE_URL) return null;

  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/active/list`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });

  if (response.ok && response.status !== 204) {
    const body = await response.json().catch(() => null);
    if (Array.isArray(body)) {
      return body.filter((room): room is JoinedRoom => validateRoom(room, true) && room.status === 'STARTED');
    }
  }

  // Fallback for older servers that only implement GET /api/games/active.
  const single = await fetchActiveRoom(signal);
  return single ? [single] : null;
}

export async function listPublicRooms(signal?: AbortSignal): Promise<PublicRoom[]> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');

  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/public`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Could not load public rooms. Please try again.');

  const rooms = await response.json();
  if (
    !Array.isArray(rooms) ||
    !rooms.every(
      (room) =>
        room &&
        typeof room.gameId === 'string' &&
        typeof room.roomName === 'string' &&
        typeof room.hostPlayerName === 'string' &&
        PUBLIC_ROOM_STATUSES.includes(room.status) &&
        typeof room.mine === 'boolean' &&
        Number.isInteger(room.playerCount) &&
        Number.isInteger(room.maxPlayers) &&
        room.playerCount >= 1 &&
        room.maxPlayers >= room.playerCount,
    )
  ) {
    throw new Error('The room service returned an unexpected response.');
  }
  return rooms;
}

export async function setRoomVisibility(room: JoinedRoom, publicRoom: boolean): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}/visibility`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ publicRoom }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error('Could not change room visibility. Please try again.');
  const updated = await response.json();
  if (!validateRoom(updated)) throw new Error('The room service returned an unexpected response.');
  return updated;
}

export async function setMaxPlayers(room: JoinedRoom, maxPlayers: number): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}/max-players`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ maxPlayers }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new RoomRequestError('Could not change the player limit.', response.status);
  return readRoom(response, room);
}

/** Host only: which damage cards every player's starting deck holds. Both options are sent, so the room ends up as shown. */
export async function setDeckOptions(room: JoinedRoom, options: Required<DeckOptions>): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}/deck-options`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(options),
    signal: AbortSignal.timeout(15000),
  });
  if (response.status === 404 && (await roomStillExists(room))) {
    // The room is fine: a server without this call also answers 404, and that must not close the lobby.
    throw new RoomRequestError('The server cannot change the damage cards yet. Is the backend up to date?', 501);
  }
  if (!response.ok) throw new RoomRequestError('Could not change the damage cards.', response.status);
  return readRoom(response, room);
}

async function roomStillExists(room: JoinedRoom): Promise<boolean> {
  try {
    await fetchRoom(room, AbortSignal.timeout(15000));
    return true;
  } catch {
    return false;
  }
}

export async function joinPublicRoom(gameId: string, playerName: string): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');

  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/public/${encodeURIComponent(gameId)}/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ playerName }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw await publicRoomError(response);

  const room = await response.json();
  if (!validateRoom(room)) throw new Error('The room service returned an unexpected response.');
  return room;
}

export async function rejoinPublicRoom(gameId: string): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable. Please try again later.');

  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/public/${encodeURIComponent(gameId)}/rejoin`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw await publicRoomError(response);

  const room = await response.json();
  if (!validateRoom(room, true) || room.gameId !== gameId) {
    throw new Error('The room service returned an unexpected response.');
  }
  return room;
}

export class RoomRequestError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export class IncompleteSelectionsError extends RoomRequestError {
  constructor() {
    super('Some players still need a robot or start tile.', 409);
  }
}

/** Why the host removed a player from the lobby. */
export type KickReason = 'INACTIVE' | 'NOT_READY' | 'INAPPROPRIATE_NAME' | 'OTHER';

const KICK_REASONS: readonly string[] = ['INACTIVE', 'NOT_READY', 'INAPPROPRIATE_NAME', 'OTHER'];

/** Reads a reason sent by the server; anything unknown counts as no reason. */
export function toKickReason(value: unknown): KickReason | null {
  return typeof value === 'string' && KICK_REASONS.includes(value) ? (value as KickReason) : null;
}

/** The host kicked this player; `reason` is null when the host gave none. */
export class KickedError extends RoomRequestError {
  readonly reason: KickReason | null;

  constructor(reason: KickReason | null) {
    super('The host removed you from this room.', 403);
    this.reason = reason;
  }
}

/** The server answers a kicked player's room requests with 403 and error KICKED. */
async function kickedError(response: Response): Promise<KickedError | null> {
  try {
    const body = await response.json();
    return body?.error === 'KICKED' ? new KickedError(toKickReason(body.reason)) : null;
  } catch {
    return null;
  }
}

async function roomRequest(
  room: JoinedRoom,
  action?: 'start' | 'leave',
  {
    signal,
    keepalive = false,
    autoAssignMissing = false,
  }: { signal?: AbortSignal; keepalive?: boolean; autoAssignMissing?: boolean } = {},
): Promise<Response> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable.');

  const token = await getValidToken();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
  };

  if (action) {
    headers['Content-Type'] = 'application/json';
  }

  const base = `${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}`;
  const url = action ? `${base}/${action}` : `${base}?playerId=${encodeURIComponent(room.playerId)}`;
  const response = await fetch(url, {
    method: action ? 'POST' : 'GET',
    headers,
    body: action ? JSON.stringify({ playerId: room.playerId, ...(autoAssignMissing && { autoAssignMissing }) }) : undefined,
    keepalive,
    signal: keepalive ? undefined : signal ? AbortSignal.any([signal, AbortSignal.timeout(10000)]) : AbortSignal.timeout(10000),
  });
  if (response.status === 403) throw (await kickedError(response)) ?? new RoomRequestError('Room request failed.', 403);
  if (action === 'start' && response.status === 409) {
    const body = await response.json().catch(() => null);
    if (body?.code === 'INCOMPLETE_SELECTIONS') throw new IncompleteSelectionsError();
  }
  if (!response.ok) throw new RoomRequestError('Room request failed.', response.status);
  return response;
}

async function readRoom(response: Response, expected: JoinedRoom): Promise<JoinedRoom> {
  const room = await response.json();
  if (
    !room ||
    room.gameId !== expected.gameId ||
    room.playerId !== expected.playerId ||
    typeof room.hostPlayerId !== 'string' ||
    !room.hostPlayerId ||
    room.roomCode !== expected.roomCode ||
    !['WAITING', 'STARTED'].includes(room.status) ||
    !Array.isArray(room.players) ||
    !room.players.every(
      (player: JoinedRoom['players'][number]) =>
        player &&
        typeof player.playerId === 'string' &&
        typeof player.playerName === 'string' &&
        (player.avatarId === null || typeof player.avatarId === 'number'),
    ) ||
    !room.players.some((player: JoinedRoom['players'][number]) => player.playerId === room.playerId)
  ) {
    throw new Error('Unexpected room response.');
  }
  return room;
}

export async function fetchRoom(room: JoinedRoom, signal: AbortSignal): Promise<JoinedRoom> {
  return readRoom(await roomRequest(room, undefined, { signal }), room);
}

export async function startRoom(room: JoinedRoom, autoAssignMissing = false): Promise<JoinedRoom> {
  return readRoom(await roomRequest(room, 'start', { autoAssignMissing }), room);
}

export async function leaveRoom(room: JoinedRoom, options?: { keepalive?: boolean }): Promise<void> {
  await roomRequest(room, 'leave', options);
}

/** Host only: removes a guest from the lobby, optionally saying why. */
export async function kickPlayer(room: JoinedRoom, playerId: string, reason: KickReason | null): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable.');
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}/kick`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ playerId, reason }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new RoomRequestError('Could not kick the player.', response.status);
  return readRoom(response, room);
}

export async function selectRobot(room: JoinedRoom, avatarId: number): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable.');

  const token = await getValidToken();
  const base = `${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}`;

  const response = await fetch(`${base}/robot`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ avatarId }),
    signal: AbortSignal.timeout(10000),
  });

  if (response.status === 409) {
    throw new RoomRequestError('This robot is already selected.', response.status);
  }

  if (response.status === 400) {
    throw new RoomRequestError('Invalid robot selection.', response.status);
  }

  if (!response.ok) {
    throw new RoomRequestError('Could not select robot.', response.status);
  }

  return readRoom(response, room);
}

export async function setRobotName(room: JoinedRoom, robotName: string): Promise<JoinedRoom> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable.');
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}/robot-name`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ robotName }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new RoomRequestError('Could not rename the robot.', response.status);
  return readRoom(response, room);
}

/** Asks the server for a name from the room's shared pool that no other robot has or has been offered. */
export async function suggestRobotName(room: JoinedRoom): Promise<string> {
  if (!API_BASE_URL) throw new Error('Room service is unavailable.');
  const token = await getValidToken();
  const response = await fetch(
    `${API_BASE_URL.replace(/\/$/, '')}/games/${encodeURIComponent(room.gameId)}/robot-name/suggestion`,
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(10000),
    },
  );
  if (!response.ok) throw new RoomRequestError('Could not suggest a robot name.', response.status);
  const body = await response.json();
  if (typeof body?.robotName !== 'string') throw new Error('The room service returned an unexpected response.');
  return body.robotName;
}

export async function updateRoomSetup(
  room: JoinedRoom,
  action: 'map' | 'start-tile',
  value: { mapId: string } | { position: { x: number; y: number } | null; mapId: string },
): Promise<JoinedRoom> {
  const token = await getValidToken();
  const response = await fetch(`${API_BASE_URL?.replace(/\/$/, '')}/games/${room.gameId}/${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(value),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) throw new RoomRequestError('Could not update setup.', response.status);

  return readRoom(response, room);
}
