import { act, renderHook, waitFor } from '@testing-library/react';
import type * as GameApi from '../../features/game/api/gameApi';
import { fetchPlayerHand, finishActivation, saveProgramDraft, submitProgramRegister } from '../../features/game/api/gameApi';
import { useProgramming } from '../../features/game/hooks/useProgramming';
import type { PlayerHandDto } from '../../features/game/types/PlayerHandDto';
import type { RecoveredHand } from '../../features/game/types/GameRecoveryResponse';

vi.mock('../../features/game/api/gameApi', async (original) => ({
  ...(await original<typeof GameApi>()),
  fetchPlayerHand: vi.fn(),
  finishActivation: vi.fn(),
  saveProgramDraft: vi.fn(),
  submitProgramRegister: vi.fn(),
}));
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const hand: PlayerHandDto = {
  playerId: 'me',
  cards: ['MOVE_1', 'MOVE_2', 'MOVE_3', 'TURN_LEFT', 'TURN_RIGHT', 'U_TURN', 'BACK_UP', 'POWER_UP', 'AGAIN'],
  drawPileCount: 11,
  discardPileCount: 0,
  lockedRegisters: [],
  isLockedIn: false,
};

async function dealt(round: number | null = 1) {
  const hook = renderHook((props: { round: number | null }) => useProgramming('g1', props.round), { initialProps: { round } });
  if (round !== null) await waitFor(() => expect(hook.result.current.hand[0]).toBe('MOVE_1'));
  return hook;
}

function pick(result: { current: ReturnType<typeof useProgramming> }, ...indexes: number[]) {
  indexes.forEach((index) => act(() => result.current.placeCardInRegister(index)));
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(fetchPlayerHand).mockResolvedValue(hand);
  vi.mocked(saveProgramDraft).mockResolvedValue(undefined);
  vi.mocked(finishActivation).mockResolvedValue(undefined);
});

it('loads the hand and pile sizes for the round', async () => {
  const { result } = await dealt();
  expect(fetchPlayerHand).toHaveBeenCalledWith('g1');
  expect(result.current).toMatchObject({
    drawPileCount: 11,
    discardPileCount: 0,
    isLockedIn: false,
    registers: [null, null, null, null, null],
  });
});

it('does not load a hand while no round is being programmed, and disables editing', async () => {
  const { result } = await dealt(null);
  pick(result, 0);
  expect(fetchPlayerHand).not.toHaveBeenCalled();
  expect(result.current.isLockedIn).toBe(false);
  expect(result.current.isUnavailable).toBe(true);
  expect(result.current.registers[0]).toBeNull();
});

it('restores a program that was already locked in, e.g. after a reload', async () => {
  vi.mocked(fetchPlayerHand).mockResolvedValue({
    ...hand,
    cards: [],
    lockedRegisters: ['MOVE_1', 'MOVE_1', 'AGAIN', 'U_TURN', 'MOVE_2'],
    isLockedIn: true,
  });
  const { result } = renderHook(() => useProgramming('g1', 1));
  await waitFor(() => expect(result.current.registers).toEqual(['MOVE_1', 'MOVE_1', 'AGAIN', 'U_TURN', 'MOVE_2']));
  expect(result.current.isLockedIn).toBe(true);
  expect(result.current.hand.every((card) => card === null)).toBe(true);
});

it('moves cards from the hand into the first free register and back', async () => {
  const { result } = await dealt();
  pick(result, 2, 0);
  expect(result.current.registers.slice(0, 2)).toEqual(['MOVE_3', 'MOVE_1']);
  expect(result.current.hand[2]).toBeNull();

  // Empty hand slots and empty registers are ignored.
  pick(result, 2);
  act(() => result.current.returnCardToHand(4));
  expect(result.current.registers.filter(Boolean)).toHaveLength(2);

  act(() => result.current.returnCardToHand(0));
  expect(result.current.hand[2]).toBe('MOVE_3');
  expect(result.current.registers[0]).toBeNull();
});

it('replaces an occupied register and keeps both occurrences of the same card distinct', async () => {
  const cards = [...hand.cards];
  cards[5] = 'MOVE_1';
  vi.mocked(fetchPlayerHand).mockResolvedValue({ ...hand, cards });
  const { result } = await dealt();
  pick(result, 0, 1);

  act(() => result.current.placeCardInRegister(5, 1));
  expect(result.current.registers).toEqual(['MOVE_1', 'MOVE_1', null, null, null]);
  expect(result.current.hand).toEqual([
    null,
    'MOVE_2',
    'MOVE_3',
    'TURN_LEFT',
    'TURN_RIGHT',
    null,
    'BACK_UP',
    'POWER_UP',
    'AGAIN',
  ]);

  act(() => result.current.returnCardToHand(1));
  expect(result.current.hand[5]).toBe('MOVE_1');
  expect(result.current.hand[0]).toBeNull();
  act(() => result.current.returnCardToHand(0));
  expect(result.current.hand).toEqual(cards);
});

it('moves to an empty register and swaps complete card identities without touching the hand', async () => {
  const cards = [...hand.cards];
  cards[2] = 'MOVE_1';
  vi.mocked(fetchPlayerHand).mockResolvedValue({ ...hand, cards });
  const { result } = await dealt();
  pick(result, 0, 1, 2);
  const originalHand = result.current.hand;

  act(() => result.current.moveRegisterCard(1, 4));
  expect(result.current.registers).toEqual(['MOVE_1', null, 'MOVE_1', null, 'MOVE_2']);
  act(() => result.current.moveRegisterCard(0, 2));
  expect(result.current.hand).toBe(originalHand);
  act(() => result.current.returnCardToHand(0));
  expect(result.current.hand[2]).toBe('MOVE_1');
  expect(result.current.hand[0]).toBeNull();
  act(() => result.current.returnCardToHand(2));
  expect(result.current.hand[0]).toBe('MOVE_1');
  act(() => result.current.returnCardToHand(4));
  expect(result.current.hand).toEqual(cards);
});

it('places an Again in the first register that can hold it', async () => {
  const { result } = await dealt();
  pick(result, 8);
  expect(result.current.registers).toEqual([null, 'AGAIN', null, null, null]);
  expect(result.current.hand[8]).toBeNull();
});

it('refuses to replace the first register with an Again', async () => {
  const { result } = await dealt();
  pick(result, 0);
  act(() => result.current.placeCardInRegister(8, 0));
  expect(result.current.registers).toEqual(['MOVE_1', null, null, null, null]);
  expect(result.current.hand[0]).toBeNull();
  expect(result.current.hand[8]).toBe('AGAIN');
});

it('refuses to move or swap an Again into the first register', async () => {
  const { result } = await dealt();
  pick(result, 8, 0);
  expect(result.current.registers).toEqual(['MOVE_1', 'AGAIN', null, null, null]);

  act(() => result.current.moveRegisterCard(1, 0));
  expect(result.current.registers).toEqual(['MOVE_1', 'AGAIN', null, null, null]);

  act(() => result.current.moveRegisterCard(0, 2));
  act(() => result.current.moveRegisterCard(1, 0));
  expect(result.current.registers).toEqual([null, 'AGAIN', 'MOVE_1', null, null]);
});

it('ignores invalid register moves', async () => {
  const { result } = await dealt();
  pick(result, 0, 1);
  const originalHand = result.current.hand;
  for (const [source, target] of [
    [2, 0],
    [-1, 0],
    [0, 5],
    [0, -1],
    [0, 0],
    [0, 1.5],
  ]) {
    act(() => result.current.moveRegisterCard(source, target));
  }
  expect(result.current.registers).toEqual(['MOVE_1', 'MOVE_2', null, null, null]);
  expect(result.current.hand).toBe(originalHand);
});

it('ignores a sixth card and clears the whole program back into the hand', async () => {
  const { result } = await dealt();
  pick(result, 0, 1, 2, 3, 4, 5);
  expect(result.current.registers).toEqual(['MOVE_1', 'MOVE_2', 'MOVE_3', 'TURN_LEFT', 'TURN_RIGHT']);
  expect(result.current.hand[5]).toBe('U_TURN');

  act(() => result.current.clearProgram());
  expect(result.current.hand).toEqual(hand.cards);
  expect(result.current.registers).toEqual([null, null, null, null, null]);
});

it('submits exactly five cards and then locks the program', async () => {
  vi.mocked(submitProgramRegister).mockResolvedValue();
  const { result } = await dealt();

  pick(result, 0, 1, 2, 3);
  await act(() => result.current.submitProgram());
  expect(submitProgramRegister).not.toHaveBeenCalled();

  pick(result, 8);
  await act(() => result.current.submitProgram());
  expect(submitProgramRegister).toHaveBeenCalledWith('g1', {
    registers: ['MOVE_1', 'MOVE_2', 'MOVE_3', 'TURN_LEFT', 'AGAIN'],
    expectedRound: 1,
  });
  expect(result.current.isLockedIn).toBe(true);

  // Nothing can change after locking in.
  act(() => result.current.moveRegisterCard(0, 1));
  act(() => result.current.placeCardInRegister(7, 0));
  act(() => result.current.returnCardToHand(0));
  act(() => result.current.clearProgram());
  await act(() => result.current.submitProgram());
  expect(result.current.registers[0]).toBe('MOVE_1');
  expect(result.current.hand[7]).toBe('POWER_UP');
  expect(submitProgramRegister).toHaveBeenCalledTimes(1);
});

it('blocks edits while a submission is in flight and recovers if it fails', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  let fail: (error: Error) => void = () => {};
  vi.mocked(submitProgramRegister).mockReturnValue(new Promise((_, reject) => (fail = reject)));
  const { result } = await dealt();
  pick(result, 0, 1, 2, 3, 4);

  let submission!: Promise<boolean>;
  act(() => {
    submission = result.current.submitProgram();
  });
  expect(result.current.isSubmitting).toBe(true);
  act(() => result.current.moveRegisterCard(0, 1));
  act(() => result.current.returnCardToHand(0));
  pick(result, 5);
  await act(() => result.current.submitProgram());
  expect(result.current.registers[0]).toBe('MOVE_1');
  expect(submitProgramRegister).toHaveBeenCalledTimes(1);

  await act(async () => {
    fail(new Error('409'));
    await submission;
  });
  expect(result.current.isSubmitting).toBe(false);
  expect(result.current.isLockedIn).toBe(false);
  expect(console.warn).toHaveBeenCalledWith('Failed to lock in registers.');
});

it('logs a failed hand request, but not one for a round that already ended', async () => {
  const error = vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.mocked(fetchPlayerHand).mockRejectedValueOnce(new Error('offline'));
  renderHook(() => useProgramming('g1', 1));
  await waitFor(() => expect(error).toHaveBeenCalledTimes(1));

  let rejectStale: (error: Error) => void = () => {};
  let resolveStale: (value: PlayerHandDto) => void = () => {};
  vi.mocked(fetchPlayerHand)
    .mockReturnValueOnce(new Promise((_, r) => (rejectStale = r)))
    .mockReturnValueOnce(new Promise((r) => (resolveStale = r)))
    .mockReturnValueOnce(new Promise(() => {}));
  const { result, rerender } = renderHook((props: { round: number }) => useProgramming('g1', props.round), {
    initialProps: { round: 1 },
  });
  rerender({ round: 2 });
  rerender({ round: 3 });

  await act(async () => rejectStale(new Error('stale')));
  await act(async () => resolveStale(hand));
  expect(error).toHaveBeenCalledTimes(1);
  expect(result.current.hand.every((card) => card === null)).toBe(true);
});

it('asks for the hand to be dealt once the activation has been shown, then refreshes', async () => {
  const onSettled = vi.fn();
  renderHook(() => useProgramming('g1', 2, { round: 2, hand: { ...hand, cards: [] } }, true, onSettled));
  await waitFor(() => expect(onSettled).toHaveBeenCalledOnce());
  expect(finishActivation).toHaveBeenCalledWith('g1', 2);
});

it('does not ask for a hand that is already dealt or locked in', async () => {
  renderHook(() => useProgramming('g1', 1, { round: 1, hand }));
  renderHook(() => useProgramming('g1', 1, { round: 1, hand: { ...hand, cards: [], isLockedIn: true } }));
  expect(finishActivation).not.toHaveBeenCalled();
});

it('uses a recovered private hand without refetching and preserves a draft across identical snapshots', async () => {
  const recovered = { round: 1, hand };
  const { result, rerender } = renderHook(({ value, enabled }) => useProgramming('g1', 1, value, enabled), {
    initialProps: { value: recovered, enabled: true },
  });
  await waitFor(() => expect(result.current.hand[0]).toBe(hand.cards[0]));
  expect(fetchPlayerHand).not.toHaveBeenCalled();
  act(() => result.current.placeCardInRegister(0));
  rerender({ value: { ...recovered, hand: { ...hand } }, enabled: true });
  expect(result.current.registers[0]).toBe(hand.cards[0]);
  rerender({ value: recovered, enabled: false });
  expect(result.current.isLockedIn).toBe(false);
  expect(result.current.isUnavailable).toBe(true);
});

describe('register progress for the other players', () => {
  it('reports how many registers are filled as cards are placed and removed', async () => {
    const { result } = await dealt(3);
    await waitFor(() => expect(saveProgramDraft).toHaveBeenCalledWith('g1', [null, null, null, null, null], 3));

    pick(result, 0, 1);
    await waitFor(() => expect(saveProgramDraft).toHaveBeenLastCalledWith('g1', ['MOVE_1', 'MOVE_2', null, null, null], 3));
    act(() => result.current.returnCardToHand(0));
    await waitFor(() => expect(saveProgramDraft).toHaveBeenLastCalledWith('g1', [null, 'MOVE_2', null, null, null], 3));
    act(() => result.current.clearProgram());
    await waitFor(() => expect(saveProgramDraft).toHaveBeenLastCalledWith('g1', [null, null, null, null, null], 3));
  });

  it('saves the full private draft including empty slots', async () => {
    const { result } = await dealt(1);
    pick(result, 0, 2);
    await waitFor(() => expect(saveProgramDraft).toHaveBeenLastCalledWith('g1', ['MOVE_1', 'MOVE_3', null, null, null], 1));
  });

  it('stops reporting once the program is locked in', async () => {
    vi.mocked(submitProgramRegister).mockResolvedValue(undefined);
    const { result } = await dealt(1);
    pick(result, 0, 1, 2, 3, 4);
    await waitFor(() =>
      expect(saveProgramDraft).toHaveBeenLastCalledWith('g1', ['MOVE_1', 'MOVE_2', 'MOVE_3', 'TURN_LEFT', 'TURN_RIGHT'], 1),
    );
    const reports = vi.mocked(saveProgramDraft).mock.calls.length;

    await act(() => result.current.submitProgram());

    expect(result.current.isLockedIn).toBe(true);
    expect(vi.mocked(saveProgramDraft).mock.calls.length).toBe(reports);
  });

  it('reports nothing while no round is being programmed', async () => {
    const { result } = await dealt(null);
    pick(result, 0);

    expect(saveProgramDraft).not.toHaveBeenCalled();
  });
});

it('restores the private draft in the same register positions after reconnecting', async () => {
  const recovered: RecoveredHand = {
    round: 1,
    hand: { ...hand, draftRegisters: [null, 'MOVE_2', null, 'TURN_LEFT', null] },
  };
  const { result } = renderHook(() => useProgramming('g1', 1, recovered));
  await waitFor(() => expect(result.current.registers).toEqual([null, 'MOVE_2', null, 'TURN_LEFT', null]));
  expect(result.current.hand[1]).toBeNull();
  expect(result.current.hand[3]).toBeNull();
  act(() => result.current.returnCardToHand(1));
  expect(result.current.hand[1]).toBe('MOVE_2');
});
