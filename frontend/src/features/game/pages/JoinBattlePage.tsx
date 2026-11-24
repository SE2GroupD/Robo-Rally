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
import { joinPublicRoom, joinRoom, listPublicRooms, RoomFullError, type JoinedRoom, type PublicRoom } from '../api/roomApi';
import { useGlobalSocket } from '../hooks/useGlobalSocket';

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
  const [isLoadingRooms, setIsLoadingRooms] = useState(true);
  const [joiningGameId, setJoiningGameId] = useState<string | null>(null);
  const mounted = useRef(true);
  const hasLoaded = useRef(false);
  const joining = useRef(false);
  const countdown = useStartCountdown(room?.status);
  const client = useGlobalSocket();

  const loadRooms = useCallback(async (signal?: AbortSignal, showLoading = true) => {
    if (showLoading) {
      setIsLoadingRooms(true);
      setPublicError('');
    }
    try {
      const publicRooms = await listPublicRooms(signal);
      if (mounted.current && !signal?.aborted) setRooms(publicRooms);
    } catch (cause) {
      if (mounted.current && !signal?.aborted) {
        setPublicError(cause instanceof Error ? cause.message : 'Could not load public rooms.');
      }
    } finally {
      hasLoaded.current = true;
      if (showLoading && mounted.current && !signal?.aborted) setIsLoadingRooms(false);
    }
  }, []);

  useEffect(() => {
    if (room) return;

    mounted.current = true;
    const controller = new AbortController();
    const subscription = client?.subscribe('/topic/public-rooms', () => void loadRooms(undefined, false));
    void Promise.resolve().then(() => loadRooms(controller.signal, !hasLoaded.current));
    const offlineTimer = client ? undefined : window.setInterval(() => void loadRooms(undefined, false), 5000);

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
    setPublicError('');
    try {
      onJoined(await joinPublicRoom(publicRoom.gameId, username));
    } catch (cause) {
      setPublicError(cause instanceof Error ? cause.message : 'Could not join the room.');
      setJoiningGameId(null);
      void loadRooms(undefined, false);
    } finally {
      joining.current = false;
    }
  }

  const isBusy = isJoining || Boolean(joiningGameId);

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
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="m-0 text-lg font-bold" id="public-battles-heading">
                    Public battles
                  </h2>
                  <p className="mb-0 mt-1 text-sm text-text-muted">Join a room that is open to all pilots.</p>
                </div>
                <Button disabled={isLoadingRooms || isBusy} onClick={() => void loadRooms()} size="small" variant="secondary">
                  {isLoadingRooms ? 'Refreshing…' : 'Refresh'}
                </Button>
              </div>
              {publicError && (
                <p className="mb-0 mt-3 text-sm text-hazard" role="alert">
                  {publicError}
                </p>
              )}
              <div className="mt-4 flex flex-col gap-3" aria-live="polite">
                {isLoadingRooms && rooms.length === 0 && <p className="m-0 text-text-muted">Loading public battles…</p>}
                {!isLoadingRooms && rooms.length === 0 && (
                  <p className="m-0 text-text-muted">No public rooms are waiting for players.</p>
                )}
                {rooms.map((publicRoom) => {
                  const full = publicRoom.playerCount >= publicRoom.maxPlayers;
                  return (
                    <article
                      className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#343a40] bg-black/15 p-3"
                      key={publicRoom.gameId}
                    >
                      <div className="min-w-0 flex-1">
                        <h3 className="m-0 break-words font-bold">{publicRoom.roomName}</h3>
                        <p className="mb-0 mt-1 text-sm text-text-muted">
                          Host: {publicRoom.hostPlayerName} · {publicRoom.playerCount} / {publicRoom.maxPlayers} pilots
                        </p>
                      </div>
                      <Button disabled={full || isBusy} onClick={() => void handlePublicJoin(publicRoom)} size="small">
                        {full ? 'Full' : joiningGameId === publicRoom.gameId ? 'Joining…' : 'Join'}
                      </Button>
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
