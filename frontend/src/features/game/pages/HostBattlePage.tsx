import { useEffect, useRef } from 'react';
import { Navigate } from 'react-router-dom';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { RoomSession } from '../components/room/RoomSession';
import { PausedGamesReminder } from '../components/room/PausedGamesReminder';
import { ReadyHold, StartCountdown } from '../components/room/start-countdown/StartCountdown';
import { useStartCountdown } from '../hooks/useStartCountdown';
import type { CreatedRoom, JoinedRoom } from '../api/roomApi';

/** Rooms open with every seat available; the host sets the player limit inside the room. */
const DEFAULT_PLAYER_LIMIT = 6;

interface HostBattlePageProps {
  username: string;
  room: CreatedRoom | null;
  error: string;
  onCreate: (maxPlayers: number) => void;
  onBack: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
  otherPausedRooms?: readonly JoinedRoom[];
  onRejoinPausedGame?: (gameId: string) => void;
  onRefreshPausedRooms?: () => void;
}

export function HostBattlePage({
  username,
  room,
  error,
  onCreate,
  onBack,
  onRoomChange,
  otherPausedRooms,
  onRejoinPausedGame,
  onRefreshPausedRooms,
}: HostBattlePageProps) {
  const requested = useRef(false);
  const countdown = useStartCountdown(room?.status);

  // Hosting goes straight into the lobby, so the room is opened as soon as the page shows.
  useEffect(() => {
    if (room || requested.current) return;
    requested.current = true;
    onCreate(DEFAULT_PLAYER_LIMIT);
  }, [room, onCreate]);

  if (countdown.enterGame) {
    // The countdown's last frame stays up until the game screen takes over, so nothing flickers between.
    return (
      <>
        <ReadyHold />
        <Navigate to="/game" replace />
      </>
    );
  }

  return (
    <MenuScreen
      img={roboRallyImage}
      subtitle={`Pilot ${username}`}
      title="Battle Room"
      panelClassName={room ? 'max-w-6xl' : undefined}
    >
      {otherPausedRooms && otherPausedRooms.length > 0 && onRejoinPausedGame && (
        <PausedGamesReminder pausedRooms={otherPausedRooms} onRejoin={onRejoinPausedGame} onRefresh={onRefreshPausedRooms} />
      )}
      {room ? (
        <RoomSession initialRoom={room} onLeft={onBack} onRoomChange={onRoomChange} />
      ) : error ? (
        <>
          <p role="alert" className="m-0 text-hazard">
            {error}
          </p>
          <Button size="large" onClick={() => onCreate(DEFAULT_PLAYER_LIMIT)}>
            Retry
          </Button>
          <Button onClick={onBack} variant="secondary">
            Retreat to Base
          </Button>
        </>
      ) : (
        <output className="text-center text-text-muted">Opening your arena…</output>
      )}
      {countdown.counting && <StartCountdown onDone={countdown.finish} />}
    </MenuScreen>
  );
}
