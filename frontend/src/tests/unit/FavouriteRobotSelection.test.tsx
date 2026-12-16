import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { RobotSelection } from '../../features/game/components/room/robot-section/RobotSelection';
import { RobotPreview } from '../../features/game/components/room/robot-section/RobotPreview';
import { AVATAR_MAP } from '../../features/game/data/avatars';

it('marks the saved favourite and lets the player choose a different robot', async () => {
  const choose = vi.fn();
  render(<RobotSelection favouriteRobotId={2} selectedAvatarId={2} takenAvatarIds={[]} onSelect={choose} />);
  expect(screen.getByText('Your favourite robot is selected. You can change it for this battle.')).toBeInTheDocument();
  expect(screen.getByLabelText('Favourite robot')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Robot 3' }));
  expect(choose).toHaveBeenCalledWith(3);
});

it('explains when a favourite is unavailable', () => {
  render(<RobotSelection favouriteRobotId={2} selectedAvatarId={null} takenAvatarIds={[2]} onSelect={vi.fn()} />);
  expect(screen.getByText('Your favourite robot is already chosen. Pick another robot for this battle.')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Robot 2/ })).toBeDisabled();
});

it('saves the selected robot only when the player asks', async () => {
  const save = vi.fn();
  const { rerender } = render(
    <RobotSelection favouriteRobotId={2} selectedAvatarId={3} takenAvatarIds={[]} onSelect={vi.fn()} onSaveFavourite={save} />,
  );
  expect(save).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: /save as favourite/i }));
  expect(save).toHaveBeenCalledWith(3);
  rerender(
    <RobotSelection favouriteRobotId={3} selectedAvatarId={3} takenAvatarIds={[]} onSelect={vi.fn()} onSaveFavourite={save} />,
  );
  expect(screen.getByRole('button', { name: /saved as favourite/i })).toBeDisabled();
});

it('shows the selected robot image if WebGL is unavailable', () => {
  render(<RobotPreview avatarId={3} />);
  expect(screen.getByLabelText('Preview of robot 3').querySelector('img')).toHaveAttribute('src', AVATAR_MAP[3]);
});
