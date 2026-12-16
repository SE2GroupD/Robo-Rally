import {
  artToSvg,
  beltArms,
  beltArrow,
  beltArrowPath,
  beltBand,
  beltColors,
  beltRailCells,
  beltRails,
  flatBeltImage,
  FLAT_BAND,
  SOLID_BAND,
} from '../../features/game/data/conveyorArt';
import type { BeltInputs } from '../../features/game/data/conveyorBelts';

const fromLeft: BeltInputs = { back: false, left: true, right: false };
const fromRight: BeltInputs = { back: false, left: false, right: true };
const straight: BeltInputs = { back: false, left: false, right: false };

const arrows = (shapes: ReturnType<typeof beltBand>) => shapes.filter((shape) => shape.kind !== 'rect');
const surfaces = (shapes: ReturnType<typeof beltBand>) =>
  shapes.filter((shape) => shape.kind === 'rect' && shape.fill === beltColors(false).surface);

describe('the artwork of a belt that turns', () => {
  it('lays the belt from the side it is fed to the exit at the top, not down to the bottom', () => {
    const rects = surfaces(beltBand(fromLeft, false, FLAT_BAND));
    // The exit, the middle and the left arm.
    expect(rects).toHaveLength(3);
    expect(rects).toContainEqual(expect.objectContaining({ x: 0, y: 22, width: 50, height: 56 }));
    expect(rects.some((rect) => rect.kind === 'rect' && rect.y >= 50)).toBe(false);
  });

  it('mirrors for a belt fed from the right', () => {
    const rects = surfaces(beltBand(fromRight, false, FLAT_BAND));
    expect(rects).toContainEqual(expect.objectContaining({ x: 50, y: 22, width: 50, height: 56 }));
    expect(rects.some((rect) => rect.kind === 'rect' && rect.x === 0)).toBe(false);
  });

  it('leaves the arrows out of the surface, so the 3D board can slide them along the belt', () => {
    expect(arrows(beltBand(fromLeft, false, SOLID_BAND))).toHaveLength(0);
    expect(arrows(beltBand(fromLeft, true, SOLID_BAND))).toHaveLength(0);
  });

  it('has one arrow head pointing up, in the colour of the belt speed', () => {
    expect(beltArrow(false)).toEqual([
      {
        kind: 'line',
        points: [
          [27, 58],
          [50, 42],
          [73, 58],
        ],
        stroke: beltColors(false).arrow,
        width: 9,
      },
    ]);
    expect(beltArrow(true)[0]).toMatchObject({ stroke: beltColors(true).arrow });
  });

  it('tells the arms of a belt apart: with nothing feeding it, it comes from behind', () => {
    expect(beltArms(straight)).toEqual({ back: true, left: false, right: false });
    expect(beltArms(fromLeft)).toEqual({ back: false, left: true, right: false });
    expect(beltArms({ back: true, left: true, right: true })).toEqual({ back: true, left: true, right: true });
  });

  it('uses bold arrows on the flat board, like its straight belts', () => {
    const shapes = arrows(beltBand(fromLeft, true, FLAT_BAND, 'bold'));
    expect(shapes).toHaveLength(2);
    expect(shapes.every((shape) => shape.kind === 'polygon')).toBe(true);
  });

  it('colours express belts blue and regular belts yellow', () => {
    expect(beltColors(true).arrow).not.toBe(beltColors(false).arrow);
    expect(beltColors(true).rail).not.toBe(beltColors(false).rail);
  });

  it('still runs straight up when nothing is known to feed it', () => {
    expect(surfaces(beltBand(straight, false, FLAT_BAND))).toHaveLength(3);
  });
});

describe('the artwork of a belt that other belts join', () => {
  const fromBehindAndLeft: BeltInputs = { back: true, left: true, right: false };
  const fromBothSides: BeltInputs = { back: false, left: true, right: true };
  const fromEverywhere: BeltInputs = { back: true, left: true, right: true };

  it('lays an arm for every belt that feeds it', () => {
    // The exit, the middle, then one arm for each feeder.
    expect(surfaces(beltBand(fromBehindAndLeft, false, FLAT_BAND))).toHaveLength(4);
    expect(surfaces(beltBand(fromBothSides, false, FLAT_BAND))).toHaveLength(4);
    expect(surfaces(beltBand(fromEverywhere, false, FLAT_BAND))).toHaveLength(5);
  });

  it('puts rails only where no belt comes in or goes out', () => {
    // Fed from both sides: only the bottom has no opening, plus the corner blocks beside each side opening.
    const rails = beltRails(fromBothSides, SOLID_BAND);
    expect(rails).toContainEqual({ x: 13, y: 87, width: 74, height: 13 });
    expect(rails).toHaveLength(5);
    // Fed from everywhere, only the corner blocks are left.
    expect(beltRails(fromEverywhere, SOLID_BAND)).toHaveLength(4);
  });

  it('has no rail cells in the way of any belt', () => {
    const cells = beltRailCells(fromEverywhere, false, FLAT_BAND);
    const open = surfaces(beltBand(fromEverywhere, false, FLAT_BAND));
    for (const cell of cells) {
      const middle = { x: cell.x + cell.width / 2, y: cell.y + cell.height / 2 };
      const onBelt = open.some(
        (belt) =>
          belt.kind === 'rect' &&
          middle.x >= belt.x &&
          middle.x <= belt.x + belt.width &&
          middle.y >= belt.y &&
          middle.y <= belt.y + belt.height,
      );
      expect(onBelt).toBe(false);
    }
  });
});

describe('the rails of a belt that turns', () => {
  it('stand along the outside of the bend and in the corner inside it', () => {
    const rails = beltRails(fromLeft, SOLID_BAND);
    // Right side and bottom, then the two corner blocks beside the opening on the left.
    expect(rails).toContainEqual({ x: 87, y: 0, width: 13, height: 100 });
    expect(rails).toContainEqual({ x: 13, y: 87, width: 74, height: 13 });
    expect(rails).toContainEqual({ x: 0, y: 0, width: 13, height: 13 });
    expect(rails).toContainEqual({ x: 0, y: 87, width: 13, height: 13 });
    expect(rails).toHaveLength(4);
  });

  it('leave the belt itself clear', () => {
    const open = surfaces(beltBand(fromLeft, false, SOLID_BAND));
    for (const rail of beltRails(fromLeft, SOLID_BAND)) {
      for (const belt of open) {
        if (belt.kind !== 'rect') continue;
        const apart =
          rail.x + rail.width <= belt.x ||
          belt.x + belt.width <= rail.x ||
          rail.y + rail.height <= belt.y ||
          belt.y + belt.height <= rail.y;
        expect(apart).toBe(true);
      }
    }
  });

  it('are drawn as cells only where there is no belt', () => {
    const cells = beltRailCells(fromLeft, false, FLAT_BAND);
    expect(cells.length).toBeGreaterThan(10);
    // No cell has its middle on the belt: the left arm covers x < 50 between y 22 and 78.
    expect(
      cells.some((cell) => cell.x + cell.width / 2 < 50 && cell.y + cell.height / 2 > 22 && cell.y + cell.height / 2 < 78),
    ).toBe(false);
  });
});

describe('the flat board image of a belt that turns', () => {
  const decoded = (inputs: BeltInputs, express: boolean) => decodeURIComponent(flatBeltImage(inputs, express).split(',')[1]);

  it('is an SVG picture the browser can show', () => {
    expect(flatBeltImage(fromLeft, false)).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    const svg = decoded(fromLeft, false);
    expect(svg).toContain('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">');
    expect(svg).toContain('<polygon');
    expect(svg).toContain('<rect');
  });

  it('is drawn in the colours of the belt speed', () => {
    expect(decoded(fromLeft, false)).toContain(beltColors(false).rail);
    expect(decoded(fromLeft, true)).toContain(beltColors(true).rail);
    expect(decoded(fromLeft, true)).not.toContain(beltColors(false).rail);
  });

  it('builds each piece once and hands back the same image afterwards', () => {
    expect(flatBeltImage(fromLeft, true)).toBe(flatBeltImage({ ...fromLeft }, true));
    expect(flatBeltImage(fromLeft, true)).not.toBe(flatBeltImage(fromLeft, false));
  });

  it('differs for a belt fed from the left and one fed from the right', () => {
    expect(flatBeltImage(fromLeft, false)).not.toBe(flatBeltImage(fromRight, false));
  });

  it('writes every kind of shape', () => {
    const svg = artToSvg([
      { kind: 'rect', x: 1, y: 2, width: 3, height: 4, fill: '#111', radius: 2, stroke: '#222' },
      {
        kind: 'polygon',
        points: [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        fill: '#333',
        stroke: '#444',
        width: 2,
      },
      {
        kind: 'line',
        points: [
          [0, 0],
          [5, 5],
        ],
        stroke: '#555',
        width: 3,
      },
    ]);
    expect(svg).toContain('<rect x="1" y="2" width="3" height="4" rx="2" fill="#111" stroke="#222" stroke-width="0.8"/>');
    expect(svg).toContain('<polygon points="0,0 1,0 1,1" fill="#333" stroke="#444" stroke-width="2"');
    expect(svg).toContain('<polyline points="0,0 5,5" fill="none" stroke="#555" stroke-width="3"');
  });
});

describe('the way arrows travel along a belt piece', () => {
  const near = (a: { x: number; y: number }, x: number, y: number) => {
    expect(a.x).toBeCloseTo(x, 5);
    expect(a.y).toBeCloseTo(y, 5);
  };

  it('runs straight up the middle when fed from behind', () => {
    const path = beltArrowPath('back', true);
    expect(path.length).toBe(100);
    expect(path.at(0)).toEqual({ x: 50, y: 100, yaw: 0 });
    expect(path.at(100)).toEqual({ x: 50, y: 0, yaw: 0 });
  });

  it('comes in from the left edge, rounds the corner and leaves at the top', () => {
    const path = beltArrowPath('left', true);
    near(path.at(0), 0, 50);
    expect(path.at(0).yaw).toBeCloseTo(-Math.PI / 2);
    near(path.at(path.length), 50, 0);
    expect(path.at(path.length).yaw).toBeCloseTo(0);
  });

  it('is the mirror image when fed from the right', () => {
    const left = beltArrowPath('left', true);
    const right = beltArrowPath('right', true);
    expect(right.length).toBeCloseTo(left.length);
    for (const along of [0, 10, 30, 50, 70, left.length]) {
      expect(right.at(along).x).toBeCloseTo(100 - left.at(along).x, 5);
      expect(right.at(along).y).toBeCloseTo(left.at(along).y, 5);
      expect(right.at(along).yaw).toBeCloseTo(-left.at(along).yaw, 5);
    }
  });

  it('never jumps: neighbouring points of the path are close together and turn a little at a time', () => {
    for (const arm of ['left', 'right'] as const) {
      const path = beltArrowPath(arm, true);
      for (let along = 0; along < path.length; along += 1) {
        const from = path.at(along);
        const to = path.at(along + 1);
        expect(Math.hypot(to.x - from.x, to.y - from.y)).toBeLessThan(1.05);
        expect(Math.abs(to.yaw - from.yaw)).toBeLessThan(0.05);
      }
    }
  });

  it('leaves the exit to the first belt that feeds the tile', () => {
    expect(beltArrowPath('left', false).length).toBeLessThan(beltArrowPath('left', true).length);
    const end = beltArrowPath('right', false);
    // Without the exit it ends where the exit begins, still inside the tile.
    expect(end.at(end.length).y).toBeGreaterThan(0);
  });

  it('stays inside the belt, away from the rails', () => {
    for (const arm of ['left', 'right'] as const) {
      const path = beltArrowPath(arm, true);
      for (let along = 0; along <= path.length; along += 1) {
        const spot = path.at(along);
        expect(spot.x).toBeGreaterThanOrEqual(0);
        expect(spot.x).toBeLessThanOrEqual(100);
        expect(spot.y).toBeGreaterThanOrEqual(0);
        expect(spot.y).toBeLessThanOrEqual(100);
      }
    }
  });
});
