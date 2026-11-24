import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MainMenuPage } from '../../features/menu/pages/MainMenuPage';

function renderMenu(props: { isGuest?: boolean; pictureSrc?: string; onProfile?: () => void } = {}) {
  const onProfile = props.onProfile ?? vi.fn();
  render(
    <MainMenuPage
      username="Ada"
      isGuest={props.isGuest}
      pictureSrc={props.pictureSrc}
      onLogout={vi.fn()}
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
    expect(circle.parentElement?.parentElement).toHaveClass('absolute', 'right-4', 'top-4');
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
});
