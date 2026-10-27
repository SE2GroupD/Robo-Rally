import type { MapLayoutData } from '../types/MapLayout';

const count = (amount: number, word: string) => `${amount} ${word}${amount === 1 ? '' : 's'}`;

/** A one-line description of a race map from what is on its boards. */
export function mapSummary(layout: MapLayoutData) {
  const tiles = layout.boards.flatMap((board) => board.tiles);
  const gameBoards = layout.boards.filter((board) => board.kind === 'game').length;
  const checkpoints = tiles.filter((tile) => tile.checkpointNumber).length;
  const startTiles = tiles.filter((tile) => tile.isSpawnPoint).length;
  return [count(gameBoards, 'game board'), count(checkpoints, 'checkpoint'), count(startTiles, 'start tile')].join(' · ');
}
