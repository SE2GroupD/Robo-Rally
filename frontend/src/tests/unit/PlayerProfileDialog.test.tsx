import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as profileApi from '../../features/game/api/profileApi';
import type { JoinedRoom } from '../../features/game/api/roomApi';
import { PlayerProfileDialog } from '../../features/game/components/profile/PlayerProfileDialog';
import { PlayerSection } from '../../features/game/components/room/player-section/PlayerSection';

vi.mock('../../features/game/api/profileApi', () => ({
  fetchPlayerProfile: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(profileApi.fetchPlayerProfile).mockReset();
});

describe('PlayerProfileDialog', () => {
  it("shows the player's avatar, favourite robot and bio", async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockResolvedValue({ favouriteRobot: 3, avatarId: 2, bio: 'Fast and furious' });

    render(<PlayerProfileDialog playerId="p2" playerName="Bob" onClose={vi.fn()} />);

    expect(await screen.findByText('Fast and furious')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Bob' })).toBeInTheDocument();
    expect(screen.getByAltText('Rocket avatar')).toBeInTheDocument();
    expect(screen.getByAltText('Robot 3')).toBeInTheDocument();
    expect(profileApi.fetchPlayerProfile).toHaveBeenCalledWith('p2', expect.any(AbortSignal));
  });

  it('says so when the player has not filled in their profile', async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: null });

    render(<PlayerProfileDialog playerId="p2" playerName="Bob" onClose={vi.fn()} />);

    expect(await screen.findByText('No bio yet')).toBeInTheDocument();
    expect(screen.getByText('Not chosen yet')).toBeInTheDocument();
  });

  it('reports a profile that cannot be loaded', async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockRejectedValue(new Error('Could not load this profile. Please try again.'));

    render(<PlayerProfileDialog playerId="p2" playerName="Bob" onClose={vi.fn()} />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Could not load this profile');
  });

  it('closes from the button', async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: null });
    const onClose = vi.fn();
    render(<PlayerProfileDialog playerId="p2" playerName="Bob" onClose={onClose} />);
    await screen.findByText('No bio yet');

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('profiles in the lobby player list', () => {
  const room: JoinedRoom = {
    gameId: 'g1',
    roomCode: 'ABCDEF',
    playerId: 'p1',
    hostPlayerId: 'p1',
    status: 'WAITING',
    players: [
      { playerId: 'p1', playerName: 'Ada', avatarId: 1 },
      { playerId: 'p2', playerName: 'Bob', avatarId: 2 },
    ],
  };

  it("opens a player's profile when their name is clicked", async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockResolvedValue({ favouriteRobot: 5, avatarId: null, bio: 'Hello from Bob' });
    render(<PlayerSection room={room} />);

    await userEvent.click(screen.getByRole('button', { name: "View Bob's profile" }));

    expect(await screen.findByText('Hello from Bob')).toBeInTheDocument();
    expect(profileApi.fetchPlayerProfile).toHaveBeenCalledWith('p2', expect.any(AbortSignal));
  });

  it('closes the profile and goes back to the list', async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: 'Hello from Bob' });
    render(<PlayerSection room={room} />);
    await userEvent.click(screen.getByRole('button', { name: "View Bob's profile" }));
    await screen.findByText('Hello from Bob');

    await userEvent.click(screen.getByRole('button', { name: 'Close' }));

    await waitFor(() => expect(screen.queryByText('Hello from Bob')).not.toBeInTheDocument());
  });

  it('lets me open my own profile card too', async () => {
    vi.mocked(profileApi.fetchPlayerProfile).mockResolvedValue({ favouriteRobot: null, avatarId: null, bio: null });
    render(<PlayerSection room={room} />);

    await userEvent.click(screen.getByRole('button', { name: "View Ada's profile" }));

    expect(profileApi.fetchPlayerProfile).toHaveBeenCalledWith('p1', expect.any(AbortSignal));
  });
});
