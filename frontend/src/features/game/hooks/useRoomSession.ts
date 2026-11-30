import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { fetchRoom, KickedError, leaveRoom, RoomRequestError, type JoinedRoom, type KickReason } from '../api/roomApi';
import { useGlobalSocket } from './useGlobalSocket';
import { useKickedNotice } from './useKickedNotice';

/** The kick behind a refused room request, or null when the room is simply gone. */
const kickFrom = (cause: RoomRequestError) => (cause instanceof KickedError ? { reason: cause.reason } : null);

interface RoomSessionOptions {
  initialRoom: JoinedRoom;
  onLeft: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
}

export function useRoomSession({ initialRoom, onLeft, onRoomChange }: RoomSessionOptions) {
  const [room, setRoom] = useState(initialRoom);
  const [error, setError] = useState('');
  const [closed, setClosed] = useState(false);
  // Set once the host kicks this player; `reason` is null when the host gave none.
  const [kicked, setKicked] = useState<{ reason: KickReason | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const actionPending = useRef(false);
  const revision = useRef(0);
  const { gameId, playerId } = initialRoom;
  const client = useGlobalSocket();

  useKickedNotice(gameId, playerId, (reason) => {
    setKicked({ reason });
    setClosed(true);
  });

  const refreshRoom = useEffectEvent(async (signal: AbortSignal, version: number) => {
    const updated = await fetchRoom(initialRoom, signal);

    if (!signal.aborted && version === revision.current) {
      setRoom(updated);
      onRoomChange?.(updated);
      setError('');
    }
  });

  useEffect(() => {
    if (closed || !gameId || !playerId) return;

    const controller = new AbortController();
    let offlineTimer: ReturnType<typeof setTimeout> | undefined;
    let running = false;
    let again = false;

    async function refresh() {
      // Updates that arrive during a refresh are folded into one more refresh afterwards.
      if (running) {
        again = true;
        return;
      }
      clearTimeout(offlineTimer);
      running = true;
      const version = revision.current;

      try {
        if (!actionPending.current) {
          await refreshRoom(controller.signal, version);
        }
      } catch (cause) {
        if (!controller.signal.aborted && version === revision.current) {
          if (cause instanceof RoomRequestError && [403, 404].includes(cause.status)) {
            setKicked(kickFrom(cause));
            setClosed(true);
          } else {
            setError('Unable to refresh the room. Reconnecting…');
          }
        }
      } finally {
        running = false;
        if (!controller.signal.aborted) {
          if (again) {
            again = false;
            void refresh();
          } else {
            // Reconcile even with a live socket: an event can arrive while a local
            // action is pending, or be missed during a brief reconnect.
            offlineTimer = setTimeout(refresh, client ? 5000 : 2000);
          }
        }
      }
    }

    // Subscribe before the first fetch so a change in between is not missed; every reconnect fetches again.
    const subscription = client?.subscribe(`/topic/game/${gameId}/room-updated`, () => void refresh());
    void refresh();

    return () => {
      controller.abort();
      clearTimeout(offlineTimer);
      subscription?.unsubscribe();
    };
  }, [gameId, playerId, closed, client]);

  /** `preview` shows the expected result right away; it is rolled back if the server refuses. */
  async function runAction(
    action: () => Promise<JoinedRoom | void>,
    onError: (cause: unknown) => void,
    preview?: (current: JoinedRoom) => JoinedRoom,
  ) {
    if (actionPending.current || closed) return;
    actionPending.current = true;
    revision.current += 1;
    setBusy(true);
    setError('');
    const previous = room;
    if (preview) setRoom(preview(room));
    try {
      const updated = await action();
      if (updated) {
        setRoom(updated);
        onRoomChange?.(updated);
      }
    } catch (cause) {
      setRoom(previous);
      if (cause instanceof RoomRequestError && [403, 404].includes(cause.status)) {
        setKicked(kickFrom(cause));
        setClosed(true);
      } else onError(cause);
    } finally {
      actionPending.current = false;
      setBusy(false);
    }
  }
  async function leave() {
    await runAction(
      async () => {
        await leaveRoom(room);
        onLeft();
      },
      () => setError('Could not leave. Please try again.'),
    );
  }
  /** Leaves the server room but keeps the current screen mounted for a client-side replay. */
  async function leaveWithoutRedirect() {
    let left = false;
    await runAction(
      async () => {
        await leaveRoom(room);
        left = true;
      },
      () => setError('Could not leave. Please try again.'),
    );
    return left;
  }
  return { room, error, closed, kicked, busy, runAction, setError, leave, leaveWithoutRedirect };
}
