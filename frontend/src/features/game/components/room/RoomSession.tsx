import type { JoinedRoom } from '../../api/roomApi';
import { useRoomSession } from '../../hooks/useRoomSession';
import { useRoomSetup } from '../../hooks/useRoomSetup';
import { useKickPlayer } from '../../hooks/useKickPlayer';
import { RoomUnavailable } from './RoomUnavailable';
import { KickedNotice } from './kick-player/KickedNotice';
import { RoomCode } from './room-code/RoomCode';
import { PlayerSection } from './player-section/PlayerSection';
import { RobotSelection } from './robot-section/RobotSelection';
import { RobotName } from './robot-section/RobotName';
import { RoomVisibility } from './room-visability/RoomVisibility';
import { PlayerLimit } from './player-limit/PlayerLimit';
import { MapSelection } from './map-selection/MapSelection';
import { LaunchBar } from './launch-bar/LaunchBar';
import { StartConfirmationDialog } from './launch-bar/StartConfirmationDialog';
import { GameSettings } from './game-settings/GameSettings';
import { playerSetupReason } from '../../data/roomReadiness';
import { useMyProfile } from '../../hooks/useMyProfile';

interface RoomSessionProps {
  initialRoom: JoinedRoom;
  onLeft: () => void;
  onRoomChange?: (room: JoinedRoom) => void;
}

export function RoomSession(props: RoomSessionProps) {
  const session = useRoomSession(props);
  const setup = useRoomSetup(session);
  const kick = useKickPlayer(session);
  const { profile, isSaving, saveError, save } = useMyProfile();
  const { room, busy, error, closed, kicked } = session;
  const { isHost, selectedAvatarId, takenAvatarIds, setupError, startBlockReason } = setup;
  if (kicked) return <KickedNotice reason={kicked.reason} onLeft={props.onLeft} />;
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
      <RobotSelection
        selectedAvatarId={selectedAvatarId}
        takenAvatarIds={takenAvatarIds}
        favouriteRobotId={profile?.favouriteRobot}
        onSaveFavourite={profile ? (avatarId) => void save({ ...profile, favouriteRobot: avatarId }) : undefined}
        favouriteSaving={isSaving}
        favouriteError={saveError}
        onSelect={setup.chooseRobot}
      >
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
      <PlayerSection room={room} onKick={isHost ? kick : undefined} />
      {/* Guests only hear about the game settings when the host turned something on. */}
      {!isHost && (room.wormInStartingDecks || room.trojanHorseInStartingDecks) && <GameSettings value={room} />}
      <MapSelection
        room={room}
        error={setupError}
        onMap={(mapId) => setup.updateSetup('map', { mapId })}
        onStart={(position) => setup.updateSetup('start-tile', { mapId: room.mapId!, position })}
      />
      {isHost && <GameSettings value={room} onChange={setup.changeDeckOptions} disabled={busy} />}

      <LaunchBar
        isHost={isHost}
        busy={busy}
        startBlockReason={startBlockReason}
        missingSelections={setup.missingSelections}
        setupReason={playerSetupReason(room.players.find((player) => player.playerId === room.playerId))}
        onStart={() => setup.start()}
        onLeave={session.leave}
      />
      {setup.confirmingStart && <StartConfirmationDialog onConfirm={() => setup.start(true)} onCancel={setup.cancelStart} />}
    </div>
  );
}
