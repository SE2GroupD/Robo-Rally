import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { RoutineChoice } from '../../features/game/components/gameplay/RoutineChoice';
import { submitChoice } from '../../features/game/api/gameApi';
import type { PendingChoiceDto } from '../../features/game/types/GameStateDto';

vi.mock('../../features/game/api/gameApi', () => ({ submitChoice: vi.fn() }));

const choice: PendingChoiceDto = {
  playerId: 'me',
  registerNumber: 3,
  card: 'WEASEL_ROUTINE',
  options: ['TURN_LEFT', 'TURN_RIGHT', 'U_TURN'],
};

beforeEach(() => vi.resetAllMocks());

it('offers the three turns and sends the one the player picks', async () => {
  vi.mocked(submitChoice).mockResolvedValue();
  render(<RoutineChoice roomId="game-1" choice={choice} />);

  expect(screen.getByRole('dialog', { name: 'Choose your turn' })).toBeInTheDocument();
  expect(screen.getByText('Weasel Routine · Register 3')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Turn Right' }));

  expect(submitChoice).toHaveBeenCalledWith('game-1', 'TURN_RIGHT', undefined);
  // Stays disabled until the round moves on and the prompt goes away.
  expect(screen.getByText('Sending your choice…')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'U-Turn' })).toBeDisabled();
});

it('lets the player try again when the choice could not be sent', async () => {
  vi.mocked(submitChoice).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce();
  render(<RoutineChoice roomId="game-1" choice={choice} />);

  await userEvent.click(screen.getByRole('button', { name: 'Turn Left' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not send your choice. Try again.');
  expect(screen.getByRole('button', { name: 'Turn Left' })).toBeEnabled();

  await userEvent.click(screen.getByRole('button', { name: 'U-Turn' }));
  expect(submitChoice).toHaveBeenLastCalledWith('game-1', 'U_TURN', undefined);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('offers the seven Sandbox Routine actions with the card from the rulebook', async () => {
  vi.mocked(submitChoice).mockResolvedValue();
  const sandbox: PendingChoiceDto = {
    playerId: 'me',
    registerNumber: 1,
    card: 'SANDBOX_ROUTINE',
    options: ['MOVE_1', 'MOVE_2', 'MOVE_3', 'BACK_UP', 'TURN_LEFT', 'TURN_RIGHT', 'U_TURN'],
  };
  const { container } = render(<RoutineChoice roomId="game-1" choice={sandbox} />);

  expect(screen.getByRole('dialog', { name: 'Choose your action' })).toBeInTheDocument();
  expect(screen.getByText('Sandbox Routine · Register 1')).toBeInTheDocument();
  expect(container.querySelector('img')).toHaveAttribute('src', expect.stringContaining('sandboxRoutine'));
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
    'Move 1',
    'Move 2',
    'Move 3',
    'Back Up',
    'Turn Left',
    'Turn Right',
    'U-Turn',
  ]);

  await userEvent.click(screen.getByRole('button', { name: 'Move 2' }));
  expect(submitChoice).toHaveBeenCalledWith('game-1', 'MOVE_2', undefined);
});

it('shows that the choice timer is paused and disables actions while a pause vote is open', () => {
  render(<RoutineChoice roomId="game-1" choice={{ ...choice, presentationId: 'pres-1' }} disabled pauseVoteOpen />);

  expect(screen.getByText('Pause vote in progress — your choice timer is paused.')).toBeInTheDocument();
  expect(screen.queryByText('Preparing your choice…')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Turn Left' })).toBeDisabled();
});

it('sends the active deadline and round with the selected action', async () => {
  vi.mocked(submitChoice).mockResolvedValue();
  const deadline = '2026-01-01T00:00:15Z';
  const onSettled = vi.fn();
  render(<RoutineChoice roomId="game-1" choice={{ ...choice, deadline }} expectedRound={2} onSettled={onSettled} />);

  await userEvent.click(screen.getByRole('button', { name: 'Turn Right' }));

  expect(submitChoice).toHaveBeenCalledOnce();
  expect(submitChoice).toHaveBeenCalledWith('game-1', 'TURN_RIGHT', 2, deadline);
  expect(onSettled).toHaveBeenCalledOnce();
});
