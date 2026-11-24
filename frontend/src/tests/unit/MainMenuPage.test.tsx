import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MainMenuPage } from '../../features/menu/pages/MainMenuPage';

function renderMenu(props: { isGuest?: boolean; pictureSrc?: string; onProfile?: () => void; onLogout?: () => void } = {}) {
  const onProfile = props.onProfile ?? vi.fn();
  render(
    <MainMenuPage
      username="Ada"
      isGuest={props.isGuest}
      pictureSrc={props.pictureSrc}
      onLogout={props.onLogout ?? vi.fn()}
      onChangePassword={vi.fn()}
      onStartGame={vi.fn()}
      onStartPlatform={vi.fn()}
      onHostBattle={vi.fn()}
      onJoinBattle={vi.fn()}
      onMatchHistory={vi.fn()}
      onProfile={onProfile}
    />,
  );
  return onProfile;
}

describe('MainMenuPage profile circle', () => {
  it('opens my profile from the circle for a logged-in player', async () => {
    const onProfile = renderMenu();

    await userEvent.click(screen.getByRole('button', { name: 'My Profile' }));

    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('You need to log in to edit your profile.')).not.toBeInTheDocument();
  });

  it('keeps the profile circle out of the list of menu buttons', () => {
    renderMenu();
    const circle = screen.getByRole('button', { name: 'My Profile' });
    const menuButton = screen.getByRole('button', { name: 'Start Training Run' });

    expect(circle.closest('section')).toBeNull();
    expect(menuButton.closest('section')).not.toBeNull();
    expect(circle.closest('.absolute')).toHaveClass('right-4', 'top-4');
  });

  it('shows my chosen avatar inside the circle', () => {
    renderMenu({ pictureSrc: '/rocket.svg' });

    expect(screen.getByRole('button', { name: 'My Profile' }).querySelector('img')).toHaveAttribute('src', '/rocket.svg');
  });

  it('is disabled for a guest and says they need to log in', async () => {
    const onProfile = renderMenu({ isGuest: true });
    const button = screen.getByRole('button', { name: 'My Profile' });

    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription('You need to log in to edit your profile.');
    await userEvent.click(button);
    expect(onProfile).not.toHaveBeenCalled();
  });

  it('puts Log Out in the corner next to the profile, not in the list of menu buttons', async () => {
    const onLogout = vi.fn();
    renderMenu({ onLogout });
    const logout = screen.getByRole('button', { name: 'Log Out' });
    const circle = screen.getByRole('button', { name: 'My Profile' });

    expect(logout.closest('section')).toBeNull();
    expect(logout.closest('.absolute')).toBe(circle.closest('.absolute'));
    await userEvent.click(logout);

    expect(onLogout).toHaveBeenCalledTimes(1);
  });

  it('still lists Change Password in the menu panel', () => {
    renderMenu();

    expect(screen.getByRole('button', { name: 'Change Password' }).closest('section')).not.toBeNull();
  });
});
