import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import { RoomSession } from '../components/room/RoomSession';
import { PlayerLimit } from '../components/room/player-limit/PlayerLimit';
import { RobotLineup } from '../components/room/player-limit/RobotLineup';
import type { CreatedRoom, JoinedRoom } from '../api/gameApi';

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
  const [maxPlayers, setMaxPlayers] = useState(DEFAULT_PLAYER_LIMIT);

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
            How many robots are rolling into this arena? You can change it until the battle starts.
          </p>
          <RobotLineup count={maxPlayers} />
          <PlayerLimit value={maxPlayers} disabled={isCreating} framed={false} onChange={setMaxPlayers} />
          {isCreating && <output>Creating room…</output>}
          {error && (
            <p role="alert" className="m-0 text-hazard">
              {error}
            </p>
          )}
          <Button
            size="large"
            className="border-robot-orange bg-robot-orange uppercase tracking-wide text-text-light shadow-[0_0_22px_rgba(231,111,40,0.45)] hover:bg-[#f2833f] focus-visible:bg-[#f2833f] active:border-robot-orange active:bg-[#c95d1f]"
            onClick={() => onCreate(maxPlayers)}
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
