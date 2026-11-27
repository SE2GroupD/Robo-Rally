import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ChoiceTimer } from '../../features/game/components/gameplay/ChoiceTimer';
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
  expect(screen.getByText('Time remaining')).toBeInTheDocument();
  expect(screen.getByLabelText('15 seconds remaining')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(10_000));
  expect(screen.getByLabelText('5 seconds remaining')).toHaveClass('text-red-400');
  expect(playSound).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(1_000));
  expect(screen.getByLabelText('4 seconds remaining')).toBeInTheDocument();
  expect(playSound).toHaveBeenCalledTimes(2);
});

it('shows a brief timeout message and removes it automatically', () => {
  render(<ChoiceTimer state={{ ...state, pendingChoices: [], timedOutChoicePlayerId: 'a', timedOutChoiceCard: 'TURN_LEFT' }} />);
  expect(screen.getByText('Time is up')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(3000));
  expect(screen.queryByText('Time is up')).not.toBeInTheDocument();
});
