import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { MainMenuPage } from '../../features/menu/pages/MainMenuPage';

function renderMenu(props: { isGuest?: boolean; onProfile?: () => void } = {}) {
  const onProfile = props.onProfile ?? vi.fn();
  render(
    <MainMenuPage
      username="Ada"
      isGuest={props.isGuest}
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

describe('MainMenuPage profile button', () => {
  it('opens my profile for a logged-in player', async () => {
    const onProfile = renderMenu();

    await userEvent.click(screen.getByRole('button', { name: 'My Profile' }));

    expect(onProfile).toHaveBeenCalledTimes(1);
    expect(screen.queryByText('You need to log in to edit your profile.')).not.toBeInTheDocument();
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
