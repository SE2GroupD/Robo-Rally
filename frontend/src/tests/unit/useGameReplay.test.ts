import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useGameReplay } from '../../features/game/hooks/useGameReplay';
import { useProgramming } from '../../features/game/hooks/useProgramming';
import type { RecoveredHand } from '../../features/game/types/GameRecoveryResponse';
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

it('keeps a pushed robot chain in place until the pusher reaches it', async () => {
  const pusher = { playerId: 'pusher', x: 0, y: 0, direction: 'EAST' as const };
  const pushed = { playerId: 'pushed', x: 2, y: 0, direction: 'EAST' as const };
  const chain = { playerId: 'chain', x: 3, y: 0, direction: 'EAST' as const };
  const independent = { playerId: 'independent', x: 0, y: 2, direction: 'EAST' as const };
  const initial: BoardStateDto = {
    ...before,
    robots: [pusher, pushed, chain, independent],
  };
  const resolved: BoardStateDto = {
    ...initial,
    round: 2,
    robots: [
      { ...pusher, x: 2 },
      { ...pushed, x: 3 },
      { ...chain, x: 4 },
      { ...independent, x: 1 },
    ],
    lastResolution: {
      round: 1,
      startingRobots: initial.robots,
      steps: [
        {
          registerNumber: 1,
          phases: [
            {
              phase: 'CARD',
              robots: [
                { ...pusher, card: 'MOVE_2', x: 2 },
                { ...pushed, card: 'POWER_UP', x: 3 },
                { ...chain, card: 'POWER_UP', x: 4 },
                { ...independent, card: 'MOVE_1', x: 1 },
              ],
            },
          ],
        },
      ],
    },
  };

  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: initial } });
  rerender({ s: resolved });

  await tick();
  expect(result.current.robots).toEqual([{ ...pusher, x: 1 }, pushed, chain, { ...independent, x: 1 }]);

  await tick();
  expect(result.current.robots).toEqual(resolved.robots);
});

it('counts as replaying from the first render in which an unplayed resolution arrives', () => {
  const rounds: (number | null)[] = [];
  const { rerender } = renderHook(
    ({ s }) => {
      const replay = useGameReplay(s);
      rounds.push(replay.programmingRound);
      return replay;
    },
    { initialProps: { s: before } },
  );
  rounds.length = 0;
  rerender({ s: after });
  expect(rounds[0]).toBeNull();
});

it('does not replay a resolution that was already there on first load', () => {
  const { result } = renderHook(() => useGameReplay(after));
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.robots).toEqual(after.robots);
});

it('finishes the animation early when another player starts the next programming timer', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: after });
  expect(result.current.isReplaying).toBe(true);
  rerender({ s: { ...after, programmingDeadline: '2026-01-01T00:00:30Z' } });
  await tick();
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.programmingRound).toBe(2);
  expect(result.current.robots).toEqual(after.robots);
});

it('does not start a past animation when the next programming timer is already running', () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: { ...after, programmingDeadline: '2026-01-01T00:00:30Z' } });
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.programmingRound).toBe(2);
  expect(result.current.robots).toEqual(after.robots);
});

it('does not rewind robots when the authoritative resolution position is already visible', async () => {
  const finalRobot = { ...start, x: 3 };
  const delayedResolution: TurnResolutionDto = {
    round: 1,
    startingRobots: [start],
    steps: [
      {
        registerNumber: 1,
        phases: [{ phase: 'CARD', robots: [{ ...finalRobot, card: 'MOVE_2' }] }],
      },
    ],
  };
  const alreadySettled = { ...before, robots: [finalRobot] };
  const withDelayedReplay = {
    ...alreadySettled,
    round: 2,
    lastResolution: delayedResolution,
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), {
    initialProps: { s: alreadySettled },
  });

  rerender({ s: withDelayedReplay });

  expect(result.current.robots).toEqual([finalRobot]);
  await tick();
  expect(result.current.robots).toEqual([finalRobot]);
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

it('reveals all cards before movement, keeps prior registers and clears after the last animation', async () => {
  const first = { A: 'MOVE_2', B: 'MOVE_1' } as const;
  const second = { A: 'SPAM', B: 'TURN_RIGHT' } as const;
  const state = {
    ...after,
    lastResolution: {
      ...resolution,
      revealedRegisters: [first, second],
      steps: [
        ...resolution.steps,
        {
          registerNumber: 2,
          phases: [
            {
              phase: 'CARD' as const,
              robots: [{ ...start, card: 'SPAM' as const, replacement: 'POWER_UP' as const, x: 3, y: 2 }],
            },
          ],
        },
      ],
    },
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: state });
  expect(result.current.revealed).toEqual([first]);
  expect(result.current.robots).toEqual([start]);
  await act(async () => vi.advanceTimersByTimeAsync(4 * 350));
  expect(result.current.revealed).toEqual([first, second]);
  expect(result.current.replacements[1]).toEqual({});
  await tick();
  expect(result.current.replacements[1]).toEqual({ A: 'POWER_UP' });
  await tick();
  expect(result.current.revealed).toBeUndefined();
});

it('continues an updated replay without duplicating a register when another player answers mid-animation', async () => {
  const reveals = [{ A: 'MOVE_2', B: 'WEASEL_ROUTINE' }] as const;
  const partial = { ...resolution, revealedRegisters: [...reveals] };
  const paused = {
    ...before,
    lastResolution: partial,
    pendingChoices: [
      {
        playerId: 'B',
        registerNumber: 1,
        card: 'WEASEL_ROUTINE' as const,
        options: ['TURN_LEFT' as const],
      },
    ],
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: paused });
  await tick();
  const turn = { ...start, playerId: 'B', direction: 'WEST' as const, card: 'WEASEL_ROUTINE' as const };
  rerender({
    s: {
      ...after,
      lastResolution: {
        ...partial,
        steps: [
          ...partial.steps,
          {
            registerNumber: 1,
            phases: [{ phase: 'CARD', robots: [turn] }],
          },
        ],
      },
    },
  });
  await act(async () => vi.advanceTimersByTimeAsync(4 * 350));
  expect(result.current.robots.find((robot) => robot.playerId === 'B')?.direction).toBe('WEST');
  expect(result.current.revealed).toEqual(reveals);
  await tick();
  expect(result.current.revealed).toBeUndefined();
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

const advance = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

const fallResolution = (extra: Record<string, unknown> = { fellX: 5, fellY: 1 }): TurnResolutionDto => ({
  round: 1,
  startingRobots: [{ playerId: 'A', x: 4, y: 1, direction: 'EAST' }],
  steps: [
    {
      registerNumber: 1,
      phases: [
        {
          phase: 'CARD',
          robots: [{ playerId: 'A', card: 'MOVE_3', x: 1, y: 1, direction: 'EAST', damageTaken: 2, rebooted: true, ...extra }],
        },
      ],
    },
  ],
});

function replayFall(stepResolution: TurnResolutionDto) {
  const far = { playerId: 'A', x: 4, y: 1, direction: 'EAST' as const };
  const hook = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: { ...before, robots: [far] } } });
  hook.rerender({
    s: { ...before, round: 2, robots: [{ ...far, x: 1 }], lastResolution: stepResolution },
  });
  return hook;
}

it('slides a falling robot to the pit, drops it out of sight, then drops it in from above onto its reboot space', async () => {
  const { result } = replayFall(fallResolution());

  await tick(); // the replay starts, and the robot slides to the pit
  expect(result.current.robots[0]).toMatchObject({ x: 5, y: 1 });
  expect(result.current.playback).toMatchObject({ cards: { A: 'MOVE_3' }, damage: { A: 2 }, rebooted: ['A'] });
  expect(result.current.robotFx).toEqual({});

  await tick(); // it has reached the pit: it falls
  expect(result.current.robotFx).toEqual({ A: 'falling' });
  expect(result.current.robots[0]).toMatchObject({ x: 5, y: 1 });

  await advance(700); // gone: it reappears on the reboot space, dropping in
  expect(result.current.robotFx).toEqual({ A: 'dropping' });
  expect(result.current.robots[0]).toMatchObject({ x: 1, y: 1 });

  await advance(950);
  expect(result.current.robotFx).toEqual({});
  expect(result.current.isReplaying).toBe(false);
  expect(result.current.playback).toBeNull();
});

it('still drops a rebooted robot in when the server did not say where it fell', async () => {
  const { result } = replayFall(fallResolution({}));

  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 4, y: 1 }); // stays put until it falls
  await tick();
  expect(result.current.robotFx).toEqual({ A: 'falling' });
  await advance(700);
  expect(result.current.robots[0]).toMatchObject({ x: 1, y: 1 });
  expect(result.current.robotFx).toEqual({ A: 'dropping' });
  await advance(950);
  expect(result.current.isReplaying).toBe(false);
});

it('shows each laser beam for a little longer than a normal step', async () => {
  const beam = { x: 1, y: 0, direction: 'SOUTH' as const, endX: 1, endY: 1, beams: 1, hitPlayerId: 'A' };
  const fired: TurnResolutionDto = {
    round: 1,
    startingRobots: [start],
    steps: [
      {
        registerNumber: 2,
        phases: [{ phase: 'BOARD_LASER', robots: [{ card: null, ...start, damageTaken: 1 }], beams: [beam] }],
      },
    ],
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: { ...before, round: 2, lastResolution: fired } });

  await tick();
  expect(result.current.playback).toMatchObject({ phase: 'BOARD_LASER', beams: [beam], damage: { A: 1 } });
  await tick();
  expect(result.current.isReplaying).toBe(true); // the beam is still burning
  await advance(300);
  expect(result.current.isReplaying).toBe(false);
});

it('reports the card played in place of a SPAM and the damage a board laser dealt', async () => {
  const played: TurnResolutionDto = {
    round: 1,
    startingRobots: [start],
    steps: [
      {
        registerNumber: 1,
        phases: [
          {
            phase: 'CARD',
            robots: [{ playerId: 'A', card: 'SPAM', replacement: 'MOVE_1', x: 2, y: 1, direction: 'EAST' }],
          },
          {
            phase: 'BOARD_LASER',
            robots: [{ playerId: 'A', card: null, x: 2, y: 1, direction: 'EAST', damageTaken: 1 }],
          },
        ],
      },
    ],
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: { ...before, round: 2, robots: [{ ...start, x: 2 }], lastResolution: played } });

  await tick();
  expect(result.current.playback).toMatchObject({ phase: 'CARD', cards: { A: 'SPAM' }, replacements: { A: 'MOVE_1' } });
  await tick();
  expect(result.current.playback).toMatchObject({ phase: 'BOARD_LASER', damage: { A: 1 } });
  await tick();

  expect(result.current.isReplaying).toBe(false);
});

it('keeps who shot whom while the robot lasers fire', async () => {
  const beam = { x: 1, y: 1, direction: 'EAST' as const, endX: 4, endY: 1, beams: 1, hitPlayerId: 'B', shooterPlayerId: 'A' };
  const fired: TurnResolutionDto = {
    round: 1,
    startingRobots: [start],
    steps: [
      {
        registerNumber: 1,
        phases: [
          {
            phase: 'ROBOT_LASER',
            robots: [
              { card: null, ...start },
              { playerId: 'B', card: null, x: 4, y: 1, direction: 'WEST', damageTaken: 1 },
            ],
            beams: [beam],
          },
        ],
      },
    ],
  };
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({ s: { ...before, round: 2, lastResolution: fired } });

  await tick();
  expect(result.current.playback).toMatchObject({ phase: 'ROBOT_LASER', beams: [beam], damage: { B: 1 } });
  expect(result.current.playback?.beams?.[0]).toMatchObject({ shooterPlayerId: 'A', hitPlayerId: 'B' });
  await tick();
  await advance(300);
  expect(result.current.isReplaying).toBe(false);
});

it('shows the card that replaced a Trojan Horse, and the SPAM it gave, while it replays', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({
    s: {
      ...before,
      round: 2,
      robots: [{ playerId: 'A', x: 3, y: 1, direction: 'EAST' }],
      lastResolution: cardResolution({ card: 'TROJAN_HORSE', replacement: 'MOVE_2', damageTaken: 2 }),
    },
  });

  await tick();
  expect(result.current.playback).toMatchObject({
    cards: { A: 'TROJAN_HORSE' },
    replacements: { A: 'MOVE_2' },
    damage: { A: 2 },
    rebooted: [],
  });
  expect(result.current.robots[0]).toMatchObject({ x: 2, y: 1 }); // the replacement card moves the robot
});

it('shows a Worm as a reboot even though the robot did not fall', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({
    s: {
      ...before,
      round: 2,
      robots: [{ playerId: 'A', x: 1, y: 1, direction: 'NORTH' }],
      lastResolution: cardResolution({ card: 'WORM', x: 1, y: 1, direction: 'NORTH', damageTaken: 2, rebooted: true }),
    },
  });

  await tick();
  expect(result.current.playback).toMatchObject({ cards: { A: 'WORM' }, damage: { A: 2 }, rebooted: ['A'] });
  await tick();
  expect(result.current.robotFx).toEqual({ A: 'falling' });
  await advance(700);
  expect(result.current.robotFx).toEqual({ A: 'dropping' });
  await advance(950);
  expect(result.current.isReplaying).toBe(false);
});

it('shows the card an Again played instead of repeating a Trojan Horse', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({
    s: {
      ...before,
      round: 2,
      robots: [{ playerId: 'A', x: 3, y: 1, direction: 'EAST' }],
      lastResolution: cardResolution({ card: 'AGAIN', replacement: 'MOVE_2' }),
    },
  });

  await tick();
  expect(result.current.playback).toMatchObject({ cards: { A: 'AGAIN' }, replacements: { A: 'MOVE_2' } });
});

const cardResolution = (robot: Record<string, unknown>): TurnResolutionDto => ({
  round: 1,
  startingRobots: [start],
  steps: [
    {
      registerNumber: 1,
      phases: [{ phase: 'CARD', robots: [{ playerId: 'A', x: 3, y: 1, direction: 'EAST', ...robot } as never] }],
    },
  ],
});

it('shows the card that replaced a Trojan Horse, and the SPAM it gave, while it replays', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({
    s: {
      ...before,
      round: 2,
      robots: [{ playerId: 'A', x: 3, y: 1, direction: 'EAST' }],
      lastResolution: cardResolution({ card: 'TROJAN_HORSE', replacement: 'MOVE_2', damageTaken: 2 }),
    },
  });

  await tick();
  expect(result.current.playback).toMatchObject({
    cards: { A: 'TROJAN_HORSE' },
    replacements: { A: 'MOVE_2' },
    damage: { A: 2 },
    rebooted: [],
  });
  expect(result.current.robots[0]).toMatchObject({ x: 2, y: 1 }); // the replacement card moves the robot
});

it('shows a Worm as a reboot even though the robot did not fall', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({
    s: {
      ...before,
      round: 2,
      robots: [{ playerId: 'A', x: 1, y: 1, direction: 'NORTH' }],
      lastResolution: cardResolution({ card: 'WORM', x: 1, y: 1, direction: 'NORTH', damageTaken: 2, rebooted: true }),
    },
  });

  await tick();
  expect(result.current.playback).toMatchObject({ cards: { A: 'WORM' }, damage: { A: 2 }, rebooted: ['A'] });
  await tick();
  expect(result.current.robotFx).toEqual({ A: 'falling' });
  await advance(700);
  expect(result.current.robotFx).toEqual({ A: 'dropping' });
  await advance(950);
  expect(result.current.isReplaying).toBe(false);
});

it('shows the card an Again played instead of repeating a Trojan Horse', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });
  rerender({
    s: {
      ...before,
      round: 2,
      robots: [{ playerId: 'A', x: 3, y: 1, direction: 'EAST' }],
      lastResolution: cardResolution({ card: 'AGAIN', replacement: 'MOVE_2' }),
    },
  });

  await tick();
  expect(result.current.playback).toMatchObject({ cards: { A: 'AGAIN' }, replacements: { A: 'MOVE_2' } });
});

it('plays every activation phase after a pause has been approved', async () => {
  const { result, rerender } = renderHook(({ s }) => useGameReplay(s), { initialProps: { s: before } });

  rerender({ s: after });
  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 2, y: 1 }); // step 1 of MOVE_2

  rerender({
    s: {
      ...after,
      pauseState: {
        round: 1,
        requestedByPlayerId: 'A',
        status: 'PENDING_ACTIVATION',
        votes: { A: true },
        resumeReadyPlayerIds: [],
        pausedInCurrentRound: false,
      },
    },
  });

  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 3, y: 1 });
  await tick();
  expect(result.current.robots[0]).toMatchObject({ x: 3, y: 2, direction: 'SOUTH' });
  await tick();
  expect(result.current.isReplaying).toBe(false);
});

it('keeps locked registers visible during execution instead of clearing them for the next round early', async () => {
  const round1Hand: RecoveredHand = {
    round: 1,
    hand: {
      playerId: 'A',
      cards: [],
      drawPileCount: 10,
      discardPileCount: 0,
      lockedRegisters: ['MOVE_2', 'TURN_LEFT', 'MOVE_1', 'POWER_UP', 'TURN_RIGHT'],
      isLockedIn: true,
    },
  };
  const round2Hand: RecoveredHand = {
    round: 2,
    hand: {
      playerId: 'A',
      cards: ['U_TURN', 'TURN_RIGHT', 'MOVE_3', 'MOVE_2', 'MOVE_1', 'MOVE_2', 'POWER_UP', 'TURN_LEFT', 'BACK_UP'],
      drawPileCount: 1,
      discardPileCount: 5,
      lockedRegisters: [],
      isLockedIn: false,
    },
  };

  const seenProgrammingRounds: (number | null)[] = [];
  const { result, rerender } = renderHook(
    ({ state, hand }: { state: BoardStateDto; hand: RecoveredHand }) => {
      const replay = useGameReplay(state);
      seenProgrammingRounds.push(replay.programmingRound);
      const programming = useProgramming('g', replay.programmingRound, hand, true);
      return { replay, programming };
    },
    { initialProps: { state: before, hand: round1Hand } },
  );

  expect(result.current.programming.registers).toEqual(['MOVE_2', 'TURN_LEFT', 'MOVE_1', 'POWER_UP', 'TURN_RIGHT']);
  seenProgrammingRounds.length = 0;

  // Server resolves Round 1 and delivers Round 2 state + Round 2 hand atomically in the same render.
  rerender({ state: after, hand: round2Hand });

  // programmingRound must NEVER flash to 2 before the replay finishes, so the 5 locked cards stay visible.
  expect(seenProgrammingRounds).not.toContain(2);
  expect(result.current.replay.isReplaying).toBe(true);
  expect(result.current.replay.programmingRound).toBeNull();
  expect(result.current.programming.registers).toEqual(['MOVE_2', 'TURN_LEFT', 'MOVE_1', 'POWER_UP', 'TURN_RIGHT']);

  // Cards stay visible across the replay steps.
  await tick();
  expect(result.current.programming.registers).toEqual(['MOVE_2', 'TURN_LEFT', 'MOVE_1', 'POWER_UP', 'TURN_RIGHT']);
  await tick();
  await tick();
  await tick();

  // Only once execution finishes do the registers clear and Round 2's 9 cards appear in hand.
  expect(result.current.replay.isReplaying).toBe(false);
  expect(result.current.replay.programmingRound).toBe(2);
  expect(result.current.programming.registers).toEqual([null, null, null, null, null]);
  expect(result.current.programming.hand).toEqual(round2Hand.hand.cards);
});
