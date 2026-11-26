import { beamColor, hitBy, shotBy } from '../../features/game/data/laserBeams';
import type { LaserBeamDto } from '../../features/game/types/GameStateDto';

const names: Record<string, string> = { a: 'Alice', b: 'Bob', c: 'Cleo' };
const nameOf = (playerId: string) => names[playerId];

const beams: LaserBeamDto[] = [
  { x: 0, y: 0, direction: 'EAST', endX: 3, endY: 0, beams: 1, hitPlayerId: 'b', shooterPlayerId: 'a' },
  { x: 3, y: 0, direction: 'WEST', endX: 0, endY: 0, beams: 1, hitPlayerId: 'a', shooterPlayerId: 'b' },
  { x: 5, y: 5, direction: 'NORTH', endX: 5, endY: 0, beams: 1, hitPlayerId: null, shooterPlayerId: 'c' },
  { x: 9, y: 0, direction: 'WEST', endX: 3, endY: 0, beams: 2, hitPlayerId: 'b', shooterPlayerId: null }, // a board laser
];

describe('shotBy', () => {
  it('names the robots a shooter hit, and nobody when it missed', () => {
    expect(shotBy(beams, 'a', nameOf)).toEqual(['Bob']);
    expect(shotBy(beams, 'c', nameOf)).toEqual([]);
  });

  it('copes with no beams at all', () => {
    expect(shotBy(undefined, 'a', nameOf)).toEqual([]);
  });
});

describe('hitBy', () => {
  it('names the robots that shot a target, leaving out board lasers', () => {
    expect(hitBy(beams, 'b', nameOf)).toEqual(['Alice']); // the board laser that also hit Bob has no shooter
    expect(hitBy(beams, 'a', nameOf)).toEqual(['Bob']);
  });

  it('names every shooter when a robot is hit more than once', () => {
    const both: LaserBeamDto[] = [
      { ...beams[0], hitPlayerId: 'c' },
      { ...beams[1], hitPlayerId: 'c', shooterPlayerId: 'b' },
    ];
    expect(hitBy(both, 'c', nameOf)).toEqual(['Alice', 'Bob']);
  });

  it('copes with no beams at all', () => {
    expect(hitBy(undefined, 'a', nameOf)).toEqual([]);
  });
});

describe('beamColor', () => {
  it("uses the robot's own hue so everyone can tell whose beam it is", () => {
    expect(beamColor(120)).toBe('hsl(120, 95%, 58%)');
    expect(beamColor(0)).toBe('hsl(0, 95%, 58%)');
  });

  it('has no colour for an unknown robot', () => {
    expect(beamColor(undefined)).toBeUndefined();
  });
});
