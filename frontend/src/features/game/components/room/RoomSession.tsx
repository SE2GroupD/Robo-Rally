import { Button } from '../../../../foundation/components/button/Button';
import type { JoinedRoom } from '../../api/roomApi';
import { useRoomSession } from '../../hooks/useRoomSession';
import { useRoomSetup } from '../../hooks/useRoomSetup';
import { RoomUnavailable } from './RoomUnavailable';
import { RoomCode } from './room-code/RoomCode';
import { PlayerSection } from './player-section/PlayerSection';
import { RobotSelection } from './robot-section/RobotSelection';
import { RobotName } from './robot-section/RobotName';
import { RoomVisibility } from './room-visability/RoomVisibility';
import { PlayerLimit } from './player-limit/PlayerLimit';
import { MapSelection } from './map-selection/MapSelection';

interface RoomSessionProps {
  initialRoom: JoinedRoom;
  onLeft: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
}

export function RoomSession(props: RoomSessionProps) {
  const session = useRoomSession(props);
  const setup = useRoomSetup(session);
  const { room, busy, error, closed } = session;
  const { isHost, selectedAvatarId, takenAvatarIds, setupError, startBlockReason } = setup;
  if (closed) return <RoomUnavailable onLeft={props.onLeft} />;
  return (
    <div className="relative flex flex-1 flex-col min-h-0 gap-3">
      {error && (
        <p role="alert" className="m-0 text-hazard">
          {error}
        </p>
      )}

      {isHost && <PlayerLimit value={room.maxPlayers ?? 6} minimum={room.players.length} onChange={setup.changeMaxPlayers} />}
      <RoomCode roomCode={room.roomCode}>
        {isHost && <RoomVisibility publicRoom={Boolean(room.publicRoom)} onChange={setup.changeVisibility} />}
      </RoomCode>
      <RobotSelection selectedAvatarId={selectedAvatarId} takenAvatarIds={takenAvatarIds} onSelect={setup.chooseRobot}>
        {selectedAvatarId !== null && (
          <RobotName
            robotName={setup.robotName}
            avatarId={selectedAvatarId}
            takenNames={setup.takenRobotNames}
            error={setup.robotNameError}
            disabled={busy}
            onSave={setup.renameRobot}
            onSuggest={setup.suggestRobotName}
          />
        )}
      </RobotSelection>
      <PlayerSection room={room} />
      <MapSelection
        room={room}
        error={setupError}
        onMap={(mapId) => setup.updateSetup('map', { mapId })}
        onStart={(position) => setup.updateSetup('start-tile', { mapId: room.mapId!, position })}
      />

      {!isHost && <output className="m-0 text-center text-text-muted">Waiting for the host to start the battle.</output>}

      {isHost && (
        <div className="flex flex-col gap-2">
          {startBlockReason && <output className="m-0 text-center text-sm font-medium text-amber-400">{startBlockReason}</output>}
          <Button size="large" disabled={busy || Boolean(startBlockReason)} onClick={setup.start}>
            Start Battle
          </Button>
        </div>
      )}

      {isHost && <p className="m-0 text-sm text-text-muted">Leaving closes this room for everyone.</p>}
      <Button disabled={busy} onClick={session.leave} variant="secondary">
        Leave Room
      </Button>
    </div>
  );
}
