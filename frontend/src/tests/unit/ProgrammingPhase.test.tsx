import { act, render, screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ProgrammingPhase } from '../../features/game/components/programming/ProgrammingPhase';
import { fetchPlayerHand, submitProgramRegister } from '../../features/game/api/gameApi';
import type { CardType } from '../../features/game/types/CardType';

vi.mock('../../features/game/api/gameApi', () => ({ fetchPlayerHand: vi.fn(), submitProgramRegister: vi.fn() }));

vi.mock('@neondatabase/neon-js/auth', () => ({
  createAuthClient: () => ({
    getSession: vi.fn().mockResolvedValue({
      data: { session: { token: 'mock-jwt-token' } },
      error: null,
    }),
  }),
}));

const cards: CardType[] = ['MOVE_1', 'MOVE_1', 'TURN_LEFT', 'TURN_RIGHT', 'MOVE_2', 'MOVE_3', 'POWER_UP', 'AGAIN', 'U_TURN'];
const handSlot = (index: number) => within(screen.getByRole('listitem', { name: `Hand slot ${index}` }));
const programSlot = (index: number) => within(screen.getByRole('listitem', { name: `Program Register slot ${index}` }));

beforeEach(() => {
  vi.mocked(fetchPlayerHand).mockReset().mockResolvedValue({
    cards,
    drawPileCount: 10,
    discardPileCount: 0,
    playerId: '',
    lockedRegisters: [],
    isLockedIn: false,
  });
  vi.mocked(submitProgramRegister).mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.restoreAllMocks());

it('does not show a locked program while waiting for the game to synchronize', () => {
  render(<ProgrammingPhase roomId="room" round={1} synchronized={false} recoveredHand={null} />);
  expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled();
  expect(screen.getByText('Waiting for game state')).toBeInTheDocument();
  expect(screen.queryByText('Program locked in')).not.toBeInTheDocument();
});

it('renders nine empty hand slots before fetching and fills only returned positions', async () => {
  let resolveHand!: (value: Awaited<ReturnType<typeof fetchPlayerHand>>) => void;
  vi.mocked(fetchPlayerHand).mockReturnValue(
    new Promise((resolve) => {
      resolveHand = resolve;
    }),
  );
  render(<ProgrammingPhase roomId="room" round={1} />);
  expect(within(screen.getByRole('list', { name: 'Programming Hand' })).getAllByRole('listitem')).toHaveLength(9);
  expect(within(screen.getByRole('list', { name: 'Program Register' })).getAllByRole('listitem')).toHaveLength(5);
  expect(handSlot(1).queryByRole('button')).not.toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled();
  await act(async () =>
    resolveHand({
      playerId: 'pilot',
      cards: ['MOVE_1'],
      drawPileCount: 0,
      discardPileCount: 0,
      lockedRegisters: [],
      isLockedIn: false,
    }),
  );
  expect(handSlot(1).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
  for (let i = 2; i <= 9; i++) expect(handSlot(i).queryByRole('button')).not.toBeInTheDocument();
});

it('preserves duplicate card positions, fills the first empty register, and restores the hand on clear', async () => {
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  await user.click(handSlot(2).getByRole('button'));
  await user.click(handSlot(1).getByRole('button'));
  expect(handSlot(1).queryByRole('button')).not.toBeInTheDocument();
  expect(handSlot(2).queryByRole('button')).not.toBeInTheDocument();
  expect(handSlot(3).getByRole('button', { name: 'Turn Left' })).toBeInTheDocument();
  await user.click(programSlot(1).getByRole('button'));
  expect(handSlot(2).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
  expect(handSlot(1).queryByRole('button')).not.toBeInTheDocument();
  await user.click(handSlot(9).getByRole('button'));
  expect(programSlot(1).getByRole('button', { name: 'U-Turn' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear' }));
  expect(handSlot(1).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
  expect(handSlot(2).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
  expect(handSlot(9).getByRole('button', { name: 'U-Turn' })).toBeInTheDocument();
  expect(within(screen.getByRole('list', { name: 'Program Register' })).queryAllByRole('button')).toHaveLength(0);
});

it('limits selection to five and submits only that sequence', async () => {
  const user = userEvent.setup();
  let finish!: () => void;
  vi.mocked(submitProgramRegister).mockReturnValue(
    new Promise<void>((resolve) => {
      finish = resolve;
    }),
  );
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  await user.click(screen.getByRole('button', { name: 'Ready' }));
  expect(submitProgramRegister).not.toHaveBeenCalled();
  for (const index of [9, 2, 5, 3, 7]) await user.click(handSlot(index).getByRole('button'));
  await user.click(handSlot(1).getByRole('button'));
  await user.click(screen.getByRole('button', { name: 'Ready' }));
  const expected = ['U_TURN', 'MOVE_1', 'MOVE_2', 'TURN_LEFT', 'POWER_UP'];
  expect(submitProgramRegister).toHaveBeenCalledExactlyOnceWith('room', { registers: expected, expectedRound: 1 });
  expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  expect(programSlot(1).getByRole('button')).toBeDisabled();
  await act(async () => finish());
  expect(screen.getByRole('button', { name: 'Ready ✓' })).toBeDisabled();
  await user.click(programSlot(1).getByRole('button'));
  expect(handSlot(9).queryByRole('button')).not.toBeInTheDocument();
});

it('replaces a chosen register with the keyboard in a full program and submits the new sequence', async () => {
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  for (const index of [1, 2, 3, 4, 5]) await user.click(handSlot(index).getByRole('button'));

  const registers = screen.getByRole('region', { name: 'Program registers' });
  const header = within(registers).getByRole('heading', { name: 'Program registers' }).closest('header')!;
  const replace = within(header).getByRole('button', { name: 'Replace' });
  expect(
    within(screen.getByRole('region', { name: 'Your hand and piles' })).queryByRole('button', { name: 'Replace' }),
  ).toBeNull();
  expect(replace).toBeEnabled();
  await user.tab();
  expect(replace).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(replace).toHaveAttribute('aria-pressed', 'true');
  await user.tab(); // Move / Swap
  await user.tab(); // Ready
  await user.tab(); // Clear
  await user.tab(); // First available card
  const incoming = handSlot(6).getByRole('button', { name: 'Move 3' });
  expect(incoming).toHaveFocus();
  await user.keyboard(' ');
  expect(incoming).toHaveAttribute('aria-pressed', 'true');
  await waitFor(() => expect(programSlot(1).getByRole('button', { name: 'Replace register 1: Move 1' })).toHaveFocus());
  await user.tab();
  expect(programSlot(2).getByRole('button', { name: 'Replace register 2: Move 1' })).toHaveFocus();
  await user.keyboard('{Enter}');

  expect(replace).toHaveAttribute('aria-pressed', 'false');
  expect(handSlot(2).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
  expect(handSlot(1).queryByRole('button')).not.toBeInTheDocument();
  expect(handSlot(6).queryByRole('button')).not.toBeInTheDocument();
  expect(programSlot(2).getByRole('button', { name: 'Move 3' })).toBeInTheDocument();
  expect(submitProgramRegister).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Ready' }));
  expect(submitProgramRegister).toHaveBeenCalledExactlyOnceWith('room', {
    registers: ['MOVE_1', 'MOVE_3', 'TURN_LEFT', 'TURN_RIGHT', 'MOVE_2'],
    expectedRound: 1,
  });
  expect(replace).toBeDisabled();
});

it('moves to an empty slot with the keyboard and swaps occupied slots before Ready', async () => {
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  for (const index of [1, 3]) await user.click(handSlot(index).getByRole('button'));

  const move = screen.getByRole('button', { name: 'Move / Swap' });
  move.focus();
  await user.keyboard('{Enter}');
  await user.tab();
  const source = programSlot(1).getByRole('button', { name: 'Register 1: Move 1' });
  expect(source).toHaveFocus();
  await user.keyboard(' ');
  expect(source).toHaveAttribute('aria-pressed', 'true');
  await user.tab();
  await user.tab();
  expect(programSlot(3).getByRole('button', { name: 'Register 3: Empty' })).toHaveFocus();
  await user.keyboard('{Enter}');
  expect(move).toHaveFocus();
  expect(move).toHaveAttribute('aria-pressed', 'false');
  expect(programSlot(1).queryByRole('button')).toBeNull();
  expect(programSlot(3).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
  expect(handSlot(1).queryByRole('button')).toBeNull();

  for (const index of [4, 5, 6]) await user.click(handSlot(index).getByRole('button'));
  await user.click(move);
  await user.click(programSlot(2).getByRole('button', { name: 'Register 2: Turn Left' }));
  await user.click(programSlot(3).getByRole('button', { name: 'Register 3: Move 1' }));
  expect(handSlot(3).queryByRole('button')).toBeNull();
  expect(submitProgramRegister).not.toHaveBeenCalled();
  await user.click(screen.getByRole('button', { name: 'Ready' }));
  expect(submitProgramRegister).toHaveBeenCalledExactlyOnceWith('room', {
    registers: ['TURN_RIGHT', 'MOVE_1', 'TURN_LEFT', 'MOVE_2', 'MOVE_3'],
    expectedRound: 1,
  });
  expect(move).toBeDisabled();
});

it('keeps editing modes exclusive and cancels a register selection with Escape', async () => {
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} />);
  await user.click(await handSlot(1).findByRole('button'));
  const move = screen.getByRole('button', { name: 'Move / Swap' });
  const replace = screen.getByRole('button', { name: 'Replace' });

  await user.click(replace);
  await user.click(move);
  expect(replace).toHaveAttribute('aria-pressed', 'false');
  await user.click(programSlot(1).getByRole('button', { name: 'Register 1: Move 1' }));
  await user.click(replace);
  expect(move).toHaveAttribute('aria-pressed', 'false');
  expect(replace).toHaveAttribute('aria-pressed', 'true');
  await user.click(move);
  expect(programSlot(2).queryByRole('button')).toBeNull();
  await user.click(programSlot(1).getByRole('button', { name: 'Register 1: Move 1' }));
  await user.keyboard('{Escape}');
  expect(move).toHaveFocus();
  expect(move).toHaveAttribute('aria-pressed', 'false');
  expect(programSlot(2).queryByRole('button')).toBeNull();
  await user.click(programSlot(1).getByRole('button', { name: 'Move 1' }));
  expect(handSlot(1).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
});

it('keeps a failed submission editable and does not execute it', async () => {
  const user = userEvent.setup();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.mocked(submitProgramRegister).mockRejectedValue(new Error('offline'));
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  for (let i = 1; i <= 5; i++) await user.click(handSlot(i).getByRole('button'));
  await user.click(screen.getByRole('button', { name: 'Ready' }));
  await waitFor(() => expect(screen.getByRole('button', { name: 'Ready' })).toBeEnabled());
  await user.click(programSlot(2).getByRole('button'));
  expect(handSlot(2).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();
});

it.each([0, 1, 4])('does not allow locking in %i cards', async (count) => {
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  for (let i = 1; i <= count; i++) await user.click(handSlot(i).getByRole('button'));
  expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled();
  expect(submitProgramRegister).not.toHaveBeenCalled();
});

it('stays idle without a round and refetches the hand when the round changes', async () => {
  const { rerender } = render(<ProgrammingPhase roomId="room" round={null} />);
  expect(fetchPlayerHand).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled();
  rerender(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  rerender(<ProgrammingPhase roomId="room" round={2} />);
  await waitFor(() => expect(fetchPlayerHand).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('button', { name: 'Ready' })).toBeDisabled();
});

it('retains the final hand and registers as read-only without fetching another hand', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  await user.click(handSlot(1).getByRole('button'));
  expect(programSlot(1).getByRole('button', { name: 'Move 1' })).toBeInTheDocument();

  rerender(<ProgrammingPhase roomId="room" round={2} completed />);
  expect(programSlot(1).getByRole('button', { name: 'Move 1' })).toBeDisabled();
  expect(handSlot(2).getByRole('button', { name: 'Move 1' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Match complete' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Clear' })).toBeDisabled();
  expect(screen.getByText('Final program')).toBeInTheDocument();
  expect(fetchPlayerHand).toHaveBeenCalledTimes(1);
  await user.click(screen.getByRole('button', { name: 'Match complete' }));
  expect(submitProgramRegister).not.toHaveBeenCalled();
});

it('keeps the board mounted and restores keyboard focus to the hand after selection', async () => {
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} board={<div data-testid="board">Board content</div>} />);
  const board = screen.getByTestId('board');
  const firstCard = await handSlot(1).findByRole('button');
  act(() => firstCard.focus());
  await user.keyboard('{Enter}');
  expect(programSlot(1).getByRole('button')).toBeInTheDocument();
  await waitFor(() => expect(handSlot(2).getByRole('button')).toHaveFocus());
  expect(screen.getByTestId('board')).toBe(board);
  expect(fetchPlayerHand).toHaveBeenCalledTimes(1);
});

it('shows server draw/discard counts beside the hand and refreshes them with the next round', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  expect(within(screen.getByRole('region', { name: 'Draw pile' })).getByText('10 cards')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Discard pile' })).getByText('0 cards')).toBeInTheDocument();
  await user.click(handSlot(1).getByRole('button'));
  expect(screen.getByText('8 cards · Select to fill a register')).toBeInTheDocument();
  expect(within(screen.getByRole('region', { name: 'Draw pile' })).getByText('10 cards')).toBeInTheDocument();
  vi.mocked(fetchPlayerHand).mockResolvedValueOnce({
    cards,
    playerId: '',
    lockedRegisters: [],
    isLockedIn: false,
    drawPileCount: 1,
    discardPileCount: 9,
  });
  rerender(<ProgrammingPhase roomId="room" round={2} />);
  await waitFor(() =>
    expect(within(screen.getByRole('region', { name: 'Discard pile' })).getByText('9 cards')).toBeInTheDocument(),
  );
  expect(within(screen.getByRole('region', { name: 'Draw pile' })).getByText('1 card')).toBeInTheDocument();
});

it('moves keyboard focus to the registers once the hand is empty', async () => {
  vi.mocked(fetchPlayerHand).mockResolvedValue({
    cards: cards.slice(0, 5),
    drawPileCount: 0,
    discardPileCount: 0,
    playerId: '',
    lockedRegisters: [],
    isLockedIn: false,
  });
  const user = userEvent.setup();
  render(<ProgrammingPhase roomId="room" round={1} />);
  await handSlot(1).findByRole('button');
  for (let slot = 1; slot <= 5; slot++) {
    act(() => handSlot(slot).getByRole('button').focus());
    await user.keyboard('{Enter}');
  }
  await waitFor(() => expect(programSlot(1).getByRole('button')).toHaveFocus());
});

it('shows a pending action in place of the hand while keeping the registers in view', async () => {
  render(<ProgrammingPhase roomId="room" round={1} pendingAction={<p>Choose your turn</p>} />);

  expect(await screen.findByText('Choose your turn')).toBeInTheDocument();
  expect(screen.queryByRole('region', { name: 'Your hand and piles' })).not.toBeInTheDocument();
  expect(screen.getByRole('list', { name: 'Program Register' })).toBeInTheDocument();
});
