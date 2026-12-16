// A small copy of the backend's movement rules (MovementResolver), used only to pick a
// winning program from the dealt hand. It ignores other robots, so the test re-plans
// every round from the real server state instead of trusting its own prediction.

type Direction = "NORTH" | "EAST" | "SOUTH" | "WEST";

interface Tile {
  x: number;
  y: number;
  walls?: Partial<Record<"north" | "east" | "south" | "west", boolean>> | null;
  conveyor?: {
    direction: Direction;
    isExpress?: boolean;
    express?: boolean;
  } | null;
  gear?: string | null;
  pushPanel?: { direction: Direction; activeRegisters: number[] } | null;
  checkpointNumber?: number | null;
}

export interface BoardState {
  width: number;
  height: number;
  tiles: Tile[];
  round: number;
  robots: { playerId: string; x: number; y: number; direction: Direction }[];
  checkpointProgress: { playerId: string; nextCheckpoint: number }[];
  totalCheckpoints: number;
  winner: { playerId: string } | null;
}

interface RobotState {
  x: number;
  y: number;
  direction: Direction;
  next: number;
}

const ORDER: Direction[] = ["NORTH", "EAST", "SOUTH", "WEST"];
const STEP: Record<Direction, [number, number]> = {
  NORTH: [0, -1],
  EAST: [1, 0],
  SOUTH: [0, 1],
  WEST: [-1, 0],
};
const turn = (direction: Direction, quarterTurns: number) =>
  ORDER[(ORDER.indexOf(direction) + quarterTurns + 4) % 4];

class Board {
  private readonly tiles = new Map<string, Tile>();

  constructor(readonly state: BoardState) {
    if (!Number.isInteger(state.width) || state.width <= 0 || !Number.isInteger(state.height) || state.height <= 0) {
      throw new Error("Cannot plan a program without valid board dimensions");
    }
    state.tiles.forEach((tile) => this.tiles.set(`${tile.x},${tile.y}`, tile));
  }

  tile(x: number, y: number) {
    return this.tiles.get(`${x},${y}`);
  }

  private wall(x: number, y: number, direction: Direction) {
    return Boolean(
      this.tile(x, y)?.walls?.[direction.toLowerCase() as "north"],
    );
  }

  canMove(x: number, y: number, direction: Direction) {
    const [dx, dy] = STEP[direction];
    const tx = x + dx;
    const ty = y + dy;
    if (tx < 0 || ty < 0 || tx >= this.state.width || ty >= this.state.height)
      return false;
    return (
      !this.wall(x, y, direction) && !this.wall(tx, ty, turn(direction, 2))
    );
  }

  checkpoint(number: number) {
    return this.state.tiles.find((tile) => tile.checkpointNumber === number);
  }

  /** Walking distance to a tile, respecting walls and edges (belts ignored). */
  distancesTo(target: { x: number; y: number }) {
    const distance = new Map<string, number>([[`${target.x},${target.y}`, 0]]);
    const queue = [target];
    while (queue.length) {
      const { x, y } = queue.shift()!;
      for (const direction of ORDER) {
        const [dx, dy] = STEP[direction];
        const nx = x + dx;
        const ny = y + dy;
        // Reverse edge: can a robot at (nx, ny) step back onto (x, y)?
        if (
          !distance.has(`${nx},${ny}`) &&
          this.canMove(x, y, direction) &&
          this.canMove(nx, ny, turn(direction, 2))
        ) {
          distance.set(`${nx},${ny}`, distance.get(`${x},${y}`)! + 1);
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return distance;
  }
}

function move(
  board: Board,
  robot: RobotState,
  direction: Direction,
  spaces: number,
) {
  for (
    let i = 0;
    i < spaces && board.canMove(robot.x, robot.y, direction);
    i++
  ) {
    robot.x += STEP[direction][0];
    robot.y += STEP[direction][1];
  }
}

function belts(board: Board, robot: RobotState, expressOnly: boolean) {
  const belt = board.tile(robot.x, robot.y)?.conveyor;
  if (
    !belt ||
    (expressOnly && !(belt.isExpress ?? belt.express)) ||
    !board.canMove(robot.x, robot.y, belt.direction)
  )
    return;
  move(board, robot, belt.direction, 1);
  const landed = board.tile(robot.x, robot.y)?.conveyor;
  if (landed?.direction === turn(belt.direction, 1))
    robot.direction = turn(robot.direction, 1);
  else if (landed?.direction === turn(belt.direction, -1))
    robot.direction = turn(robot.direction, -1);
}

/** Runs five registers for one robot; returns where it ends and its next checkpoint. */
function simulate(
  board: Board,
  start: RobotState,
  program: string[],
): RobotState {
  const robot = { ...start };
  let last: string | undefined;
  program.forEach((card, index) => {
    const effective = card === "AGAIN" ? last : card;
    if (effective) {
      if (effective === "MOVE_1") move(board, robot, robot.direction, 1);
      if (effective === "MOVE_2") move(board, robot, robot.direction, 2);
      if (effective === "MOVE_3") move(board, robot, robot.direction, 3);
      if (effective === "BACK_UP")
        move(board, robot, turn(robot.direction, 2), 1);
      if (effective === "TURN_LEFT")
        robot.direction = turn(robot.direction, -1);
      if (effective === "TURN_RIGHT")
        robot.direction = turn(robot.direction, 1);
      if (effective === "U_TURN") robot.direction = turn(robot.direction, 2);
      last = effective;
    }
    belts(board, robot, true);
    belts(board, robot, false);
    const panel = board.tile(robot.x, robot.y)?.pushPanel;
    if (
      panel?.activeRegisters.includes(index + 1) &&
      board.canMove(robot.x, robot.y, panel.direction)
    ) {
      move(board, robot, panel.direction, 1);
    }
    const gear = board.tile(robot.x, robot.y)?.gear;
    if (gear)
      robot.direction = turn(robot.direction, gear === "CLOCKWISE" ? 1 : -1);
    if (board.tile(robot.x, robot.y)?.checkpointNumber === robot.next)
      robot.next++;
  });
  return robot;
}

/**
 * Picks the hand positions (0-8) of the five cards to play, trying every ordered
 * choice: most checkpoints reached first, then the shortest walk to the next one.
 */
export function planProgram(
  state: BoardState,
  playerId: string,
  hand: string[],
): number[] {
  const board = new Board(state);
  const robot = state.robots.find((r) => r.playerId === playerId)!;
  const next = state.checkpointProgress.find(
    (p) => p.playerId === playerId,
  )!.nextCheckpoint;
  const start: RobotState = {
    x: robot.x,
    y: robot.y,
    direction: robot.direction,
    next,
  };
  const distanceCache = new Map<number, Map<string, number>>();
  const distanceTo = (end: RobotState) => {
    const target = board.checkpoint(end.next);
    if (!target) return 0;
    if (!distanceCache.has(end.next))
      distanceCache.set(end.next, board.distancesTo(target));
    return distanceCache.get(end.next)!.get(`${end.x},${end.y}`) ?? 1000;
  };

  let best: { score: number; picks: number[] } | null = null;
  const choose = (picks: number[]) => {
    if (picks.length === 5) {
      const end = simulate(
        board,
        start,
        picks.map((index) => hand[index]),
      );
      const score = (end.next - next) * 10_000 - distanceTo(end);
      if (!best || score > best.score) best = { score, picks: [...picks] };
      return;
    }
    for (let index = 0; index < hand.length; index++) {
      // Weasel and Sandbox Routine stop the round for a choice, which the planned runs don't answer.
      // Again cannot be programmed in the first register.
      if (
        !picks.includes(index) &&
        !hand[index].endsWith("_ROUTINE") &&
        !(picks.length === 0 && hand[index] === "AGAIN")
      )
        choose([...picks, index]);
    }
  };
  choose([]);
  return best!.picks;
}
