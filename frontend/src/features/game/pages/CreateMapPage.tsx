import { useEffect, useRef, useState } from 'react';
import roboRallyImage from '../../../assets/hero.png';
import { Button } from '../../../foundation/components/button/Button';
import { MenuScreen } from '../../../shared/components/menu-screen/MenuScreen';
import {
  deleteCustomMap,
  downloadCustomMap,
  downloadCustomMapTemplate,
  fetchCustomMaps,
  uploadCustomMap,
} from '../api/customMapApi';
import { MapPreview } from '../components/room/map-selection/MapCarusel';
import type { MapLayoutData } from '../types/MapLayout';

export function CreateMapPage({ onBack }: { onBack: () => void }) {
  const [maps, setMaps] = useState<MapLayoutData[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCustomMaps(controller.signal)
      .then((loaded) => {
        if (!controller.signal.aborted) {
          setMaps(loaded);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setError(cause instanceof Error ? cause.message : 'Could not load your maps.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, []);

  async function upload(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const saved = await uploadCustomMap(file);
      setMaps((current) => [...current, saved]);
      if (input.current) input.current.value = '';
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not upload this map.');
    } finally {
      setBusy(false);
    }
  }

  async function remove(map: MapLayoutData) {
    setBusy(true);
    setError('');
    try {
      await deleteCustomMap(map.mapId);
      setMaps((current) => current.filter((item) => item.mapId !== map.mapId));
      setPendingDelete(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this map.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <MenuScreen img={roboRallyImage} subtitle="Personal map library" title="Create Map" panelClassName="w-full max-w-5xl">
      <div className="space-y-5">
        <section className="rounded border border-metal-dark bg-black/25 p-4" aria-labelledby="map-template-title">
          <h2 id="map-template-title" className="m-0 text-xl font-bold text-text-light">
            Custom map template
          </h2>
          <p className="mb-3 mt-2 text-sm text-text-muted">Download the template, edit the JSON, then upload your map.</p>
          <ul className="mb-4 mt-0 max-w-3xl list-disc space-y-1 pl-5 text-sm text-text-muted">
            <li>Exactly one 3×10 start board.</li>
            <li>At least one 10×10 game board.</li>
            <li>Up to 10 connected boards, with no overlaps.</li>
            <li>One priority antenna, at least two starting spawn points on the start board, and checkpoints numbered from 1.</li>
          </ul>
          <Button
            size="small"
            variant="secondary"
            onClick={() => void downloadCustomMapTemplate().catch((cause: Error) => setError(cause.message))}
          >
            Download Custom Map Template
          </Button>
        </section>

        <section aria-labelledby="upload-map-title">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="upload-map-title" className="m-0 text-xl font-bold text-text-light">
                Your maps
              </h2>
              <p className="mb-0 mt-1 text-sm text-text-muted">{maps.length} / 5 maps saved</p>
            </div>
            <label
              className={`cursor-pointer rounded border-2 border-metal-light px-4 py-3 font-bold text-metal-light focus-within:outline-2 focus-within:outline-hazard ${busy || maps.length >= 5 ? 'pointer-events-none opacity-50' : 'hover:bg-metal-ghost'}`}
            >
              Upload JSON file
              <input
                ref={input}
                className="sr-only"
                type="file"
                accept="application/json,.json"
                disabled={busy || maps.length >= 5}
                onChange={(event) => void upload(event.target.files?.[0])}
              />
            </label>
          </div>

          {loading ? (
            <output>Loading your maps…</output>
          ) : maps.length === 0 ? (
            <p className="rounded border border-dashed border-metal-dark p-5 text-center text-text-muted">
              No custom maps yet. Download the template, edit it, and upload your first map.
            </p>
          ) : (
            <ul className="mt-4 grid list-none grid-cols-1 gap-4 p-0 md:grid-cols-2">
              {maps.map((map) => (
                <li key={map.mapId} className="min-w-0 rounded border border-metal-dark bg-black/25 p-3">
                  <h3 className="m-0 truncate text-lg font-bold" title={map.name}>
                    {map.name}
                  </h3>
                  <div className="mx-auto my-3 max-h-72 max-w-md overflow-hidden bg-slate-950 p-2">
                    <MapPreview layout={map} />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      size="small"
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void downloadCustomMap(map.mapId).catch((cause: Error) => setError(cause.message))}
                    >
                      Save JSON file
                    </Button>
                    <Button size="small" variant="secondary" disabled={busy} onClick={() => setPendingDelete(map.mapId)}>
                      Delete map
                    </Button>
                  </div>
                  {pendingDelete === map.mapId && (
                    <fieldset className="mt-3 border-0 border-t border-metal-dark p-0 pt-3" aria-label={`Delete ${map.name}`}>
                      <p className="mt-0 text-sm">Delete this map permanently?</p>
                      <div className="flex gap-2">
                        <Button size="small" disabled={busy} onClick={() => void remove(map)}>
                          Confirm delete
                        </Button>
                        <Button size="small" variant="secondary" disabled={busy} onClick={() => setPendingDelete(null)}>
                          Cancel
                        </Button>
                      </div>
                    </fieldset>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {error && (
          <p role="alert" className="m-0 text-hazard">
            {error}
          </p>
        )}
        <Button variant="secondary" onClick={onBack}>
          Back to Main Menu
        </Button>
      </div>
    </MenuScreen>
  );
}
