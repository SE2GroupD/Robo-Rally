import { beltInputsByTile, beltKey, beltShape } from '../../features/game/data/conveyorBelts';
import type { Direction, TileData } from '../../features/game/types/Board';

const belt = (x: number, y: number, direction: Direction, isExpress = false): TileData => ({
  x,
  y,
  conveyor: { direction, isExpress },
});
const inputsAt = (tiles: TileData[], x: number, y: number) => beltInputsByTile(tiles).get(beltKey(x, y));

describe('which belts feed a belt', () => {
  it('has no feeders when it stands alone', () => {
    expect(inputsAt([belt(2, 2, 'NORTH')], 2, 2)).toEqual({ back: false, left: false, right: false });
  });

  it('is fed from behind by the belt that points at it', () => {
    const tiles = [belt(2, 2, 'NORTH'), belt(2, 3, 'NORTH')];
    expect(inputsAt(tiles, 2, 2)).toEqual({ back: true, left: false, right: false });
  });

  it.each([
    // The belt under test at (2, 2), and a neighbour that points at it from the side shown.
    ['NORTH', 'left', belt(1, 2, 'EAST')],
    ['NORTH', 'right', belt(3, 2, 'WEST')],
    ['EAST', 'left', belt(2, 1, 'SOUTH')],
    ['EAST', 'right', belt(2, 3, 'NORTH')],
    ['SOUTH', 'left', belt(3, 2, 'WEST')],
    ['SOUTH', 'right', belt(1, 2, 'EAST')],
    ['WEST', 'left', belt(2, 3, 'NORTH')],
    ['WEST', 'right', belt(2, 1, 'SOUTH')],
  ] as const)('a belt facing %s is fed on its %s side', (direction, side, neighbour) => {
    const inputs = inputsAt([belt(2, 2, direction), neighbour], 2, 2);
    expect(inputs).toEqual({ back: false, left: side === 'left', right: side === 'right' });
  });

  it('ignores neighbours that do not point at the belt', () => {
    const tiles = [belt(2, 2, 'NORTH'), belt(1, 2, 'WEST'), belt(3, 2, 'EAST'), belt(2, 3, 'SOUTH'), belt(1, 1, 'EAST')];
    expect(inputsAt(tiles, 2, 2)).toEqual({ back: false, left: false, right: false });
  });

  it('counts a belt of either speed as a feeder', () => {
    expect(inputsAt([belt(2, 2, 'NORTH', true), belt(1, 2, 'EAST', false)], 2, 2)?.left).toBe(true);
    expect(inputsAt([belt(2, 2, 'NORTH', false), belt(1, 2, 'EAST', true)], 2, 2)?.left).toBe(true);
  });

  it('ignores tiles that are not belts', () => {
    const tiles: TileData[] = [belt(2, 2, 'NORTH'), { x: 1, y: 2, gear: 'CLOCKWISE' }];
    expect(inputsAt(tiles, 2, 2)?.left).toBe(false);
    expect(inputsAt(tiles, 1, 2)).toBeUndefined();
  });
});

describe('the shape of a belt', () => {
  it('is straight without any information', () => {
    expect(beltShape(undefined)).toBe('straight');
  });

  it('is straight when nothing feeds it, or only the belt behind it', () => {
    expect(beltShape({ back: false, left: false, right: false })).toBe('straight');
    expect(beltShape({ back: true, left: false, right: false })).toBe('straight');
  });

  it.each([
    { back: false, left: true, right: false },
    { back: false, left: false, right: true },
  ])('turns when it is fed only from one side %j', (inputs) => {
    expect(beltShape(inputs)).toBe('turn');
  });

  it.each([
    { back: true, left: true, right: false },
    { back: true, left: false, right: true },
    { back: false, left: true, right: true },
    { back: true, left: true, right: true },
  ])('is a join when it is fed from more than one side %j', (inputs) => {
    expect(beltShape(inputs)).toBe('join');
  });
});
