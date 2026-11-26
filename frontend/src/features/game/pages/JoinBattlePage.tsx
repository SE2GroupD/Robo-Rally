import { useCallback, useEffect, useRef, useState, type SubmitEvent } from 'react';
import { Navigate } from 'react-router-dom';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { TextInput } from '../../../foundation/components/text-input/TextInput';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { RoomSession } from '../components/room/RoomSession';
import { ReadyHold, StartCountdown } from '../components/room/start-countdown/StartCountdown';
import { useStartCountdown } from '../hooks/useStartCountdown';
import { JoinAlert } from '../components/room/join-alert/JoinAlert';
import { joinPublicRoom, joinRoom, listPublicRooms, PUBLIC_ROOM_STATUSES, rejoinPublicRoom, RoomFullError, type JoinedRoom, type PublicRoom, type PublicRoomStatus,} from '../api/roomApi';
import { useGlobalSocket } from '../hooks/useGlobalSocket';

const STATUS_LABELS: Record<PublicRoomStatus, string> = {
  OPEN: 'Open',
  FULL: 'Full',
  STARTED: 'Started',
  FINISHED: 'Finished',
};

interface JoinBattlePageProps {
  username: string;
  room: JoinedRoom | null;
  onJoined: (room: JoinedRoom) => void;
  onBack: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
}

export function JoinBattlePage({ username, room, onJoined, onBack, onRoomChange }: JoinBattlePageProps) {
  const [roomCode, setRoomCode] = useState('');
  const [privateError, setPrivateError] = useState('');
  const [errorTitle, setErrorTitle] = useState('');
  const [isJoining, setIsJoining] = useState(false);
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [publicError, setPublicError] = useState('');
  const [joinError, setJoinError] = useState('');
  const [statusFilter, setStatusFilter] =
  useState<PublicRoomStatus | 'ALL'>('ALL');
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [joiningGameId, setJoiningGameId] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasLoaded = useRef(false);
  const latestLoad = useRef(0);
  const joining = useRef(false);
  const countdown = useStartCountdown(room?.status);
  const client = useGlobalSocket();

  const loadRooms = useCallback(async (signal?: AbortSignal, showLoading = true) => {
    if (signal?.aborted) return;

    const requestId = ++latestLoad.current;
    const isCurrent = () =>
      mounted.current &&
      !signal?.aborted &&
      requestId === latestLoad.current;

    if (showLoading) {
      setIsLoadingRooms(true);
      setPublicError('');
    }

    try {
      const publicRooms = await listPublicRooms(signal);

      if (isCurrent()) {
        setRooms(publicRooms);
        setPublicError('');
      }
    } catch (cause) {
      if (isCurrent()) {
        setPublicError(
          cause instanceof Error
            ? cause.message
            : 'Could not load public rooms.',
        );
      }
    } finally {
      if (isCurrent()) {
        hasLoaded.current = true;
        setIsLoadingRooms(false);
      }
    }
  }, []);

  useEffect(() => {
    if (room) return;

    mounted.current = true;
    const controller = new AbortController();
    const subscription = client?.subscribe('/topic/public-rooms', () => void loadRooms(controller.signal, false));    void Promise.resolve().then(() => loadRooms(controller.signal, !hasLoaded.current));
    const offlineTimer = client ? undefined : window.setInterval(() => void loadRooms(controller.signal, false), 5000);
    return () => {
      mounted.current = false;
      controller.abort();
      subscription?.unsubscribe();
      window.clearInterval(offlineTimer);
    };
  }, [room, loadRooms, client]);

  if (countdown.enterGame) {
    // The countdown's last frame stays up until the game screen takes over, so nothing flickers between.
    return (
      <>
        <ReadyHold />
        <Navigate to="/game" replace />
      </>
    );
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (joining.current) return;
    const code = roomCode.trim();
    if (!code) {
      setErrorTitle('');
      setPrivateError('Enter a room code.');
      return;
    }

    joining.current = true;
    setIsJoining(true);
    setPrivateError('');
    try {
      onJoined(await joinRoom(code, username));
    } catch (cause) {
      setErrorTitle(cause instanceof RoomFullError ? "Arena's full!" : "Can't join this room");
      setPrivateError(
        cause instanceof Error && !(cause instanceof SyntaxError) ? cause.message : 'Could not join the room. Please try again.',
      );
    } finally {
      joining.current = false;
      setIsJoining(false);
    }
  }

  async function handlePublicJoin(publicRoom: PublicRoom) {
    if (joining.current) return;

    joining.current = true;
    setJoiningGameId(publicRoom.gameId);
    setJoinError('');

    try {
      const joinedRoom = publicRoom.mine
        ? await rejoinPublicRoom(publicRoom.gameId)
        : await joinPublicRoom(publicRoom.gameId, username);

      if (mounted.current) onJoined(joinedRoom);
    } catch (cause) {
      if (mounted.current) {
        setJoinError(
          cause instanceof Error
            ? cause.message
            : 'Could not join the room.',
        );

        void loadRooms(undefined, false);
      }
    } finally {
      joining.current = false;

      if (mounted.current) setJoiningGameId(null);
    }
  }

  const isBusy = isJoining || Boolean(joiningGameId);
  const visibleRooms = rooms.filter(
    (publicRoom) =>
      statusFilter === 'ALL' || publicRoom.status === statusFilter,
  );

  return (
    <MenuScreen
      img={roboRallyImage}
      subtitle={`Pilot ${username}`}
      title={room ? 'Battle Room' : 'Join Battle'}
      panelClassName="max-w-6xl"
      variant="task"
    >
      {room ? (
        <RoomSession initialRoom={room} onLeft={onBack} onRoomChange={onRoomChange} />
      ) : (
        <>
          <p className="m-0 text-center text-text-muted">Choose an open battle or enter a private room code.</p>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,3fr)_minmax(18rem,2fr)]">
            <section className="rounded border border-[#343a40] p-4" aria-labelledby="public-battles-heading">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-bold" id="public-battles-heading">
                    Public battles
                  </h2>
                  <p className="mb-0 mt-1 text-sm text-text-muted">
                    Browse public battles or rejoin your game.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    Status
                    <select
                      className="rounded border border-metal-light bg-slate-900 px-2 py-1"
                      value={statusFilter}
                      onChange={(event) =>
                        setStatusFilter(event.target.value as PublicRoomStatus | 'ALL')
                      }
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
                    disabled={isLoadingRooms || isBusy}
                    onClick={() => {
                      setJoinError('');
                      void loadRooms();
                    }}
                    size="small"
                    variant="secondary"
                  >
                    {isLoadingRooms ? 'Refreshing…' : 'Refresh'}
                  </Button>
                </div>
              </div>
              {(joinError || publicError) && (
                <p className="mb-0 mt-3 text-sm text-hazard" role="alert">
                  {joinError || publicError}
                </p>
              )}
              <div className="mt-4 flex flex-col gap-3" aria-live="polite">
                {isLoadingRooms && rooms.length === 0 && (
                  <p className="m-0 text-text-muted">
                    Loading public battles…
                  </p>
                )}

                {!isLoadingRooms && visibleRooms.length === 0 && (
                  <p className="m-0 text-text-muted">
                    {statusFilter === 'ALL'
                      ? 'No public rooms.'
                      : 'No public rooms with this status.'}
                  </p>
                )}

                {visibleRooms.map((publicRoom) => {
                  const action =
                    publicRoom.mine && publicRoom.status !== 'FINISHED'
                      ? 'Rejoin'
                      : publicRoom.status === 'OPEN'
                        ? 'Join'
                        : null;

                  return (
                    <article
                      className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#343a40] bg-black/15 p-3"
                      key={publicRoom.gameId}
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="m-0 break-words font-bold">
                          {publicRoom.roomName}
                        </h3>
                        <p className="mb-0 mt-1 text-sm text-text-muted">
                          Host: {publicRoom.hostPlayerName} · {publicRoom.playerCount} / {publicRoom.maxPlayers} pilots
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="rounded border border-metal-light px-2 py-1 text-sm">
                          {STATUS_LABELS[publicRoom.status]}
                        </span>

                        {publicRoom.mine && publicRoom.status !== 'FINISHED' && (
                          <span className="text-sm font-bold">Mine</span>
                        )}

                        {action && (
                          <Button
                            disabled={isBusy}
                            onClick={() => void handlePublicJoin(publicRoom)}
                            size="small"
                          >
                            {joiningGameId === publicRoom.gameId
                              ? action === 'Rejoin'
                                ? 'Rejoining…'
                                : 'Joining…'
                              : action}
                          </Button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>

            <section className="rounded border border-[#343a40] bg-black/15 p-4" aria-labelledby="private-battle-heading">
              <h2 className="m-0 text-lg font-bold" id="private-battle-heading">
                Private battle
              </h2>
              <p className="mb-4 mt-1 text-sm text-text-muted">Use the room code shared by your host.</p>
              <form className="flex flex-col gap-4" onSubmit={handleSubmit} noValidate>
                <TextInput
                  label="Room code"
                  name="roomCode"
                  value={roomCode}
                  onChange={(event) => {
                    setRoomCode(event.target.value);
                    setPrivateError('');
                  }}
                  disabled={isBusy}
                  autoComplete="off"
                  spellCheck={false}
                  required
                  aria-invalid={Boolean(privateError)}
                  aria-describedby={privateError ? 'join-error' : undefined}
                />
                {privateError && <JoinAlert id="join-error" title={errorTitle} message={privateError} />}
                {isJoining && <output className="m-0 text-center">Joining room…</output>}
                <Button className="w-full" type="submit" size="large" disabled={isBusy}>
                  {privateError ? 'Try Again' : 'Join Private Room'}
                </Button>
              </form>
            </section>
          </div>
        </>
      )}
      {!room && (
        <Button className="w-full" onClick={onBack} disabled={isBusy} variant="secondary">
          Back to Menu
        </Button>
      )}
      {countdown.counting && <StartCountdown onDone={countdown.finish} />}
    </MenuScreen>
  );
}
