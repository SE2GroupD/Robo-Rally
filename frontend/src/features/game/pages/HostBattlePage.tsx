import { Navigate } from 'react-router-dom';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { RoomSession } from '../components/room/RoomSession';
import { RobotLineup } from '../components/room/player-limit/RobotLineup';
import type { CreatedRoom, JoinedRoom } from '../api/roomApi';

/** Rooms open with every seat available; the host sets the player limit inside the room. */
const DEFAULT_PLAYER_LIMIT = 6;

interface HostBattlePageProps {
  username: string;
  room: CreatedRoom | null;
  isCreating: boolean;
  error: string;
  onCreate: (maxPlayers: number) => void;
  onBack: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
}

export function HostBattlePage({ username, room, isCreating, error, onCreate, onBack, onRoomChange }: HostBattlePageProps) {
  if (room?.status === 'STARTED') {
    return <Navigate to="/game" replace />;
  }

  return (
    <MenuScreen
      img={roboRallyImage}
      subtitle={`Pilot ${username}`}
      title="Battle Room"
      panelClassName={room ? 'max-w-6xl' : undefined}
    >
      {room ? (
        <RoomSession initialRoom={room} onLeft={onBack} onRoomChange={onRoomChange} />
      ) : (
        <>
          <p className="m-0 text-center text-text-muted">
            Open an arena and invite your friends. You can set the player limit inside the room.
          </p>
          <RobotLineup />
          {isCreating && <output>Creating room…</output>}
          {error && (
            <p role="alert" className="m-0 text-hazard">
              {error}
            </p>
          )}
          <Button
            size="large"
            className="border-robot-orange bg-robot-orange uppercase tracking-wide text-text-light shadow-[0_0_22px_rgba(231,111,40,0.45)] hover:bg-[#f2833f] focus-visible:bg-[#f2833f] active:border-robot-orange active:bg-[#c95d1f]"
            onClick={() => onCreate(DEFAULT_PLAYER_LIMIT)}
            disabled={isCreating}
          >
            {error ? 'Retry' : 'Open the Arena'}
          </Button>
          <Button onClick={onBack} disabled={isCreating} variant="secondary">
            Retreat to Base
          </Button>
        </>
      )}
    </MenuScreen>
  );
}
