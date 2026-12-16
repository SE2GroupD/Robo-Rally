import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { PausedGamesReminder } from '../../features/game/components/room/PausedGamesReminder';
import type { JoinedRoom } from '../../features/game/api/roomApi';

const pausedRoom = (gameId: string, roomCode: string, pauseEndsAtEpochMs: number): JoinedRoom => ({
  gameId,
  roomCode,
  playerId: 'p1',
  hostPlayerId: 'p1',
  status: 'STARTED',
  paused: true,
  pauseEndsAtEpochMs,
  players: [
    { playerId: 'p1', playerName: 'Ada', avatarId: 1 },
    { playerId: 'p2', playerName: 'Bob', avatarId: 2 },
  ],
});

describe('PausedGamesReminder', () => {
  it('renders nothing when there are no other paused games', () => {
    const { container } = render(<PausedGamesReminder pausedRooms={[]} onRejoin={vi.fn()} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows the soonest-resuming paused match, extra paused count, and rejoins on click', async () => {
    const onRejoin = vi.fn();
    const soon = Date.now() + 3 * 60_000;
    const later = Date.now() + 10 * 60_000;

    render(
      <PausedGamesReminder
        pausedRooms={[pausedRoom('g1', 'PAUS01', soon), pausedRoom('g2', 'PAUS02', later)]}
        onRejoin={onRejoin}
      />,
    );

    expect(screen.getByLabelText('Paused match reminder')).toBeInTheDocument();
    expect(screen.getByText('Paused match (PAUS01)')).toBeInTheDocument();
    expect(screen.getByText('+1 more paused')).toBeInTheDocument();
    expect(screen.getByLabelText('Paused match countdown').textContent).toMatch(/0[23]:\d{2}/);

    await userEvent.click(screen.getByRole('button', { name: 'Rejoin PAUS01' }));
    expect(onRejoin).toHaveBeenCalledWith('g1');
  });

  it('triggers a refresh shortly after the scheduled resume time elapses', () => {
    vi.useFakeTimers();
    try {
      const start = new Date('2026-12-01T12:00:00Z').getTime();
      vi.setSystemTime(start);
      const onRefresh = vi.fn();

      render(
        <PausedGamesReminder
          pausedRooms={[pausedRoom('g1', 'PAUS01', start + 2_000)]}
          onRejoin={vi.fn()}
          onRefresh={onRefresh}
        />,
      );

      expect(onRefresh).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(5_000);
      });
      expect(onRefresh).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('hides completely when dismissed', async () => {
    const soon = Date.now() + 4 * 60_000;
    const { container } = render(<PausedGamesReminder pausedRooms={[pausedRoom('g1', 'PAUS01', soon)]} onRejoin={vi.fn()} />);

    expect(screen.getByRole('button', { name: 'Rejoin PAUS01' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Hide paused match reminder' }));

    expect(container).toBeEmptyDOMElement();
  });
});
