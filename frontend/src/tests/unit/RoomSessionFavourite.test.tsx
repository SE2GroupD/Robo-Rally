import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RoomSession } from '../../features/game/components/room/RoomSession';
import { useMyProfile } from '../../features/game/hooks/useMyProfile';
import type { JoinedRoom } from '../../features/game/api/roomApi';

const room = {
  gameId: 'g1',
  roomCode: 'ABC234',
  playerId: 'p1',
  hostPlayerId: 'p1',
  status: 'WAITING',
  players: [],
} as JoinedRoom;
vi.mock('../../features/game/hooks/useMyProfile', () => ({ useMyProfile: vi.fn() }));
vi.mock('../../features/game/hooks/useRoomSession', () => ({
  useRoomSession: () => ({ room, busy: false, error: '', closed: false, kicked: false }),
}));
vi.mock('../../features/game/hooks/useRoomSetup', () => ({
  useRoomSetup: () => ({ isHost: true, selectedAvatarId: null, takenAvatarIds: [], missingSelections: [] }),
}));
vi.mock('../../features/game/hooks/useKickPlayer', () => ({ useKickPlayer: () => vi.fn() }));
vi.mock('../../features/game/components/room/robot-section/RobotSelection', () => ({
  RobotSelection: ({ onSaveFavourite }: { onSaveFavourite?: (id: number) => void }) => (
    <button type="button" onClick={() => onSaveFavourite?.(4)}>
      Save robot 4
    </button>
  ),
}));
vi.mock('../../features/game/components/room/room-code/RoomCode', () => ({ RoomCode: () => null }));
vi.mock('../../features/game/components/room/room-visability/RoomVisibility', () => ({ RoomVisibility: () => null }));
vi.mock('../../features/game/components/room/player-section/PlayerSection', () => ({ PlayerSection: () => null }));
vi.mock('../../features/game/components/room/player-limit/PlayerLimit', () => ({ PlayerLimit: () => null }));
vi.mock('../../features/game/components/room/map-selection/MapSelection', () => ({ MapSelection: () => null }));
vi.mock('../../features/game/components/room/game-settings/GameSettings', () => ({ GameSettings: () => null }));
vi.mock('../../features/game/components/room/launch-bar/LaunchBar', () => ({ LaunchBar: () => null }));

it('saves the chosen favourite while preserving the other profile fields', async () => {
  const save = vi.fn();
  const profile = { playerName: 'Pilot', favouriteRobot: 2, profilePicture: 'picture' };
  vi.mocked(useMyProfile).mockReturnValue({ profile, save, isSaving: false, saveError: '' } as never);
  render(<RoomSession initialRoom={room} onLeft={vi.fn()} />);
  await userEvent.click(screen.getByRole('button', { name: 'Save robot 4' }));
  expect(save).toHaveBeenCalledWith({ ...profile, favouriteRobot: 4 });
});
