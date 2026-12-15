export interface ReplayPoint {
  x: number;
  y: number;
}

export interface ReplayMotionTarget extends ReplayPoint {
  playerId: string;
}

export interface ReplayMotionPath<T extends ReplayMotionTarget> {
  target: T;
  start: ReplayPoint;
  tiles: ReplayPoint[];
  delayFrames: number;
  synchronizePushes: boolean;
}

// Tiles a robot passes through going from `from` to `to`. Replay snapshots only
// contain straight movements within one activation phase.
export function tilesBetween(from: ReplayPoint, to: ReplayPoint): ReplayPoint[] {
  const tiles: ReplayPoint[] = [];
  let { x, y } = from;
  const dx = Math.sign(to.x - x);
  const dy = Math.sign(to.y - y);
  while (x !== to.x || y !== to.y) {
    if (x !== to.x) x += dx;
    else y += dy;
    tiles.push({ x, y });
  }
  return tiles;
}

/**
 * Aligns only paths that form a push chain. A phase snapshot contains final
 * positions, not per-tile timestamps. Without alignment, a one-tile pushed
 * robot starts at frame zero even when its pusher first has to cross an empty
 * tile. Connected paths are right-aligned so every contact step happens in the
 * same frame; unrelated robots retain their original timing.
 */
export function synchronizePushMotion<T extends ReplayMotionTarget>(
  input: readonly Omit<ReplayMotionPath<T>, 'delayFrames'>[],
): ReplayMotionPath<T>[] {
  const paths = input.map((path) => ({ ...path, delayFrames: 0 }));
  const byPlayer = new Map(paths.map((path) => [path.target.playerId, path]));
  const occupantAtStart = new Map(paths.map((path) => [`${path.start.x},${path.start.y}`, path.target.playerId]));
  const parent = new Map(paths.map((path) => [path.target.playerId, path.target.playerId]));

  const find = (playerId: string): string => {
    const current = parent.get(playerId) ?? playerId;
    if (current === playerId) return current;
    const root = find(current);
    parent.set(playerId, root);
    return root;
  };
  const connect = (first: string, second: string) => {
    const firstRoot = find(first);
    const secondRoot = find(second);
    if (firstRoot !== secondRoot) parent.set(secondRoot, firstRoot);
  };
  const travel = (path: ReplayMotionPath<T>) => ({
    x: Math.sign(path.target.x - path.start.x),
    y: Math.sign(path.target.y - path.start.y),
  });

  for (const path of paths) {
    if (!path.synchronizePushes || !path.tiles.length) continue;
    const direction = travel(path);
    for (const tile of path.tiles) {
      const occupantId = occupantAtStart.get(`${tile.x},${tile.y}`);
      if (!occupantId || occupantId === path.target.playerId) continue;
      const occupant = byPlayer.get(occupantId);
      if (!occupant?.synchronizePushes || !occupant.tiles.length) continue;
      const occupantDirection = travel(occupant);
      if (direction.x === occupantDirection.x && direction.y === occupantDirection.y) {
        connect(path.target.playerId, occupantId);
      }
    }
  }

  const groups = new Map<string, ReplayMotionPath<T>[]>();
  for (const path of paths) {
    const root = find(path.target.playerId);
    const group = groups.get(root) ?? [];
    group.push(path);
    groups.set(root, group);
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const frames = Math.max(...group.map((path) => path.tiles.length));
    for (const path of group) path.delayFrames = frames - path.tiles.length;
  }
  return paths;
}

export function motionFrameCount(paths: readonly ReplayMotionPath<ReplayMotionTarget>[]): number {
  return Math.max(1, ...paths.map((path) => path.delayFrames + path.tiles.length));
}

export function positionAtMotionFrame(path: ReplayMotionPath<ReplayMotionTarget>, frame: number): ReplayPoint {
  const pathFrame = frame - path.delayFrames;
  if (pathFrame < 0) return path.start;
  return path.tiles[Math.min(pathFrame, path.tiles.length - 1)] ?? path.start;
}
