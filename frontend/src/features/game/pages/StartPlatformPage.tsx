import { useCallback, useEffect, useRef, useState } from 'react';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { useGlobalSocket } from '../hooks/useGlobalSocket';
import {
  joinPublicRoom,
  listPublicRooms,
  PUBLIC_ROOM_STATUSES,
  rejoinPublicRoom,
  type JoinedRoom,
  type PublicRoom,
  type PublicRoomStatus,
} from '../api/roomApi';

const STATUS_LABELS: Record<PublicRoomStatus, string> = {
  OPEN: 'Open',
  FULL: 'Full',
  STARTED: 'Started',
  FINISHED: 'Finished',
};

interface StartPlatformPageProps {
  username: string;
  onBack: () => void;
  onJoined: (room: JoinedRoom) => void;
}

export function StartPlatformPage({ username, onBack, onJoined }: StartPlatformPageProps) {
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [error, setError] = useState('');
  const [joinError, setJoinError] = useState('');
  const [statusFilter, setStatusFilter] = useState<PublicRoomStatus | 'ALL'>('ALL');
  const [isLoading, setIsLoading] = useState(true);
  const [joiningGameId, setJoiningGameId] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasLoaded = useRef(false);
  const latestLoad = useRef(0);
  const client = useGlobalSocket();

  const loadRooms = useCallback(async (signal?: AbortSignal, showLoading = true) => {
    if (signal?.aborted) return;
    const requestId = ++latestLoad.current;
    const isCurrent = () => mounted.current && !signal?.aborted && requestId === latestLoad.current;
    if (showLoading) {
      setIsLoading(true);
      setError('');
    }
    try {
      const publicRooms = await listPublicRooms(signal);
      if (isCurrent()) {
        setRooms(publicRooms);
        setError('');
      }
    } catch (cause) {
      if (isCurrent()) {
        setError(cause instanceof Error ? cause.message : 'Could not load public rooms.');
      }
    } finally {
      if (isCurrent()) {
        hasLoaded.current = true;
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    // Listen before loading so a change in between is not missed; a reconnect loads the list again.
    const subscription = client?.subscribe('/topic/public-rooms', () => void loadRooms(controller.signal, false));
    void Promise.resolve().then(() => loadRooms(controller.signal, !hasLoaded.current));
    // Only without a live connection is there nobody to tell us, so ask now and then.
    const offlineTimer = client ? undefined : window.setInterval(() => void loadRooms(controller.signal, false), 5000);
    return () => {
      mounted.current = false;
      controller.abort();
      subscription?.unsubscribe();
      window.clearInterval(offlineTimer);
    };
  }, [loadRooms, client]);

  async function handleJoin(room: PublicRoom) {
    setJoiningGameId(room.gameId);
    setJoinError('');
    try {
      const joinedRoom = room.mine ? await rejoinPublicRoom(room.gameId) : await joinPublicRoom(room.gameId, username);
      if (mounted.current) onJoined(joinedRoom);
    } catch (cause) {
      if (mounted.current) {
        setJoinError(cause instanceof Error ? cause.message : 'Could not join the room.');
        void loadRooms(undefined, false);
      }
    } finally {
      if (mounted.current) setJoiningGameId(null);
    }
  }

  const visibleRooms = rooms.filter((room) => statusFilter === 'ALL' || room.status === statusFilter);

  return (
    <MenuScreen img={roboRallyImage} panelClassName="max-w-5xl" subtitle={`Pilot ${username}`} title="Start Platform">
      <p className="m-0 text-sm text-text-muted">Find a public match. To host one, choose Public in your Battle Room.</p>
      {(joinError || error) && (
        <p className="m-0 text-sm text-hazard" role="alert">
          {joinError || error}
        </p>
      )}
      <div className="grid gap-5">
        <section className="rounded border border-metal-light p-4" aria-labelledby="public-rooms-heading">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 text-lg font-bold" id="public-rooms-heading">
              Public rooms
            </h2>
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2 text-sm">
                Status
                <select
                  className="rounded border border-metal-light bg-slate-900 px-2 py-1"
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as PublicRoomStatus | 'ALL')}
                >
                  <option value="ALL">All</option>
                  {PUBLIC_ROOM_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </label>
              <Button
                disabled={isLoading || Boolean(joiningGameId)}
                onClick={() => {
                  setJoinError('');
                  void loadRooms();
                }}
                size="small"
                variant="secondary"
              >
                {isLoading ? 'Refreshing…' : 'Refresh'}
              </Button>
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-3" aria-live="polite">
            {!isLoading && visibleRooms.length === 0 && (
              <p className="m-0 text-text-muted">
                {statusFilter === 'ALL' ? 'No public rooms.' : 'No public rooms with this status.'}
              </p>
            )}
            {visibleRooms.map((room) => {
              const action = room.mine && room.status !== 'FINISHED' ? 'Rejoin' : room.status === 'OPEN' ? 'Join' : null;
              return (
                <article
                  className="flex flex-wrap items-center justify-between gap-3 rounded border border-metal-dark bg-black/15 p-3"
                  key={room.gameId}
                >
                  <div className="min-w-0 flex-1">
                    <h3 className="m-0 break-words font-bold">{room.roomName}</h3>
                    <p className="mb-0 mt-1 text-sm text-text-muted">
                      Host: {room.hostPlayerName} · {room.playerCount} / {room.maxPlayers} pilots
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-metal-light px-2 py-1 text-sm">{STATUS_LABELS[room.status]}</span>
                    {room.mine && room.status !== 'FINISHED' && <span className="text-sm font-bold">Mine</span>}
                    {action && (
                      <Button disabled={Boolean(joiningGameId)} onClick={() => void handleJoin(room)} size="small">
                        {joiningGameId === room.gameId ? `${action}ing…` : action}
                      </Button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>
      <Button className="w-full" disabled={Boolean(joiningGameId)} onClick={onBack} variant="secondary">
        Back to Menu
      </Button>
    </MenuScreen>
  );
}
