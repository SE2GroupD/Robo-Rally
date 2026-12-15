import { useState } from 'react';
import type { JoinedRoom } from '../../../api/roomApi';
import { mapSummary } from '../../../data/mapSummary';
import { useMapCatalog } from '../../../hooks/useMapCatalog';
import { StartTileMarkers, StartTileSelection } from './StartTileSelection';
import { MapCarusel } from './MapCarusel';
import { Button } from '../../../../../foundation/components/button/Button';
import { LobbyPanel } from '../lobby/LobbyPanel';

interface MapSelectionProps {
  room: JoinedRoom;
  error: string;
  onMap: (mapId: string) => void;
  onStart: (position: { x: number; y: number } | null) => void;
}

export function MapSelection({ room, error, onMap, onStart }: MapSelectionProps) {
  const catalog = useMapCatalog(room.gameId, room.mapId);
  const [highlighted, setHighlighted] = useState<number | null>(null);
  const locked = room.status !== 'WAITING';
  const layout = catalog.maps.find((map) => map.mapId === room.mapId);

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
          ? 'Choose the map. Changing maps clears everyone’s start selection.'
          : 'The host chooses the map.'
      }
    >
      {/* Remounts for each map so the new name fades in. */}
      <div key={layout.mapId} className="lobby-fade-in text-center">
        <p className="m-0 font-mono text-3xl font-black uppercase tracking-[0.15em] text-hazard drop-shadow-[0_0_10px_rgba(246,201,69,0.4)] sm:text-4xl">
          {layout.name}
        </p>
        <p className="mb-0 mt-1 text-sm text-text-muted">{mapSummary(layout)}</p>
      </div>
      <MapCarusel
        maps={catalog.maps}
        selectedId={room.mapId!}
        disabled={locked || room.playerId !== room.hostPlayerId}
        onSelect={onMap}
      >
        <StartTileMarkers
          layout={layout}
          room={room}
          disabled={locked}
          onSelect={onStart}
          highlighted={highlighted}
          onHighlight={setHighlighted}
        />
      </MapCarusel>

      <StartTileSelection
        layout={layout}
        room={room}
        disabled={locked}
        onSelect={onStart}
        highlighted={highlighted}
        onHighlight={setHighlighted}
      />

      {error && (
        <p role="alert" className="m-0 text-hazard">
          {error}
        </p>
      )}
    </LobbyPanel>
  );
}
