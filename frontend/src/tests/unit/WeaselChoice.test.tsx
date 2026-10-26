import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { WeaselChoice } from '../../features/game/components/gameplay/WeaselChoice';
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
  render(<WeaselChoice roomId="game-1" choice={choice} />);

  expect(screen.getByRole('dialog', { name: 'Choose your turn' })).toBeInTheDocument();
  expect(screen.getByText('Weasel Routine · Register 3')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Turn Right' }));

  expect(submitChoice).toHaveBeenCalledWith('game-1', 'TURN_RIGHT');
  // Stays disabled until the round moves on and the prompt goes away.
  expect(screen.getByText('Sending your choice…')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'U-Turn' })).toBeDisabled();
});

it('lets the player try again when the choice could not be sent', async () => {
  vi.mocked(submitChoice).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce();
  render(<WeaselChoice roomId="game-1" choice={choice} />);

  await userEvent.click(screen.getByRole('button', { name: 'Turn Left' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not send your choice. Try again.');
  expect(screen.getByRole('button', { name: 'Turn Left' })).toBeEnabled();

  await userEvent.click(screen.getByRole('button', { name: 'U-Turn' }));
  expect(submitChoice).toHaveBeenLastCalledWith('game-1', 'U_TURN');
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});
