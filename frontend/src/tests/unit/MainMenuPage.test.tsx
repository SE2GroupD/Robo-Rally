import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MainMenuPage } from '../../features/menu/pages/MainMenuPage';

function renderMenu(
  props: {
    isGuest?: boolean;
    pictureSrc?: string;
    onProfile?: () => void;
    onLogout?: () => void;
    onChangePassword?: () => void;
    onCreateMap?: () => void;
    onDeleteAccount?: () => void;
  } = {},
) {
  const onProfile = props.onProfile ?? vi.fn();
  render(
    <MainMenuPage
      username="Ada"
      isGuest={props.isGuest}
      pictureSrc={props.pictureSrc}
      onLogout={props.onLogout ?? vi.fn()}
      onChangePassword={props.onChangePassword ?? vi.fn()}
      onDeleteAccount={props.onDeleteAccount ?? vi.fn()}
      onStartGame={vi.fn()}
      onHostBattle={vi.fn()}
      onJoinBattle={vi.fn()}
      onMatchHistory={vi.fn()}
      onCreateMap={props.onCreateMap}
      onProfile={onProfile}
    />,
  );
  return onProfile;
}

describe('MainMenuPage profile menu', () => {
  it('opens the personal map creator', async () => {
    const onCreateMap = vi.fn();
    renderMenu({ onCreateMap });
    await userEvent.click(screen.getByRole('button', { name: 'Create Map' }));
    expect(onCreateMap).toHaveBeenCalledOnce();
  });

  it('opens my profile through Edit Profile in the profile menu', async () => {
    const onProfile = renderMenu();

    await userEvent.click(screen.getByRole('button', { name: 'My Profile' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Edit Profile' }));

    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('You need to log in to edit your profile.')).not.toBeInTheDocument();
  });

  it('keeps the profile in the corner, out of the list of menu buttons', () => {
    renderMenu();
    const profile = screen.getByRole('button', { name: 'My Profile' });
    const menuButton = screen.getByRole('button', { name: 'Start Training Run' });

    expect(profile.closest('section')).toBeNull();
    expect(menuButton.closest('section')).not.toBeNull();
    expect(profile.closest('.absolute')).toHaveClass('right-4', 'top-4');
  });

  it('shows my picture inside the circle', () => {
    renderMenu({ pictureSrc: '/rocket.svg' });

    expect(screen.getByRole('button', { name: 'My Profile' }).querySelector('img')).toHaveAttribute('src', '/rocket.svg');
  });

  it('has Log Out in the profile menu, not in the list of menu buttons', async () => {
    const onLogout = vi.fn();
    renderMenu({ onLogout });

    expect(screen.queryByRole('button', { name: 'Log Out' })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Log Out' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'My Profile' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Log Out' }));

    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('is disabled for a guest and says they need to log in', async () => {
    const onProfile = renderMenu({ isGuest: true });
    const button = screen.getByRole('button', { name: 'My Profile' });

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('You need to log in to edit your profile.');
    await userEvent.click(button);
    expect(onProfile).not.toHaveBeenCalled();
  });

  it('has Change Password in the profile menu, not in the list of menu buttons', async () => {
    const onChangePassword = vi.fn();
    renderMenu({ onChangePassword });

    expect(screen.queryByRole('button', { name: 'Change Password' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'My Profile' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Change Password' }));

    expect(onChangePassword).toHaveBeenCalledTimes(1);
  });

  it('shows Rejoin Ongoing Game and Quit buttons when the player stepped away from an active match', async () => {
    const onRejoinGame = vi.fn();
    const onQuitGame = vi.fn();
    render(
      <MainMenuPage
        username="Ada"
        onLogout={vi.fn()}
        onChangePassword={vi.fn()}
        onDeleteAccount={vi.fn()}
        onStartGame={vi.fn()}
        onHostBattle={vi.fn()}
        onJoinBattle={vi.fn()}
        onMatchHistory={vi.fn()}
        onProfile={vi.fn()}
        rejoinRoomCode="ABC234"
        onRejoinGame={onRejoinGame}
        onQuitGame={onQuitGame}
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Rejoin Ongoing Game (ABC234)' }));
    expect(onRejoinGame).toHaveBeenCalledTimes(1);

    await userEvent.click(screen.getByRole('button', { name: 'Quit' }));
    expect(onQuitGame).toHaveBeenCalledTimes(1);
  });

  it('lists multiple paused and ongoing games independently while keeping new-game actions enabled', async () => {
    const onRejoinGameById = vi.fn();
    const onQuitGameById = vi.fn();
    const onHostBattle = vi.fn();
    const onJoinBattle = vi.fn();
    render(
      <MainMenuPage
        username="Ada"
        onLogout={vi.fn()}
        onChangePassword={vi.fn()}
        onDeleteAccount={vi.fn()}
        onStartGame={vi.fn()}
        onHostBattle={onHostBattle}
        onJoinBattle={onJoinBattle}
        onMatchHistory={vi.fn()}
        onProfile={vi.fn()}
        ongoingGames={[
          {
            gameId: 'g-paused',
            roomCode: 'PAUS01',
            paused: true,
            pauseEndsAtEpochMs: Date.now() + 4 * 60_000,
            training: false,
          },
          {
            gameId: 'g-active',
            roomCode: 'ACTV02',
            paused: false,
            training: true,
          },
        ]}
        onRejoinGameById={onRejoinGameById}
        onQuitGameById={onQuitGameById}
      />,
    );

    expect(screen.getByText('Your ongoing games (2)')).toBeInTheDocument();
    expect(screen.getByText('Paused')).toBeInTheDocument();
    expect(screen.getByText(/You can host, join, or train in another game while paused/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Rejoin Paused Game (PAUS01)' }));
    expect(onRejoinGameById).toHaveBeenCalledWith('g-paused');

    await userEvent.click(screen.getByRole('button', { name: 'Rejoin Ongoing Game (ACTV02)' }));
    expect(onRejoinGameById).toHaveBeenCalledWith('g-active');

    await userEvent.click(screen.getByRole('button', { name: 'Quit PAUS01' }));
    expect(onQuitGameById).toHaveBeenCalledWith('g-paused');

    // Host Battle and Join Battle remain usable while another game is paused.
    await userEvent.click(screen.getByRole('button', { name: 'Host Battle' }));
    await userEvent.click(screen.getByRole('button', { name: 'Join Battle' }));
    expect(onHostBattle).toHaveBeenCalledTimes(1);
    expect(onJoinBattle).toHaveBeenCalledTimes(1);
  });

  it('has Delete Account in the profile menu, not in the list of menu buttons', async () => {
    const onDeleteAccount = vi.fn();
    renderMenu({ onDeleteAccount });

    expect(screen.queryByRole('button', { name: 'Delete Account' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'My Profile' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Delete Account' }));

    expect(onDeleteAccount).toHaveBeenCalledTimes(1);
  });
});
