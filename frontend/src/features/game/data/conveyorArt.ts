import type { BeltInputs } from './conveyorBelts';

/**
 * The artwork of a belt tile that is not a plain straight piece, drawn on a 100 x 100 square with the belt
 * pointing up. The flat board draws it as SVG and the 3D board paints it on a canvas, from the same shapes.
 */
export interface ArtRect {
  kind: 'rect';
  x: number;
  y: number;
  width: number;
  height: number;
  fill: string;
  radius?: number;
  stroke?: string;
}

export interface ArtLine {
  kind: 'line';
  points: [number, number][];
  stroke: string;
  width: number;
}

/** A filled shape with an outline, such as the bold arrows of the flat board. */
export interface ArtPolygon {
  kind: 'polygon';
  points: [number, number][];
  fill: string;
  stroke: string;
  width: number;
}

export type ArtShape = ArtRect | ArtLine | ArtPolygon;

type Rect = Pick<ArtRect, 'x' | 'y' | 'width' | 'height'>;

/** Colours of the belt surface and its arrows; the rails take their colour from the speed. */
export function beltColors(express: boolean) {
  return {
    surface: '#1b2026',
    rib: '#232a32',
    arrow: express ? '#5fd3ff' : '#f6c945',
    arrowFill: express ? '#2f6f8f' : '#7a6416',
    rail: express ? '#2f8fd8' : '#c99a1e',
    railEdge: express ? '#1d5f94' : '#8a6a10',
    plate: '#3a424b',
  };
}

/** How wide the belt is, out of 100: the flat board's belts are slimmer than the 3D board's. */
export const FLAT_BAND = 56;
export const SOLID_BAND = 74;

/** A belt always leaves at the top; with nothing feeding it, it comes straight from the bottom. */
export function beltArms(inputs: BeltInputs) {
  const sides = inputs.left || inputs.right;
  return { ...inputs, back: inputs.back || !sides };
}

/** The strips of belt surface: the exit, the middle, and one arm for every side that feeds the tile. */
function surfaces(inputs: BeltInputs, band: number): Rect[] {
  const low = (100 - band) / 2;
  const { back, left, right } = beltArms(inputs);
  const arms: Rect[] = [
    { x: low, y: 0, width: band, height: 50 },
    { x: low, y: low, width: band, height: band },
  ];
  if (back) arms.push({ x: low, y: 50, width: band, height: 50 });
  if (left) arms.push({ x: 0, y: low, width: 50, height: band });
  if (right) arms.push({ x: 50, y: low, width: 50, height: band });
  return arms;
}

const inside = (rect: Rect, x: number, y: number) =>
  x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;

/** An arrow head, as big as the ones on the straight 3D belts, centred on a point, `turns` quarter turns clockwise from up. */
function chevron(cx: number, cy: number, turns: number, color: string): ArtLine {
  const points = (
    [
      [-23, 8],
      [0, -8],
      [23, 8],
    ] as const
  ).map(([dx, dy]): [number, number] => {
    let x: number = dx;
    let y: number = dy;
    for (let turn = 0; turn < turns; turn++) [x, y] = [-y, x];
    return [cx + x, cy + y];
  });
  return { kind: 'line', points, stroke: color, width: 9 };
}

/** How the arrows are drawn: none (the 3D board moves them as separate pieces) or bold like the straight belts of the flat board. */
export type ArrowStyle = 'none' | 'bold';

/** One arrow head pointing up from the middle of its square, which the 3D board slides along the belt. */
export function beltArrow(express: boolean): ArtShape[] {
  return [chevron(50, 50, 0, beltColors(express).arrow)];
}

/** A bold arrow centred on a point, pointing the way `turns` quarter turns clockwise from up. */
function boldArrow(cx: number, cy: number, turns: number, express: boolean): ArtPolygon {
  const colors = beltColors(express);
  const points = (
    [
      [0, -15],
      [15, 1],
      [7, 1],
      [7, 15],
      [-7, 15],
      [-7, 1],
      [-15, 1],
    ] as const
  ).map(([dx, dy]): [number, number] => {
    let x: number = dx;
    let y: number = dy;
    for (let turn = 0; turn < turns; turn++) [x, y] = [-y, x];
    return [cx + x, cy + y];
  });
  return { kind: 'polygon', points, fill: colors.arrowFill, stroke: colors.arrow, width: 2.5 };
}

/** The belt surface with its ribs and the arrows that show the way the belt runs. */
export function beltBand(inputs: BeltInputs, express: boolean, band: number, arrows: ArrowStyle = 'none'): ArtShape[] {
  const colors = beltColors(express);
  const low = (100 - band) / 2;
  const high = 100 - low;
  const { back, left, right } = beltArms(inputs);
  const shapes: ArtShape[] = surfaces(inputs, band).map((rect) => ({ kind: 'rect', ...rect, fill: colors.surface }));

  // Ribs run across each arm; a side arm is ribbed only beyond the width of the arms it meets.
  for (let at = 3; at < 100; at += 8) {
    if (at < 50 || back) shapes.push({ kind: 'rect', x: low, y: at, width: band, height: 2.5, fill: colors.rib });
    if (left && at + 2.5 <= low) shapes.push({ kind: 'rect', x: at, y: low, width: 2.5, height: band, fill: colors.rib });
    if (right && at >= high) shapes.push({ kind: 'rect', x: at, y: low, width: 2.5, height: band, fill: colors.rib });
  }

  if (arrows === 'bold') {
    // One bold arrow in the middle of each arm.
    shapes.push(boldArrow(50, 25, 0, express));
    if (back) shapes.push(boldArrow(50, 75, 0, express));
    if (left) shapes.push(boldArrow(25, 50, 1, express));
    if (right) shapes.push(boldArrow(75, 50, 3, express));
    return shapes;
  }

  return shapes;
}

/** The raised rails along the edges where no belt comes in or goes out, and at the corners beside an opening. */
export function beltRails(inputs: BeltInputs, band: number): Rect[] {
  const low = (100 - band) / 2;
  const high = 100 - low;
  const { back, left, right } = beltArms(inputs);
  const rails: Rect[] = [];
  const side = (open: boolean, x: number) => {
    if (!open) rails.push({ x, y: 0, width: low, height: 100 });
    else rails.push({ x, y: 0, width: low, height: low }, { x, y: high, width: low, height: low });
  };
  side(left, 0);
  side(right, high);
  if (!back) rails.push({ x: low, y: high, width: band, height: low });
  return rails;
}

/** Rails as rows of little cells, for the flat board. */
export function beltRailCells(inputs: BeltInputs, express: boolean, band: number): ArtRect[] {
  const colors = beltColors(express);
  const low = (100 - band) / 2;
  const open = surfaces(inputs, band);
  const cells: ArtRect[] = [];
  const add = (cx: number, cy: number, width: number, height: number) => {
    if (open.some((rect) => inside(rect, cx, cy))) return;
    cells.push({
      kind: 'rect',
      x: cx - width / 2,
      y: cy - height / 2,
      width,
      height,
      radius: 3,
      fill: colors.rail,
      stroke: colors.railEdge,
    });
  };
  const rows = 9;
  for (let row = 0; row < rows; row++) {
    const along = ((row + 0.5) * 100) / rows;
    add(low / 2, along, low - 3, 8);
    add(100 - low / 2, along, low - 3, 8);
  }
  const columns = Math.max(1, Math.round((band * rows) / 100));
  for (let column = 0; column < columns; column++) {
    const along = low + ((column + 0.5) * band) / columns;
    add(along, low / 2, 8, low - 3);
    add(along, 100 - low / 2, 8, low - 3);
  }
  return cells;
}

export type BeltArm = 'back' | 'left' | 'right';

/** How wide the bend is that an arrow rounds in the corner of a belt, out of 100: wide enough that arrows do not crowd. */
const BEND = 35;
const BEND_LENGTH = (Math.PI / 2) * BEND;
/** The straight stretch before the bend, and after it up to the edge of the tile. */
const RUN = 50 - BEND;

/** Where an arrow is on its way along a belt: a point of the 100 x 100 artwork square and the way it points. */
export interface BeltArrowSpot {
  x: number;
  y: number;
  /** Turn about the vertical axis; 0 points up (north), a quarter turn either way points along a side arm. */
  yaw: number;
}

/**
 * The way an arrow travels from the edge of the tile where a belt feeds it to the exit at the top. From behind it
 * runs straight; from a side it runs in, rounds the corner in a smooth bend and runs out. Only one of the belts
 * feeding a tile draws the last stretch, the exit they share.
 */
export function beltArrowPath(arm: BeltArm, withExit: boolean) {
  const length = arm === 'back' ? 100 : RUN + BEND_LENGTH + (withExit ? RUN : 0);
  const at = (along: number): BeltArrowSpot => {
    if (arm === 'back') return { x: 50, y: 100 - along, yaw: 0 };
    const side = arm === 'left' ? 1 : -1;
    const mirror = (x: number) => 50 - side * (50 - x);
    if (along <= RUN) return { x: mirror(along), y: 50, yaw: -side * (Math.PI / 2) };
    if (along <= RUN + BEND_LENGTH) {
      const angle = (along - RUN) / BEND;
      return {
        x: mirror(RUN + BEND * Math.sin(angle)),
        y: RUN + BEND * Math.cos(angle),
        yaw: -side * (Math.PI / 2 - angle),
      };
    }
    return { x: 50, y: RUN - (along - RUN - BEND_LENGTH), yaw: 0 };
  };
  return { length, at };
}

const number = (value: number) => String(Number(value.toFixed(2)));
const pointList = (points: readonly [number, number][]) => points.map(([x, y]) => `${number(x)},${number(y)}`).join(' ');

/** The shapes as SVG markup. */
export function artToSvg(shapes: readonly ArtShape[]): string {
  return shapes
    .map((shape) => {
      if (shape.kind === 'rect') {
        const radius = shape.radius ? ` rx="${number(shape.radius)}"` : '';
        const edge = shape.stroke ? ` stroke="${shape.stroke}" stroke-width="0.8"` : '';
        return `<rect x="${number(shape.x)}" y="${number(shape.y)}" width="${number(shape.width)}" height="${number(shape.height)}"${radius} fill="${shape.fill}"${edge}/>`;
      }
      if (shape.kind === 'polygon') {
        return `<polygon points="${pointList(shape.points)}" fill="${shape.fill}" stroke="${shape.stroke}" stroke-width="${number(shape.width)}" stroke-linejoin="round"/>`;
      }
      return `<polyline points="${pointList(shape.points)}" fill="none" stroke="${shape.stroke}" stroke-width="${number(shape.width)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    })
    .join('');
}

const flatImages = new Map<string, string>();

/** A belt tile for the flat board, as an image the browser can show: the steel plate, the rail cells and the belt. */
export function flatBeltImage(inputs: BeltInputs, express: boolean): string {
  // The same few pieces appear on many tiles and again on every render, so each is built once.
  const key = `${express}-${inputs.back}-${inputs.left}-${inputs.right}`;
  let image = flatImages.get(key);
  if (!image) {
    const plate = `<rect width="100" height="100" fill="${beltColors(express).plate}"/>`;
    const body =
      plate + artToSvg(beltRailCells(inputs, express, FLAT_BAND)) + artToSvg(beltBand(inputs, express, FLAT_BAND, 'bold'));
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">${body}</svg>`;
    image = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    flatImages.set(key, image);
  }
  return image;
}
