import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { fetchMyProfile } from '../api/profileApi';
import {
  createRoom,
  fetchActiveRooms,
  leaveRoom,
  selectRobot,
  startRoom,
  type CreatedRoom,
  type JoinedRoom,
} from '../api/roomApi';

interface UseRoomManagerOptions {
  username?: string;
  pathname: string;
  navigate: NavigateFunction;
}

export interface StepAwayPauseSnapshot {
  paused?: boolean;
  pauseEndsAtEpochMs?: number | null;
}

const ROOM_ROUTES = ['/game', '/host-battle', '/join-battle'];
const ACTIVE_ROOM_STORAGE_KEY = 'roborally.activeRoom';
const ACTIVE_ROOMS_REFRESH_MS = 15_000;

export type ActiveRoom = CreatedRoom | JoinedRoom;

/** In training the pilot drives their favourite robot, when their profile has one. Training starts either way. */
async function withFavouriteRobot(room: CreatedRoom): Promise<JoinedRoom> {
  try {
    const { favouriteRobot } = await fetchMyProfile();
    if (favouriteRobot !== null) return await selectRobot(room, favouriteRobot);
  } catch {
    // Without the profile, or without that robot, training simply starts with the default robot.
  }
  return room;
}

function readStoredRoom(): ActiveRoom | null {
  try {
    const raw = localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveRoom;
    return parsed?.status === 'STARTED' ? parsed : null;
  } catch {
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    return null;
  }
}

function clearStoredRoomIfMatches(gameId?: string) {
  if (!gameId) {
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    return;
  }
  try {
    const raw = localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as { gameId?: string } | null;
    if (!parsed?.gameId || parsed.gameId === gameId) {
      localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    }
  } catch {
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
  }
}

function mergeRoomMetadata(existing: ActiveRoom | undefined, incoming: ActiveRoom): ActiveRoom {
  if (!existing) return incoming;
  return {
    ...existing,
    ...incoming,
    training: incoming.training ?? existing.training,
    paused: incoming.paused ?? existing.paused,
    pauseEndsAtEpochMs: incoming.pauseEndsAtEpochMs !== undefined ? incoming.pauseEndsAtEpochMs : existing.pauseEndsAtEpochMs,
  };
}

function upsertRoom(list: ActiveRoom[], room: ActiveRoom): ActiveRoom[] {
  const index = list.findIndex((entry) => entry.gameId === room.gameId);
  if (index === -1) return [...list, room];
  const next = list.slice();
  next[index] = mergeRoomMetadata(list[index], room);
  return next;
}

function removeRoomById(list: ActiveRoom[], gameId: string): ActiveRoom[] {
  return list.filter((entry) => entry.gameId !== gameId);
}

function sortResumableRooms(rooms: ActiveRoom[]): ActiveRoom[] {
  return [...rooms].sort((a, b) => {
    const pauseDiff = Number(Boolean(b.paused)) - Number(Boolean(a.paused));
    if (pauseDiff !== 0) return pauseDiff;
    const aDeadline = a.pauseEndsAtEpochMs ?? Number.POSITIVE_INFINITY;
    const bDeadline = b.pauseEndsAtEpochMs ?? Number.POSITIVE_INFINITY;
    if (aDeadline !== bDeadline) return aDeadline - bDeadline;
    return a.roomCode.localeCompare(b.roomCode);
  });
}

export function useRoomManager({ username, pathname, navigate }: UseRoomManagerOptions) {
  const [hostRoom, setHostRoom] = useState<CreatedRoom | null>(() => {
    const saved = readStoredRoom();
    return saved && saved.hostPlayerId === saved.playerId ? saved : null;
  });
  const [joinedRoom, setJoinedRoom] = useState<JoinedRoom | null>(() => {
    const saved = readStoredRoom();
    return saved && saved.hostPlayerId !== saved.playerId ? (saved as JoinedRoom) : null;
  });
  const [soloRoom, setSoloRoom] = useState<JoinedRoom | null>(null);
  const [backgroundRooms, setBackgroundRooms] = useState<ActiveRoom[]>([]);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isStartingSolo, setIsStartingSolo] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [soloError, setSoloError] = useState('');
  const creatingRoom = useRef(false);
  const startingSolo = useRef(false);
  const leavingRoom = useRef(false);
  const hasAutoReopened = useRef(false);
  const previousPathname = useRef(pathname);
  const refreshVersion = useRef(0);

  const activeRoom: ActiveRoom | null = soloRoom || hostRoom || joinedRoom;

  const rejoinRooms = useMemo(() => {
    const merged = activeRoom?.status === 'STARTED' ? upsertRoom(backgroundRooms, activeRoom) : backgroundRooms;
    return sortResumableRooms(merged);
  }, [backgroundRooms, activeRoom]);

  const rejoinRoom: ActiveRoom | null = rejoinRooms[0] ?? null;

  const otherPausedRooms = useMemo(
    () => rejoinRooms.filter((room) => room.paused && room.gameId !== activeRoom?.gameId),
    [rejoinRooms, activeRoom?.gameId],
  );

  const hasPausedBackground = otherPausedRooms.length > 0 || rejoinRooms.some((room) => room.paused);

  // Keep localStorage in sync with the currently open started game so a tab refresh reopens it.
  // Stepped-away background games live on the server and are listed on /main-menu without forcing a redirect.
  useEffect(() => {
    if (!activeRoom || activeRoom.status !== 'STARTED') return;
    try {
      localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, JSON.stringify(activeRoom));
    } catch {
      // Ignore storage quota errors; in-memory state still works.
    }
  }, [activeRoom]);

  const clearCurrentRoom = useCallback(() => {
    setHostRoom(null);
    setJoinedRoom(null);
    setSoloRoom(null);
    setRoomError('');
    setSoloError('');
  }, []);

  const clearAllRooms = useCallback(() => {
    refreshVersion.current += 1;
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    hasAutoReopened.current = false;
    setBackgroundRooms([]);
    clearCurrentRoom();
  }, [clearCurrentRoom]);

  const stashStartedRoom = useCallback((room: ActiveRoom | null, pauseSnapshot?: StepAwayPauseSnapshot) => {
    if (!room || room.status !== 'STARTED') return;
    const enriched: ActiveRoom = pauseSnapshot
      ? {
          ...room,
          ...(pauseSnapshot.paused !== undefined ? { paused: pauseSnapshot.paused } : {}),
          ...(pauseSnapshot.pauseEndsAtEpochMs !== undefined ? { pauseEndsAtEpochMs: pauseSnapshot.pauseEndsAtEpochMs } : {}),
        }
      : room;
    setBackgroundRooms((prev) => upsertRoom(prev, enriched));
  }, []);

  const loadActiveRooms = useCallback(
    (signal?: AbortSignal) => {
      if (!username) return;
      const version = refreshVersion.current;
      void fetchActiveRooms(signal)
        .then((serverRooms) => {
          if (signal?.aborted || version !== refreshVersion.current || serverRooms === null) return;
          setBackgroundRooms(serverRooms);
        })
        .catch(() => {
          // Ignore transient lookup failures; menu and gameplay remain usable.
        });
    },
    [username],
  );

  // Discover and refresh ongoing/paused matches from the server on /main-menu and room routes.
  useEffect(() => {
    const shouldSync = Boolean(username && (pathname === '/main-menu' || ROOM_ROUTES.includes(pathname)));
    if (!shouldSync) return;

    const controller = new AbortController();
    const version = refreshVersion.current;
    const sync = () => {
      void fetchActiveRooms(controller.signal)
        .then((serverRooms) => {
          if (controller.signal.aborted || version !== refreshVersion.current || serverRooms === null) return;
          setBackgroundRooms(serverRooms);
        })
        .catch(() => {
          // Ignore transient lookup failures; menu and gameplay remain usable.
        });
    };
    sync();

    const shouldPoll = pathname === '/main-menu' || hasPausedBackground;
    const interval = shouldPoll ? window.setInterval(sync, ACTIVE_ROOMS_REFRESH_MS) : undefined;

    return () => {
      controller.abort();
      window.clearInterval(interval);
    };
  }, [username, pathname, hasPausedBackground]);

  // Reopen an active started game once when reopening the app at /main-menu after a tab reload/close,
  // unless the player already entered the game or intentionally stepped away to the menu.
  useEffect(() => {
    if (hasAutoReopened.current || !username || !activeRoom || activeRoom.status !== 'STARTED') return;
    if (pathname === '/main-menu') {
      hasAutoReopened.current = true;
      navigate('/game', { replace: true });
    }
  }, [username, activeRoom, pathname, navigate]);

  // Navigating away from a WAITING lobby leaves ONLY that lobby cleanly (preserving any paused/ongoing games);
  // navigating away from an ongoing STARTED game keeps the game alive on the server so the player can rejoin later.
  useEffect(() => {
    const isRoomRoute = ROOM_ROUTES.includes(pathname);
    const wasOnRoomRoute = ROOM_ROUTES.includes(previousPathname.current);
    previousPathname.current = pathname;

    if (!activeRoom || isRoomRoute || !wasOnRoomRoute || leavingRoom.current) return;

    if (activeRoom.status === 'STARTED') {
      hasAutoReopened.current = true;
      return;
    }

    const waitingRoom = activeRoom;
    leavingRoom.current = true;
    void leaveRoom(waitingRoom)
      .catch(() => {
        // Navigating away should not trap a player on the old route if cleanup fails.
      })
      .finally(() => {
        setHostRoom((current) => (current?.gameId === waitingRoom.gameId ? null : current));
        setJoinedRoom((current) => (current?.gameId === waitingRoom.gameId ? null : current));
        setSoloRoom((current) => (current?.gameId === waitingRoom.gameId ? null : current));
        setRoomError('');
        setSoloError('');
        leavingRoom.current = false;
      });
  }, [activeRoom, pathname]);

  useEffect(() => {
    if (!activeRoom || activeRoom.status === 'STARTED') return;

    const leaveOnUnload = () => {
      void leaveRoom(activeRoom, { keepalive: true }).catch(() => {});
    };

    window.addEventListener('pagehide', leaveOnUnload);
    return () => window.removeEventListener('pagehide', leaveOnUnload);
  }, [activeRoom]);

  async function startSoloGame() {
    if (!username || startingSolo.current) return;
    hasAutoReopened.current = true;
    if (soloRoom) {
      navigate('/game');
      return;
    }

    // Preserve any paused/ongoing multiplayer game before starting a new training run.
    if (hostRoom?.status === 'STARTED') stashStartedRoom(hostRoom);
    if (joinedRoom?.status === 'STARTED') stashStartedRoom(joinedRoom);
    setHostRoom(null);
    setJoinedRoom(null);
    navigate('/game');

    startingSolo.current = true;
    setIsStartingSolo(true);
    setSoloError('');
    let created: CreatedRoom | null = null;

    try {
      created = await createRoom(username, true);
      const started = await startRoom(await withFavouriteRobot(created));
      setSoloRoom({ ...started, training: true });
    } catch {
      if (created) void leaveRoom(created).catch(() => {});
      setSoloError('Could not start the game. Please try again.');
    } finally {
      startingSolo.current = false;
      setIsStartingSolo(false);
    }
  }

  function hostBattle() {
    if (activeRoom?.status === 'STARTED') {
      stashStartedRoom(activeRoom);
      clearCurrentRoom();
      clearStoredRoomIfMatches(activeRoom.gameId);
    }
    navigate('/host-battle');
  }

  function joinBattle() {
    if (activeRoom?.status === 'STARTED') {
      stashStartedRoom(activeRoom);
      clearCurrentRoom();
      clearStoredRoomIfMatches(activeRoom.gameId);
    }
    navigate('/join-battle');
  }

  async function createHostRoom(maxPlayers: number) {
    if (!username || creatingRoom.current || hostRoom?.status === 'WAITING') return;

    creatingRoom.current = true;
    setIsCreatingRoom(true);
    setRoomError('');
    try {
      hasAutoReopened.current = true;
      if (activeRoom?.status === 'STARTED') {
        stashStartedRoom(activeRoom);
        clearStoredRoomIfMatches(activeRoom.gameId);
      }
      setSoloRoom(null);
      setJoinedRoom(null);
      setHostRoom(await createRoom(username, false, maxPlayers));
    } catch {
      setRoomError('Could not create a room. Please try again.');
    } finally {
      creatingRoom.current = false;
      setIsCreatingRoom(false);
    }
  }

  /** Leaves the current game/lobby view back to the menu, preserving any other ongoing/paused matches. */
  function returnToMenu() {
    refreshVersion.current += 1;
    hasAutoReopened.current = true;
    if (activeRoom) {
      const closedGameId = activeRoom.gameId;
      clearStoredRoomIfMatches(closedGameId);
      setBackgroundRooms((prev) => removeRoomById(prev, closedGameId));
    }
    clearCurrentRoom();
    navigate('/main-menu');
  }

  /** Leaves the game screen without stopping the match on the server so the player can rejoin later. */
  function stepAwayToMenu(pauseSnapshot?: StepAwayPauseSnapshot) {
    hasAutoReopened.current = true;
    if (activeRoom?.status === 'STARTED') {
      stashStartedRoom(activeRoom, pauseSnapshot);
      clearStoredRoomIfMatches(activeRoom.gameId);
      clearCurrentRoom();
    }
    navigate('/main-menu');
  }

  function resolveTargetRoom(target?: ActiveRoom | string): ActiveRoom | null {
    if (!target) return rejoinRoom;
    if (typeof target === 'string') {
      return rejoinRooms.find((room) => room.gameId === target) ?? null;
    }
    return target;
  }

  function rejoinActiveGame(target?: ActiveRoom | string) {
    const room = resolveTargetRoom(target);
    if (!room) return;
    hasAutoReopened.current = true;

    if (activeRoom && activeRoom.gameId !== room.gameId) {
      if (activeRoom.status === 'STARTED') {
        stashStartedRoom(activeRoom);
      } else {
        // Switching out of a WAITING lobby to rejoin a paused game cleans up the unused lobby.
        void leaveRoom(activeRoom).catch(() => {});
      }
    }

    if (!activeRoom || activeRoom.gameId !== room.gameId) {
      const isHost = room.hostPlayerId === room.playerId;
      setSoloRoom(null);
      setHostRoom(isHost ? room : null);
      setJoinedRoom(isHost ? null : room);
    }
    navigate('/game');
  }

  /** Permanently leaves/ends a specific ongoing match from the main menu without affecting other paused games. */
  async function quitActiveGame(target?: ActiveRoom | string) {
    const room = resolveTargetRoom(target) ?? activeRoom;
    if (!room) return;
    refreshVersion.current += 1;
    await leaveRoom(room).catch(() => {});
    clearStoredRoomIfMatches(room.gameId);
    setBackgroundRooms((prev) => removeRoomById(prev, room.gameId));
    if (activeRoom?.gameId === room.gameId) {
      clearCurrentRoom();
    }
  }

  /** Called on sign-out/account deletion: leaves any WAITING lobby and clears local room state. */
  async function leaveActiveRoom() {
    if (activeRoom && activeRoom.status !== 'STARTED') {
      await leaveRoom(activeRoom).catch(() => {});
    }
    clearAllRooms();
  }

  function joinPublicRoom(room: JoinedRoom) {
    const isHost = room.hostPlayerId === room.playerId;
    hasAutoReopened.current = true;
    if (activeRoom?.status === 'STARTED' && activeRoom.gameId !== room.gameId) {
      stashStartedRoom(activeRoom);
    }
    setSoloRoom(null);
    setHostRoom(isHost ? room : null);
    setJoinedRoom(isHost ? null : room);
    navigate(room.status === 'STARTED' ? '/game' : isHost ? '/host-battle' : '/join-battle');
  }

  return {
    activeRoom,
    rejoinRoom,
    rejoinRooms,
    otherPausedRooms,
    hostRoom,
    joinedRoom,
    isCreatingRoom,
    isStartingSolo,
    roomError,
    soloError,
    setHostRoom,
    setJoinedRoom,
    startSoloGame,
    hostBattle,
    joinBattle,
    createHostRoom,
    returnToMenu,
    stepAwayToMenu,
    rejoinActiveGame,
    quitActiveGame,
    leaveActiveRoom,
    joinPublicRoom,
    refreshActiveRooms: loadActiveRooms,
  };
}
