import { Button } from '../../../../../foundation/components/button/Button';
import type { JoinedRoom } from '../../../api/roomApi';
import { mapBounds, rotateTiles, TILE_GAP, TILE_PITCH, TILE_SIZE } from '../../../data/boardGeometry';
import type { MapLayoutData } from '../../../types/MapLayout';
import { cn } from '../../../../../utils/cn';
import { LobbyHeading } from '../lobby/LobbyPanel';
import { tileClasses } from '../lobby/tileClasses';

interface StartTileSelectionProps {
  layout: MapLayoutData;
  room: JoinedRoom;
  disabled: boolean;
  onSelect: (position: { x: number; y: number } | null) => void;
  /** The start tile number being pointed at, lit up on the map and in the list. */
  highlighted?: number | null;
  onHighlight?: (number: number | null) => void;
}

/** Both controls use the same spawn order, coordinates and reservation labels. */
function getStartTiles(layout: MapLayoutData, room: JoinedRoom) {
  const positions = layout.boards.flatMap((board) =>
    rotateTiles(board.tiles, board.kind, board.rotation)
      .filter((tile) => tile.isSpawnPoint)
      .map((tile) => ({ x: board.x + tile.x, y: board.y + tile.y })),
  );

  return positions.map((position, index) => {
    const owner = room.players.find((player) => player.startPosition?.x === position.x && player.startPosition?.y === position.y);
    const mine = owner?.playerId === room.playerId;

    return {
      position,
      number: index + 1,
      mine,
      occupied: !!owner,
      label: `Start ${index + 1} · ${owner ? (mine ? 'You' : owner.playerName) : 'Available'}`,
    };
  });
}

/** Clickable spawn markers positioned over the selected map preview. */
export function StartTileMarkers({ layout, room, disabled, onSelect, highlighted = null, onHighlight }: StartTileSelectionProps) {
  const bounds = mapBounds(layout.boards);
  const width = bounds.width * TILE_PITCH - TILE_GAP;
  const height = bounds.height * TILE_PITCH - TILE_GAP;
  const locked = disabled || room.status !== 'WAITING';

  return getStartTiles(layout, room).map(({ position, number, mine, occupied, label }) => (
    <button
      key={`${position.x}-${position.y}`}
      type="button"
      aria-label={label}
      aria-pressed={mine}
      disabled={locked || (occupied && !mine)}
      onClick={() => onSelect(position)}
      onMouseEnter={() => onHighlight?.(number)}
      onMouseLeave={() => onHighlight?.(null)}
      className={cn(
        'absolute flex items-center justify-center border-2 text-xs font-bold transition-[transform,box-shadow] duration-200 focus-visible:z-40 focus-visible:outline-2 focus-visible:outline-white',
        mine
          ? 'border-hazard bg-hazard/30 text-black'
          : occupied
            ? 'border-metal bg-slate-800/70 text-white'
            : 'border-metal-light bg-transparent text-black',
        highlighted === number && 'start-tile-lit z-30 scale-125 border-hazard',
      )}
      style={{
        fontSize: 'clamp(6px, 1.5vw, 12px)',
        left: `${(((position.x - bounds.x) * TILE_PITCH) / width) * 100}%`,
        top: `${(((position.y - bounds.y) * TILE_PITCH) / height) * 100}%`,
        width: `${(TILE_SIZE / width) * 100}%`,
        height: `${(TILE_SIZE / height) * 100}%`,
      }}
    >
      {number}
    </button>
  ));
}

/** Start-tile buttons and the choice to automatically pick an available tile. */
export function StartTileSelection({
  layout,
  room,
  disabled,
  onSelect,
  highlighted = null,
  onHighlight,
}: StartTileSelectionProps) {
  const startTiles = getStartTiles(layout, room);
  const firstAvailableTile = startTiles.find((t) => !t.occupied)?.position;
  const locked = disabled || room.status !== 'WAITING';

  return (
    <>
      <LobbyHeading as="h3">Choose your start tile</LobbyHeading>
      <div className="mt-4 space-y-3">
        <div className="grid auto-cols-[minmax(9rem,1fr)] grid-flow-col gap-2 overflow-x-auto pb-1">
          {startTiles.map(({ position, number, mine, occupied, label }) => (
            <button
              key={`${position.x}-${position.y}`}
              type="button"
              aria-pressed={mine}
              disabled={locked || (occupied && !mine)}
              onClick={() => onSelect(position)}
              onMouseEnter={() => onHighlight?.(number)}
              onMouseLeave={() => onHighlight?.(null)}
              onFocus={() => onHighlight?.(number)}
              onBlur={() => onHighlight?.(null)}
              className={cn(
                'min-h-14 px-3 py-2 text-center text-sm font-bold break-words',
                tileClasses(mine),
                highlighted === number && !mine && 'bg-white/[0.1] ring-hazard/60',
              )}
            >
              {label}
            </button>
          ))}
        </div>
        <Button
          variant="secondary"
          disabled={locked || !firstAvailableTile}
          onClick={() => firstAvailableTile && onSelect(firstAvailableTile)}
          className="w-full"
        >
          Assign me a free tile automatically
        </Button>
        <p className="m-0 text-sm text-text-muted">Picks an available start tile for you automatically.</p>
      </div>
    </>
  );
}
