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
    <div className="lobby-stagger relative flex min-h-0 flex-1 flex-col gap-4">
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

      <div className="mt-2 flex flex-col gap-3">
        {!isHost && <output className="m-0 text-center text-text-muted">Waiting for the host to start the battle.</output>}
        {isHost && startBlockReason && (
          <output className="m-0 text-center text-sm font-medium text-amber-300">{startBlockReason}</output>
        )}
        {isHost && (
          <Button
            size="large"
            disabled={busy || Boolean(startBlockReason)}
            onClick={setup.start}
            className="border-robot-orange bg-robot-orange uppercase tracking-wide text-text-light shadow-[0_0_22px_rgba(231,111,40,0.45)] hover:bg-[#f2833f] focus-visible:bg-[#f2833f] active:border-robot-orange active:bg-[#c95d1f]"
          >
            Start Battle
          </Button>
        )}
        <Button disabled={busy} onClick={session.leave} variant="secondary">
          Leave Room
        </Button>
        {isHost && <p className="m-0 text-center text-xs text-text-muted">Leaving closes this room for everyone.</p>}
      </div>
    </div>
  );
}
