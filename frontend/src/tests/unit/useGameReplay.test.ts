import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGameReplay } from '../../features/game/hooks/useGameReplay';
import type { BoardStateDto, TurnResolutionDto } from '../../features/game/types/GameStateDto';

const start = { playerId: 'A', x: 1, y: 1, direction: 'EAST' as const };

const resolution: TurnResolutionDto = {
  round: 1,
  startingRobots: [start],
  steps: [
    {
      registerNumber: 1,
      phases: [
        { phase: 'CARD', robots: [{ playerId: 'A', card: 'MOVE_2', x: 3, y: 1, direction: 'EAST' }] },
        { phase: 'BELT', robots: [{ playerId: 'A', card: null, x: 3, y: 2, direction: 'SOUTH' }] },
      ],
    },
  ],
};

const before: BoardStateDto = {
  winner: null,
  gameId: 'g',
  width: 12,
  height: 12,
  robots: [start],
  tiles: [],
  round: 1,
  lockedInPlayerIds: [],
  checkpointProgress: [],
  totalCheckpoints: 4,
  lastResolution: null,
  pendingChoices: [],
};
const after: BoardStateDto = {
  ...before,
  round: 2,
  robots: [{ playerId: 'A', x: 3, y: 2, direction: 'SOUTH' }],
  lastResolution: resolution,
};

const tick = () => act(async () => void (await vi.advanceTimersByTimeAsync(350)));

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it('replays card movement tile by tile, then the belt phase, then settles on the server state', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  expect(result.current.robots).toEqual([start]);
  expect(result.current.programmingRound).toBe(1);

  rerender({ s: after });
  expect(result.current.isReplaying).toBe(true);
  expect(result.current.programmingRound).toBeNull();
  expect(result.current.robots[0]).toMatchObject({ x: 1, y: 1 });

  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 2, y: 1 }); // first tile of MOVE_2
  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 3, y: 1 });
  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 3, y: 2, direction: 'SOUTH' }); // belt phase
  await tick();

  expect(result.current.isReplaying).toBe(false);
  expect(result.current.robots).toEqual(after.robots);
  expect(result.current.programmingRound).toBe(2);
});

it('does not replay a resolution that was already there on first load', () => {
  const { result } = renderHook(() => useGameReplay(after));
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.robots).toEqual(after.robots);
});

it('stops animating quietly when the game view closes mid-replay', async () => {
  const { result, rerender, unmount } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: after });
  const robotsWhenClosed = result.current.robots;
  unmount();
  await tick();
  await tick();
  expect(result.current.robots).toBe(robotsWhenClosed);
});

it('settles on no robots if the state disappears during a replay, and places robots missing from the start', async () => {
  const joiner = { playerId: 'B', card: 'MOVE_1' as const, x: 5, y: 5, direction: 'NORTH' as const };
  const withJoiner: BoardStateDto = {
    ...after,
    lastResolution: { ...resolution, steps: [{ registerNumber: 1, phases: [{ phase: 'CARD', robots: [joiner] }] }] },
  };
  const { result, rerender } = renderHook(({ s }: { s: BoardStateDto | null }) => useGameReplay(s), {
    initialProps: { s: before } as { s: BoardStateDto | null },
  });
  rerender({ s: withJoiner });
  await tick();
  expect(result.current.robots).toContainEqual({ playerId: 'B', x: 5, y: 5, direction: 'NORTH' });

  rerender({ s: null });
  await tick();
  await tick();
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.robots).toEqual([]);
});

it('replays a round up to where it stopped for a choice, then the rest once it carries on', async () => {
  const register = (registerNumber: number, x: number, direction: 'EAST' | 'SOUTH') => ({
    registerNumber,
    phases: [{ phase: 'CARD' as const, robots: [{ playerId: 'A', card: 'MOVE_1' as const, x, y: 1, direction }] }],
  });
  const stopped: BoardStateDto = {
    ...before,
    robots: [{ playerId: 'A', x: 2, y: 1, direction: 'EAST' }],
    lastResolution: { round: 1, startingRobots: [start], steps: [register(1, 2, 'EAST')] },
    pendingChoices: [{ playerId: 'A', registerNumber: 2, card: 'WEASEL_ROUTINE', options: ['TURN_RIGHT'] }],
  };
  const finished: BoardStateDto = {
    ...before,
    round: 2,
    robots: [{ playerId: 'A', x: 2, y: 1, direction: 'SOUTH' }],
    lastResolution: { round: 1, startingRobots: [start], steps: [register(1, 2, 'EAST'), register(2, 2, 'SOUTH')] },
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });

  rerender({ s: stopped });
  expect(result.current.robots[0]).toMatchObject({ x: 1, y: 1 });
  await tick();
  await tick();
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.robots).toEqual(stopped.robots);

  // The same poll again changes nothing.
  rerender({ s: { ...stopped } });
  expect(result.current.isReplaying).toBe(false);

  rerender({ s: finished });
  expect(result.current.isReplaying).toBe(true);
  expect(result.current.robots[0]).toMatchObject({ x: 2, y: 1, direction: 'EAST' }); // not back to the start
  await tick();
  expect(result.current.robots[0]).toMatchObject({ direction: 'SOUTH' });
  await tick();
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.programmingRound).toBe(2);
});
