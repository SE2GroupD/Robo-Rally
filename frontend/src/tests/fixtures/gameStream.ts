import { vi } from 'vitest';
import type { Client, IMessage } from '@stomp/stompjs';
import type * as GameApi from '../../features/game/api/gameApi';
import type { BoardStateDto } from '../../features/game/types/GameStateDto';
import type { GameRecoveryResponse } from '../../features/game/types/GameRecoveryResponse';

export function recoverySnapshot(state: Partial<BoardStateDto>, gameId = 'g1', revision = 1): GameRecoveryResponse {
  return {
    state: {
      gameId,
      revision,
      readyPlayers: {},
      round: 1,
      width: 12,
      height: 12,
      robots: [],
      tiles: [],
      lockedInPlayerIds: [],
      checkpointProgress: [],
      totalCheckpoints: 4,
      winner: null,
      lastResolution: null,
      pendingChoices: [],
      ...state,
    },
    hand: {
      playerId: state.robots?.[0]?.playerId ?? 'me',
      cards: ['MOVE_1', 'MOVE_2', 'MOVE_3', 'TURN_LEFT', 'AGAIN'],
      drawPileCount: 13,
      discardPileCount: 0,
      isLockedIn: false,
      lockedRegisters: [],
    },
  };
}

/** Adapter for existing page fixtures; synchronization itself is tested with explicit live events. */
export function createGameApiMock(original: Partial<typeof GameApi>) {
  const fetchBoardState = vi.fn<typeof GameApi.fetchBoardState>();
  return {
    ...original,
    fetchBoardState,
    requestGamePause: vi.fn<typeof GameApi.requestGamePause>().mockResolvedValue(undefined),
    submitPauseVote: vi.fn<typeof GameApi.submitPauseVote>().mockResolvedValue(undefined),
    submitPauseResumeReady: vi.fn<typeof GameApi.submitPauseResumeReady>().mockResolvedValue(undefined),
    prolongGamePause: vi.fn<typeof GameApi.prolongGamePause>().mockResolvedValue(undefined),
    resumeGameEarly: vi.fn<typeof GameApi.resumeGameEarly>().mockResolvedValue(undefined),
    startChoiceTimer: vi.fn<typeof GameApi.startChoiceTimer>().mockResolvedValue(undefined),
    fetchGameSnapshot: vi.fn(async (gameId: string, signal?: AbortSignal) =>
      recoverySnapshot(await fetchBoardState(gameId, signal), gameId, fetchBoardState.mock.calls.length),
    ),
  };
}

export function createTestSocket(autoReceipt = true) {
  const receipts = new Map<string, () => void>();
  const handlers = new Map<string, (message: IMessage) => void>();
  const destinations = new Map<string, string>();
  let nextId = 0;
  const client = {
    connected: true,
    publish: vi.fn(),
    forceDisconnect: vi.fn(),
    watchForReceipt: vi.fn((id: string, callback: () => void) => receipts.set(id, callback)),
    subscribe: vi.fn((destination: string, handler: (message: IMessage) => void, headers?: { receipt?: string }) => {
      const id = String(nextId++);
      handlers.set(id, handler);
      destinations.set(id, destination);
      if (autoReceipt && headers?.receipt) queueMicrotask(() => receipts.get(headers.receipt!)?.());
      return {
        id,
        unsubscribe: vi.fn(() => {
          handlers.delete(id);
          destinations.delete(id);
        }),
      };
    }),
  };
  return {
    client: client as unknown as Client,
    acknowledge: () => receipts.forEach((callback) => callback()),
    /** Delivers an event only to subscribers of destinations ending in `suffix`, like the real broker. */
    emitTo: (suffix: string, body: unknown) =>
      handlers.forEach((handler, id) => {
        if (destinations.get(id)?.endsWith(suffix)) handler({ body: JSON.stringify(body) } as IMessage);
      }),
    emit: (state: unknown) => handlers.forEach((handler) => handler({ body: JSON.stringify(state) } as IMessage)),
  };
}

/** Lets a test announce a room change through whichever socket its `useGlobalSocket` mock created. */
export const roomSocket = { announceRoomUpdate: () => {}, announceGameUpdate: (_state: unknown) => {} };
