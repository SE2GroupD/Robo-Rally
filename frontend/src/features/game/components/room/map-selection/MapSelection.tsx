import type { JoinedRoom } from '../../../api/roomApi';
import { useMapCatalog } from '../../../hooks/useMapCatalog';
import { StartTileMarkers, StartTileSelection } from './StartTileSelection';
import { MapCarusel } from './MapCarusel';
import { Button } from '../../../../../foundation/components/button/Button';
import { LobbyPanel } from '../lobby/LobbyPanel';

interface MapSelectionProps {
  room: JoinedRoom;
  error: string;
  onMap: (id: string) => void;
  onStart: (position: { x: number; y: number } | null) => void;
}

export function MapSelection({ room, error, onMap, onStart }: MapSelectionProps) {
  const catalog = useMapCatalog();
  const locked = room.status !== 'WAITING';
  const layout = catalog.maps.find((map) => map.id === room.mapId);

  if (catalog.loading) return <output>Loading maps…</output>;

  if (catalog.error || !layout) {
    return (
      <LobbyPanel>
        <p role="alert">{catalog.error || 'The selected map is unavailable.'}</p>
        <Button onClick={catalog.retry} variant="secondary">
          Retry maps
        </Button>
      </LobbyPanel>
    );
  }

  return (
    <LobbyPanel
      aria-label="Map and start selection"
      className="space-y-5"
      title="Race map"
      hint={
        room.playerId === room.hostPlayerId
          ? 'Choose the course. Changing maps clears everyone’s start selection.'
          : 'The host chooses the course.'
      }
    >
      <MapCarusel
        maps={catalog.maps}
        selectedId={room.mapId!}
        disabled={locked || room.playerId !== room.hostPlayerId}
        onSelect={onMap}
      >
        <StartTileMarkers layout={layout} room={room} disabled={locked} onSelect={onStart} />
      </MapCarusel>

      <StartTileSelection layout={layout} room={room} disabled={locked} onSelect={onStart} />

      {error && (
        <p role="alert" className="m-0 text-hazard">
          {error}
        </p>
      )}
    </LobbyPanel>
  );
}
