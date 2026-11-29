import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { AutoProgramNotice } from '../../features/game/components/programming/AutoProgramNotice';
import type { PlayerHandDto } from '../../features/game/types/PlayerHandDto';

it('shows only the automatically filled registers and can be dismissed', async () => {
  const hand = {
    autoProgram: ['MOVE_1', 'TURN_LEFT', 'MOVE_2', 'TURN_RIGHT', 'U_TURN'],
    autoRegisterIndexes: [0, 2, 4],
    autoProgramRound: 1,
  } as PlayerHandDto;
  render(<AutoProgramNotice hand={hand} />);
  expect(screen.getByText('Register 1: Move 1')).toBeInTheDocument();
  expect(screen.getByText('Register 3: Move 2')).toBeInTheDocument();
  expect(screen.getByText('Register 5: U-Turn')).toBeInTheDocument();
  expect(screen.queryByText(/Register 2:/)).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByLabelText('Automatically filled registers')).not.toBeInTheDocument();
});

it('automatically dismisses the notice after ten seconds', () => {
  vi.useFakeTimers();
  try {
    render(
      <AutoProgramNotice hand={{ autoProgram: ['MOVE_1'], autoRegisterIndexes: [0], autoProgramRound: 1 } as PlayerHandDto} />,
    );
    expect(screen.getByLabelText('Automatically filled registers')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(10_000));
    expect(screen.queryByLabelText('Automatically filled registers')).not.toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});
