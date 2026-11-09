import userEvent from '@testing-library/user-event';
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { RebootChoice } from '../../features/game/components/gameplay/RebootChoice';
import { RoutineChoice } from '../../features/game/components/gameplay/RoutineChoice';
import { submitRebootDirection } from '../../features/game/api/gameApi';
import type { PendingChoiceDto } from '../../features/game/types/GameStateDto';

vi.mock('../../features/game/api/gameApi', () => ({ submitRebootDirection: vi.fn(), submitChoice: vi.fn() }));

const choice: PendingChoiceDto = {
  playerId: 'me',
  registerNumber: 2,
  card: null,
  options: [],
  kind: 'REBOOT_DIRECTION',
  directions: ['NORTH', 'EAST', 'SOUTH', 'WEST'],
};

beforeEach(() => vi.resetAllMocks());

it('offers the four facings and sends the one the player picks', async () => {
  vi.mocked(submitRebootDirection).mockResolvedValue();
  render(<RebootChoice roomId="game-1" choice={choice} expectedRound={3} />);

  expect(screen.getByRole('dialog', { name: 'Choose your facing' })).toBeInTheDocument();
  expect(screen.getByText('Reboot · Register 2')).toBeInTheDocument();
  expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual([
    '↑North',
    '→East',
    '↓South',
    '←West',
  ]);

  await userEvent.click(screen.getByRole('button', { name: 'South' }));

  expect(submitRebootDirection).toHaveBeenCalledWith('game-1', 'SOUTH', 3);
  // Stays disabled until the round moves on and the prompt goes away.
  expect(screen.getByText('Sending your choice…')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'West' })).toBeDisabled();
});

it('offers every facing when the server does not list them', () => {
  render(<RebootChoice roomId="game-1" choice={{ ...choice, directions: undefined }} />);
  expect(screen.getAllByRole('button')).toHaveLength(4);
});

it('lets the player try again when the choice could not be sent', async () => {
  vi.mocked(submitRebootDirection).mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce();
  render(<RebootChoice roomId="game-1" choice={choice} />);

  await userEvent.click(screen.getByRole('button', { name: 'North' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Could not send your choice. Try again.');
  expect(screen.getByRole('button', { name: 'North' })).toBeEnabled();

  await userEvent.click(screen.getByRole('button', { name: 'East' }));
  expect(submitRebootDirection).toHaveBeenLastCalledWith('game-1', 'EAST', undefined);
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

it('stays disabled while the game is out of sync', async () => {
  render(<RebootChoice roomId="game-1" choice={choice} disabled />);
  expect(screen.getByRole('button', { name: 'North' })).toBeDisabled();
});

it('does not crash the routine panel when it is handed a reboot choice', () => {
  const { container } = render(<RoutineChoice roomId="game-1" choice={choice} />);
  expect(container).toBeEmptyDOMElement();
});
