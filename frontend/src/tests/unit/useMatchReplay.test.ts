import { expect, it } from 'vitest';
import { buildMatchReplayFrames } from '../../features/game/hooks/useMatchReplay';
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
