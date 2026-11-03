import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { Client } from '@stomp/stompjs';
import { fetchGameSnapshot } from '../../features/game/api/gameApi';
import { RoomRequestError } from '../../features/game/api/roomApi';
import { WebSocketContext } from '../../features/game/hooks/useGlobalSocket';
import { useGameState } from '../../features/game/hooks/useGameState';
import { createTestSocket, recoverySnapshot } from '../fixtures/gameStream';
import type { GameRecoveryResponse } from '../../features/game/types/GameRecoveryResponse';

vi.mock('../../features/game/api/gameApi', () => ({ fetchGameSnapshot: vi.fn() }));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function snapshot(revision: number, round = 1) {
  return recoverySnapshot({ round }, 'g1', revision);
}
function setup(autoReceipt = false) {
  const socket = createTestSocket(autoReceipt);
  let connection: Client | null = socket.client;
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WebSocketContext.Provider value={connection}>{children}</WebSocketContext.Provider>
  );
  const hook = renderHook(({ gameId, enabled }) => useGameState(gameId, enabled), {
    wrapper,
    initialProps: { gameId: 'g1', enabled: true },
  });
  return {
    ...socket,
    ...hook,
    setConnection: (value: Client | null) => {
      connection = value;
      hook.rerender({ gameId: 'g1', enabled: true });
    },
  };
}

beforeEach(() => vi.resetAllMocks());
afterEach(() => vi.useRealTimers());

it('waits for the receipt, reconciles buffered updates and never polls a healthy stream', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(fetchGameSnapshot).mockResolvedValue(snapshot(5));
  const session = setup();
  expect(fetchGameSnapshot).not.toHaveBeenCalled();
  act(() => session.emit({ ...snapshot(6).state, readyPlayers: { rival: true } }));
  await act(async () => session.acknowledge());
  expect(session.result.current.state?.revision).toBe(6);
  expect(session.result.current.state?.readyPlayers).toEqual({ rival: true });
  expect(session.result.current.hand?.hand.playerId).toBe('me');
  expect(session.result.current.synchronized).toBe(true);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30000);
  });
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(1);
});

it('ignores duplicate and older events and recovers a gap without regressing the revision', async () => {
  vi.mocked(fetchGameSnapshot).mockResolvedValueOnce(snapshot(5));
  const session = setup();
  await act(async () => session.acknowledge());
  act(() => {
    session.emit(snapshot(4).state);
    session.emit(snapshot(5).state);
  });
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(1);
  const recovery = deferred<GameRecoveryResponse>();
  vi.mocked(fetchGameSnapshot).mockReturnValueOnce(recovery.promise);
  act(() => session.emit(snapshot(8).state));
  expect(session.result.current.state?.revision).toBe(8);
  expect(session.result.current.synchronized).toBe(false);
  act(() => session.emit(snapshot(9).state));
  await act(async () => recovery.resolve(snapshot(8)));
  expect(session.result.current.state?.revision).toBe(9);
  expect(session.result.current.synchronized).toBe(true);
});

it('refreshes the private hand when the round changes or the local program locks', async () => {
  vi.mocked(fetchGameSnapshot).mockResolvedValueOnce(snapshot(1));
  const session = setup();
  await act(async () => session.acknowledge());
  const locked = snapshot(2);
  locked.state.lockedInPlayerIds = ['me'];
  locked.hand.isLockedIn = true;
  locked.hand.cards = [];
  locked.hand.lockedRegisters = ['MOVE_1'];
  vi.mocked(fetchGameSnapshot).mockResolvedValueOnce(locked);
  await act(async () => session.emit(locked.state));
  expect(session.result.current.hand?.hand.lockedRegisters).toEqual(['MOVE_1']);
  const next = snapshot(3, 2);
  vi.mocked(fetchGameSnapshot).mockResolvedValueOnce(next);
  await act(async () => session.emit(next.state));
  expect(session.result.current.hand?.round).toBe(2);
  expect(session.result.current.hand?.hand.isLockedIn).toBe(false);
});

it('resubscribes after reconnecting the same client and restores authoritative readiness', async () => {
  vi.mocked(fetchGameSnapshot).mockResolvedValue(snapshot(2));
  const session = setup();
  await act(async () => session.acknowledge());
  await act(async () => session.setConnection(null));
  expect(session.result.current.synchronized).toBe(false);
  const recovered = snapshot(5);
  recovered.state.readyPlayers = { me: true };
  vi.mocked(fetchGameSnapshot).mockResolvedValue(recovered);
  act(() => session.setConnection(session.client));
  expect(session.result.current.synchronized).toBe(false);
  await act(async () => session.acknowledge());
  expect(session.client.subscribe).toHaveBeenCalledTimes(2);
  expect(session.result.current.state?.readyPlayers).toEqual({ me: true });
  expect(session.result.current.synchronized).toBe(true);
});

it('ignores late responses and receipts after a room switch or unmount', async () => {
  const old = deferred<GameRecoveryResponse>();
  vi.mocked(fetchGameSnapshot).mockReturnValueOnce(old.promise);
  const session = setup();
  act(() => session.acknowledge());
  const oldSignal = vi.mocked(fetchGameSnapshot).mock.calls[0][1];
  session.rerender({ gameId: 'g2', enabled: true });
  expect(oldSignal?.aborted).toBe(true);
  expect(session.result.current.state).toBeNull();
  await act(async () => old.resolve(snapshot(99)));
  expect(session.result.current.state).toBeNull();
  session.unmount();
  act(() => session.acknowledge());
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(1);
});

it('stops on lost access and does not retry or accept later events', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(fetchGameSnapshot).mockRejectedValue(new RoomRequestError('kicked', 403));
  const session = setup();
  await act(async () => session.acknowledge());
  expect(session.result.current.unavailable).toBe(true);
  act(() => session.emit(snapshot(2).state));
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30000);
  });
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(1);
  expect(session.result.current.hand).toBeUndefined();
});

it('retries failed recovery but stops retrying once a snapshot succeeds', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.mocked(fetchGameSnapshot).mockRejectedValueOnce(new Error('offline')).mockResolvedValue(snapshot(4));
  const session = setup();
  await act(async () => session.acknowledge());
  expect(session.result.current.synchronized).toBe(false);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1000);
  });
  expect(session.result.current.synchronized).toBe(true);
  await act(async () => {
    await vi.advanceTimersByTimeAsync(30000);
  });
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(2);
});

it('reconnects when subscription confirmation never arrives', async () => {
  vi.useFakeTimers();
  const session = setup();
  await act(async () => {
    await vi.advanceTimersByTimeAsync(10000);
  });
  expect(session.client.forceDisconnect).toHaveBeenCalledOnce();
  expect(fetchGameSnapshot).not.toHaveBeenCalled();
});

it('refreshes after a command or browser focus and coalesces overlapping recovery', async () => {
  const inFlight = deferred<GameRecoveryResponse>();
  vi.mocked(fetchGameSnapshot).mockReturnValueOnce(inFlight.promise).mockResolvedValue(snapshot(3));
  const session = setup();
  act(() => session.acknowledge());
  act(() => {
    session.result.current.refresh();
    window.dispatchEvent(new Event('focus'));
  });
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(1);
  await act(async () => inFlight.resolve(snapshot(2)));
  await waitFor(() => expect(session.result.current.state?.revision).toBe(3));
  expect(fetchGameSnapshot).toHaveBeenCalledTimes(2);
});
