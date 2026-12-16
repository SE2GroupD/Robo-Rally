import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ChoiceTimer, ChoiceTimeoutNotice } from '../../features/game/components/gameplay/ChoiceTimer';
import { playSound } from '../../features/game/hooks/useSound';
import type { BoardStateDto } from '../../features/game/types/GameStateDto';

vi.mock('../../features/game/hooks/useSound', () => ({ playSound: vi.fn() }));

const state = {
  pendingChoices: [
    { playerId: 'a', registerNumber: 1, card: 'WEASEL_ROUTINE', options: ['TURN_LEFT'], deadline: '2026-01-01T00:00:15Z' },
  ],
} as BoardStateDto;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
  vi.mocked(playSound).mockClear();
});
afterEach(() => vi.useRealTimers());

it('shows the countdown, then warns once per second in the final five seconds', () => {
  render(<ChoiceTimer state={state} />);
  expect(screen.getByText('Choice time remaining')).toBeInTheDocument();
  expect(screen.getByLabelText('15 seconds remaining')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(10_000));
  expect(screen.getByLabelText('5 seconds remaining')).toHaveClass('text-red-400');
  expect(playSound).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(1_000));
  expect(screen.getByLabelText('4 seconds remaining')).toBeInTheDocument();
  expect(playSound).toHaveBeenCalledTimes(2);
});

it('shows the player and chosen action after a timeout, then removes the message', () => {
  render(
    <ChoiceTimeoutNotice
      state={{ ...state, pendingChoices: [], timedOutChoicePlayerId: 'a', timedOutChoiceCard: 'TURN_LEFT' }}
      playerNames={{ a: 'Alex' }}
    />,
  );
  expect(screen.getByText('Time is up')).toBeInTheDocument();
  expect(screen.getByText('Alex ran out of time.')).toBeInTheDocument();
  expect(screen.getByText('Chosen automatically: Turn Left')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(10_000));
  expect(screen.queryByText('Time is up')).not.toBeInTheDocument();
});

it('allows a timed-out choice message to be dismissed', () => {
  render(
    <ChoiceTimeoutNotice state={{ ...state, pendingChoices: [], timedOutChoicePlayerId: 'a', timedOutChoiceCard: 'MOVE_1' }} />,
  );
  act(() => screen.getByRole('button', { name: 'Dismiss' }).click());
  expect(screen.queryByLabelText('Timed out choice')).not.toBeInTheDocument();
});

it('shows the programming deadline to players even when no interactive choice is pending', () => {
  render(<ChoiceTimer state={{ ...state, pendingChoices: [], programmingDeadline: '2026-01-01T00:00:30Z' }} />);
  expect(screen.getByLabelText('30 seconds remaining')).toBeInTheDocument();
  expect(screen.getByText('Programming time remaining')).toBeInTheDocument();
});

it('does not show a programming countdown while the replay is still finishing', () => {
  render(
    <ChoiceTimer
      state={{ ...state, pendingChoices: [], programmingDeadline: '2026-01-01T00:00:30Z' }}
      programmingAvailable={false}
    />,
  );
  expect(screen.queryByLabelText('30 seconds remaining')).not.toBeInTheDocument();
});

it('does not repeat the countdown sound while the displayed second stays the same', () => {
  vi.setSystemTime(new Date('2026-01-01T00:00:10Z'));
  render(<ChoiceTimer state={state} />);
  expect(screen.getByLabelText('5 seconds remaining')).toBeInTheDocument();
  expect(playSound).toHaveBeenCalledTimes(1);

  act(() => vi.advanceTimersByTime(800));
  expect(screen.getByLabelText('5 seconds remaining')).toBeInTheDocument();
  expect(playSound).toHaveBeenCalledTimes(1);

  act(() => vi.advanceTimersByTime(200));
  expect(screen.getByLabelText('4 seconds remaining')).toBeInTheDocument();
  expect(playSound).toHaveBeenCalledTimes(2);
});
