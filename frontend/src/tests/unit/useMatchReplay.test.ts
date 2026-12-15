import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { buildMatchReplayFrames, useMatchReplay } from '../../features/game/hooks/useMatchReplay';
import type { TurnResolutionDto } from '../../features/game/types/GameStateDto';

it('keeps rounds, registers, board effects and checkpoint events in recorded order', () => {
  const roundOne: TurnResolutionDto = {
    round: 1,
    startingRobots: [{ playerId: 'pilot', x: 0, y: 0, direction: 'EAST' }],
    steps: [
      {
        registerNumber: 1,
        phases: [
          { phase: 'CARD', robots: [{ playerId: 'pilot', card: 'MOVE_2', x: 2, y: 0, direction: 'EAST' }] },
          { phase: 'BELT', robots: [{ playerId: 'pilot', card: null, x: 2, y: 1, direction: 'SOUTH' }] },
          {
            phase: 'GEAR',
            robots: [{ playerId: 'pilot', card: null, x: 2, y: 1, direction: 'WEST' }],
            checkpointEvents: [{ playerId: 'pilot', checkpointNumber: 1 }],
          },
        ],
      },
    ],
  };
  const roundTwo: TurnResolutionDto = {
    round: 2,
    startingRobots: [{ playerId: 'pilot', x: 2, y: 1, direction: 'WEST' }],
    steps: [
      {
        registerNumber: 1,
        phases: [{ phase: 'PUSH_PANEL', robots: [{ playerId: 'pilot', card: null, x: 1, y: 1, direction: 'WEST' }] }],
      },
    ],
  };

  const frames = buildMatchReplayFrames([roundOne, roundTwo]);

  expect(frames.map(({ round, registerNumber, phase }) => [round, registerNumber, phase])).toEqual([
    [1, null, null],
    [1, 1, 'CARD'],
    [1, 1, 'CARD'],
    [1, 1, 'BELT'],
    [1, 1, 'GEAR'],
    [2, null, null],
    [2, 1, 'PUSH_PANEL'],
  ]);
  expect(frames[1].robots[0]).toMatchObject({ x: 1, y: 0 });
  expect(frames[4].checkpointEvents).toEqual([{ playerId: 'pilot', checkpointNumber: 1 }]);
  expect(frames[4].checkpointProgress[0]).toEqual({
    playerId: 'pilot',
    completedCheckpoints: [1],
    nextCheckpoint: 2,
  });
  expect(roundOne.startingRobots[0]).toMatchObject({ x: 0, y: 0 });
});

it('keeps a pushed robot chain in place until the pusher reaches it without delaying unrelated movement', () => {
  const pusher = { playerId: 'pusher', x: 0, y: 0, direction: 'EAST' as const };
  const pushed = { playerId: 'pushed', x: 2, y: 0, direction: 'EAST' as const };
  const chain = { playerId: 'chain', x: 3, y: 0, direction: 'EAST' as const };
  const independent = { playerId: 'independent', x: 0, y: 2, direction: 'EAST' as const };
  const round: TurnResolutionDto = {
    round: 1,
    startingRobots: [pusher, pushed, chain, independent],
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
  };

  const frames = buildMatchReplayFrames([round]);

  expect(frames[1].robots).toEqual([{ ...pusher, x: 1 }, pushed, chain, { ...independent, x: 1 }]);
  expect(frames[2].robots).toEqual([
    { ...pusher, x: 2 },
    { ...pushed, x: 3 },
    { ...chain, x: 4 },
    { ...independent, x: 1 },
  ]);
});

const pilot = { playerId: 'pilot', x: 0, y: 0, direction: 'EAST' } as const;
const guest = { ...pilot, playerId: 'guest', y: 1 };
const recorded: TurnResolutionDto = {
  round: 4,
  startingRobots: [pilot, guest],
  revealedRegisters: [
    { pilot: 'MOVE_2', guest: 'TURN_RIGHT' },
    { pilot: 'SPAM', guest: 'TROJAN_HORSE' },
    { guest: 'AGAIN' },
    { guest: 'MOVE_1' },
    { guest: 'POWER_UP' },
  ],
  steps: [
    {
      registerNumber: 1,
      phases: [
        { phase: 'CARD', robots: [{ ...pilot, x: 2, card: 'MOVE_2' }] },
        { phase: 'BELT', robots: [{ ...pilot, x: 2, card: null }] },
      ],
    },
    {
      registerNumber: 2,
      phases: [
        { phase: 'CARD', robots: [{ ...guest, card: 'TROJAN_HORSE' }] },
        { phase: 'CARD', robots: [{ ...guest, card: 'TROJAN_HORSE', replacement: 'TURN_LEFT' }] },
      ],
    },
    {
      registerNumber: 2,
      phases: [
        { phase: 'CARD', robots: [{ ...pilot, x: 4, card: 'SPAM', replacement: 'MOVE_2' }] },
        { phase: 'GEAR', robots: [{ ...pilot, x: 4, card: null }] },
      ],
    },
    {
      registerNumber: 3,
      phases: [{ phase: 'CARD', robots: [{ ...guest, card: 'AGAIN', replacement: 'BACK_UP' }] }],
    },
    { registerNumber: 4, phases: [{ phase: 'CARD', robots: [{ ...guest, card: 'MOVE_1' }] }] },
    { registerNumber: 5, phases: [{ phase: 'CARD', robots: [{ ...guest, card: 'POWER_UP' }] }] },
  ],
};

const stopped: TurnResolutionDto = {
  ...recorded,
  round: 5,
  revealedRegisters: [{ guest: 'MOVE_3' }, { guest: 'SPAM' }],
  steps: [{ registerNumber: 1, phases: [{ phase: 'CARD', robots: [{ ...guest, card: 'MOVE_3' }] }] }],
};

it('reveals only reached registers and clears the previous round even when the next round stops early', () => {
  const frames = buildMatchReplayFrames([recorded, stopped]);
  expect(frames.map((frame) => frame.revealedRegisters.length)).toEqual([0, 1, 1, 1, 2, 2, 2, 2, 2, 3, 4, 5, 0, 1]);
  expect(frames[1].revealedRegisters).toEqual([{ pilot: 'MOVE_2', guest: 'TURN_RIGHT' }]);
  expect(frames[11].revealedRegisters).toEqual(recorded.revealedRegisters);
  expect(frames[12].registerReplacements).toEqual([]);
  expect(frames[13].revealedRegisters).toEqual([{ guest: 'MOVE_3' }]);
  expect(frames[13].registerReplacements).toEqual([]);
});

it('merges replacements at their recorded phase across repeated steps without changing earlier frames', () => {
  const frames = buildMatchReplayFrames([recorded]);
  expect(frames[4].registerReplacements[1]).toBeUndefined();
  expect(frames[5].registerReplacements[1]).toEqual({ guest: 'TURN_LEFT' });
  const both = { pilot: 'MOVE_2', guest: 'TURN_LEFT' };
  expect(frames[6].registerReplacements[1]).toEqual(both);
  expect(frames[7].registerReplacements).toBe(frames[6].registerReplacements);
  expect(frames[8].registerReplacements).toBe(frames[6].registerReplacements);
  expect(frames[8].replacements).toEqual({});
  expect(frames[8].registerReplacements[2]).toBeUndefined();
  expect(frames[11].registerReplacements[1]).toEqual(both);
  expect(frames[11].registerReplacements[2]).toEqual({ guest: 'BACK_UP' });
});

it('does not mutate recordings or carry state between builds', () => {
  const original = structuredClone(recorded);
  const first = buildMatchReplayFrames([recorded]);
  expect(buildMatchReplayFrames([recorded])).toEqual(first);
  expect(recorded).toEqual(original);
  expect(buildMatchReplayFrames([])).toEqual([]);
});

it('keeps phase events but never reconstructs missing registers from them', () => {
  for (const revealedRegisters of [undefined, []]) {
    const frames = buildMatchReplayFrames([{ ...recorded, revealedRegisters }]);
    expect(frames[6].replacements).toEqual({ pilot: 'MOVE_2' });
    expect(frames.every((frame) => !frame.revealedRegisters.length && !frame.registerReplacements.length)).toBe(true);
  }
});

it('does not attach a replacement to a missing original card', () => {
  const frames = buildMatchReplayFrames([{ ...recorded, revealedRegisters: [{}, { guest: 'TROJAN_HORSE' }] }]);
  expect(frames[6].registerReplacements[1]).toEqual({ guest: 'TURN_LEFT' });
});

it('restores the board and replacement snapshot together when stepping and seeking between rounds', () => {
  const rounds = [recorded, stopped];
  const { result } = renderHook(() => useMatchReplay(rounds));
  act(() => result.current.start());
  act(() => result.current.seek(6));
  act(() => result.current.previous());
  expect(result.current.playing).toBe(false);
  expect(result.current.frame?.robots[0].x).toBe(2);
  expect(result.current.frame?.registerReplacements[1]).toEqual({ guest: 'TURN_LEFT' });
  act(() => result.current.next());
  expect(result.current.frame?.robots[0].x).toBe(3);
  expect(result.current.frame?.registerReplacements[1].pilot).toBe('MOVE_2');
  act(() => result.current.seek(13));
  expect(result.current.frame?.revealedRegisters).toEqual([{ guest: 'MOVE_3' }]);
  act(() => result.current.seek(11));
  expect(result.current.frame?.revealedRegisters).toHaveLength(5);
  act(() => result.current.stop());
  expect(result.current.active).toBe(false);
  act(() => result.current.start());
  expect(result.current.frame?.revealedRegisters).toEqual([]);
});

it('keeps the panel synchronized through pause, speed change, automatic completion and restart', () => {
  vi.useFakeTimers();
  try {
    const rounds = [recorded];
    const { result, unmount } = renderHook(() => useMatchReplay(rounds, true));
    const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
    advance(700);
    expect(result.current.frame?.revealedRegisters).toHaveLength(1);
    act(() => result.current.togglePlaying());
    act(() => result.current.seek(10));
    act(() => result.current.setSpeed(2));
    advance(1400);
    expect(result.current.frame?.revealedRegisters).toHaveLength(4);
    act(() => result.current.togglePlaying());
    advance(350);
    expect(result.current.playing).toBe(false);
    expect(result.current.frame?.revealedRegisters).toHaveLength(5);
    act(() => result.current.togglePlaying());
    expect(result.current.playing).toBe(true);
    expect(result.current.frame?.revealedRegisters).toEqual([]);
    expect(result.current.frame?.registerReplacements).toEqual([]);
    unmount();
  } finally {
    vi.useRealTimers();
  }
});
