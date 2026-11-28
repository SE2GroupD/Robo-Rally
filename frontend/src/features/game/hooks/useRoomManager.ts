import { useCallback, useEffect, useRef, useState } from 'react';
import type { NavigateFunction } from 'react-router-dom';
import { fetchMyProfile } from '../api/profileApi';
import {
  createRoom,
  fetchActiveRoom,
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

const ROOM_ROUTES = ['/game', '/host-battle', '/join-battle'];
const ACTIVE_ROOM_STORAGE_KEY = 'roborally.activeRoom';

type ActiveRoom = CreatedRoom | JoinedRoom;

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
  const [resumableRoom, setResumableRoom] = useState<ActiveRoom | null>(null);
  const [isCreatingRoom, setIsCreatingRoom] = useState(false);
  const [isStartingSolo, setIsStartingSolo] = useState(false);
  const [roomError, setRoomError] = useState('');
  const [soloError, setSoloError] = useState('');
  const creatingRoom = useRef(false);
  const startingSolo = useRef(false);
  const leavingRoom = useRef(false);
  const hasAutoReopened = useRef(false);
  const previousPathname = useRef(pathname);

  const activeRoom: ActiveRoom | null = soloRoom || hostRoom || joinedRoom;
  const rejoinRoom: ActiveRoom | null = resumableRoom ?? (activeRoom?.status === 'STARTED' ? activeRoom : null);

  // Keep localStorage in sync for started games so a browser refresh/reopen can reconnect.
  useEffect(() => {
    const startedRoom = activeRoom?.status === 'STARTED' ? activeRoom : resumableRoom;
    if (!startedRoom || startedRoom.status !== 'STARTED') return;
    try {
      localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, JSON.stringify(startedRoom));
    } catch {
      // Ignore storage quota errors; in-memory state still works.
    }
  }, [activeRoom, resumableRoom]);

  const clearRooms = useCallback(() => {
    localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    hasAutoReopened.current = false;
    setResumableRoom(null);
    setHostRoom(null);
    setJoinedRoom(null);
    setSoloRoom(null);
    setRoomError('');
    setSoloError('');
  }, []);

  // Discover an ongoing match from the server when landing on /main-menu (e.g., signing in on another browser/device).
  useEffect(() => {
    if (!username || pathname !== '/main-menu' || rejoinRoom) return;
    const controller = new AbortController();
    void fetchActiveRoom(controller.signal)
      .then((serverRoom) => {
        if (!controller.signal.aborted && serverRoom) {
          setResumableRoom(serverRoom);
        }
      })
      .catch(() => {
        // Ignore transient lookup failures; menu remains usable.
      });
    return () => controller.abort();
  }, [username, pathname, rejoinRoom]);

  // Reopen an active started game once when reopening the app at /main-menu after a tab reload/close,
  // unless the player already entered the game or intentionally stepped away to the menu.
  useEffect(() => {
    if (hasAutoReopened.current || !username || !activeRoom || activeRoom.status !== 'STARTED') return;
    if (pathname === '/main-menu') {
      hasAutoReopened.current = true;
      navigate('/game', { replace: true });
    }
  }, [username, activeRoom, pathname, navigate]);

  // Navigating away from a WAITING lobby leaves the lobby cleanly; navigating away from an ongoing
  // STARTED game keeps the game alive on the server so the player can rejoin later.
  useEffect(() => {
    const isRoomRoute = ROOM_ROUTES.includes(pathname);
    const wasOnRoomRoute = ROOM_ROUTES.includes(previousPathname.current);
    previousPathname.current = pathname;

    if (!activeRoom || isRoomRoute || !wasOnRoomRoute || leavingRoom.current) return;

    if (activeRoom.status === 'STARTED') {
      hasAutoReopened.current = true;
      return;
    }

    leavingRoom.current = true;
    void leaveRoom(activeRoom)
      .catch(() => {
        // Navigating away should not trap a player on the old route if cleanup fails.
      })
      .finally(() => {
        clearRooms();
        leavingRoom.current = false;
      });
  }, [activeRoom, pathname, clearRooms]);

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
    navigate('/game');
    if (soloRoom) return;

    startingSolo.current = true;
    setIsStartingSolo(true);
    setSoloError('');
    let created: CreatedRoom | null = null;

    try {
      created = await createRoom(username, true);
      setSoloRoom(await startRoom(await withFavouriteRobot(created)));
    } catch {
      if (created) void leaveRoom(created).catch(() => {});
      setSoloError('Could not start the game. Please try again.');
    } finally {
      startingSolo.current = false;
      setIsStartingSolo(false);
    }
  }

  function hostBattle() {
    if (hostRoom?.status === 'STARTED') {
      setResumableRoom(hostRoom);
      setHostRoom(null);
    }
    navigate('/host-battle');
  }

  function joinBattle() {
    if (joinedRoom?.status === 'STARTED') {
      setResumableRoom(joinedRoom);
      setJoinedRoom(null);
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

  function returnToMenu() {
    clearRooms();
    navigate('/main-menu');
  }

  /** Leaves the game screen without stopping the match on the server so the player can rejoin later. */
  function stepAwayToMenu() {
    hasAutoReopened.current = true;
    if (activeRoom?.status === 'STARTED') {
      setResumableRoom(activeRoom);
      setHostRoom(null);
      setJoinedRoom(null);
      setSoloRoom(null);
    }
    navigate('/main-menu');
  }

  function rejoinActiveGame() {
    if (!rejoinRoom) return;
    hasAutoReopened.current = true;
    if (!activeRoom || activeRoom.gameId !== rejoinRoom.gameId) {
      const isHost = rejoinRoom.hostPlayerId === rejoinRoom.playerId;
      setSoloRoom(null);
      setHostRoom(isHost ? rejoinRoom : null);
      setJoinedRoom(isHost ? null : rejoinRoom);
    }
    setResumableRoom(null);
    navigate('/game');
  }

  /** Permanently leaves/ends an ongoing match from the main menu. */
  async function quitActiveGame() {
    const target = rejoinRoom ?? activeRoom;
    if (target) {
      await leaveRoom(target).catch(() => {});
    }
    clearRooms();
  }

  async function leaveActiveRoom() {
    if (activeRoom && activeRoom.status !== 'STARTED') {
      await leaveRoom(activeRoom).catch(() => {});
    }
    clearRooms();
  }

  function joinPublicRoom(room: JoinedRoom) {
    const isHost = room.hostPlayerId === room.playerId;
    hasAutoReopened.current = true;
    setResumableRoom(null);
    setSoloRoom(null);
    setHostRoom(isHost ? room : null);
    setJoinedRoom(isHost ? null : room);
    navigate(room.status === 'STARTED' ? '/game' : isHost ? '/host-battle' : '/join-battle');
  }

  return {
    activeRoom,
    rejoinRoom,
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
  };
}
