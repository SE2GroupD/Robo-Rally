import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MapCarusel } from '../../features/game/components/room/map-selection/MapCarusel';
import { MapSelection } from '../../features/game/components/room/map-selection/MapSelection';
import { defaultMapLayout } from '../fixtures/mapLayouts';
import { fetchMaps } from '../../features/game/api/gameApi';
import type { JoinedRoom } from '../../features/game/api/roomApi';

vi.mock('../../features/game/api/gameApi', () => ({ fetchMaps: vi.fn() }));

beforeEach(() => vi.mocked(fetchMaps).mockReset().mockResolvedValue([defaultMapLayout]));
afterEach(cleanup);

it('centres one map and hides navigation', () => {
  render(<MapCarusel maps={[defaultMapLayout]} selectedId="extra-crispy" disabled={false} onSelect={vi.fn()} />);
  expect(screen.getByText('Extra Crispy')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Next map' })).not.toBeInTheDocument();
});

it('supports arrows, keyboard, swipe and at most three previews', async () => {
  const maps = Array.from({ length: 5 }, (_, i) => ({ ...defaultMapLayout, mapId: String(i), name: `Map ${i}` }));
  const select = vi.fn();
  const { container, rerender } = render(<MapCarusel maps={maps} selectedId="2" disabled={false} onSelect={select} />);
  expect(container.querySelectorAll('foreignObject')).toHaveLength(3);
  await userEvent.click(screen.getByRole('button', { name: 'Next map' }));
  expect(select).toHaveBeenLastCalledWith('3');
  fireEvent.keyDown(screen.getByRole('region'), { key: 'ArrowLeft' });
  expect(select).toHaveBeenLastCalledWith('1');
  fireEvent.pointerDown(screen.getByRole('region'), { clientX: 200 });
  fireEvent.pointerUp(screen.getByRole('region'), { clientX: 100 });
  expect(select).toHaveBeenLastCalledWith('3');
  rerender(<MapCarusel maps={maps} selectedId="2" disabled onSelect={select} />);
  select.mockClear();
  fireEvent.keyDown(screen.getByRole('region'), { key: 'ArrowRight' });
  expect(select).not.toHaveBeenCalled();
});

it('shows reservations and submits only available or own start tiles', async () => {
  const room: JoinedRoom = {
    gameId: 'g',
    roomCode: 'ABC234',
    playerId: 'host',
    hostPlayerId: 'host',
    status: 'WAITING',
    mapId: 'extra-crispy',
    players: [
      { playerId: 'host', playerName: 'Host', avatarId: null },
      { playerId: 'guest', playerName: 'Guest', avatarId: null, startPosition: { x: 1, y: 1 } },
    ],
  };
  const onStart = vi.fn();
  render(<MapSelection room={room} error="" onMap={vi.fn()} onStart={onStart} />);
  expect(
    (await screen.findAllByRole('button', { name: 'Start 1 · Guest' })).every((button) => button.hasAttribute('disabled')),
  ).toBe(true);
  await userEvent.click(screen.getAllByRole('button', { name: 'Start 2 · Available' })[1]);
  expect(onStart).toHaveBeenLastCalledWith({ x: 0, y: 3 });
  await userEvent.click(screen.getByRole('button', { name: 'Pick a free tile' }));
  expect(onStart).toHaveBeenLastCalledWith({ x: 0, y: 3 });
});

it('loads the selected custom map for a guest with a stale room catalog', async () => {
  const customMap = { ...defaultMapLayout, mapId: 'custom:course', name: 'Custom Course' };
  const maps = vi.mocked(fetchMaps);
  maps.mockResolvedValueOnce([defaultMapLayout]).mockResolvedValueOnce([defaultMapLayout, customMap]);

  const room: JoinedRoom = {
    gameId: 'g',
    roomCode: 'ABC234',
    playerId: 'guest',
    hostPlayerId: 'host',
    status: 'WAITING',
    mapId: 'extra-crispy',
    players: [
      { playerId: 'host', playerName: 'Host', avatarId: null },
      { playerId: 'guest', playerName: 'Guest', avatarId: null },
    ],
  };
  const onStart = vi.fn();
  const selection = (mapId: string) => <MapSelection room={{ ...room, mapId }} error="" onMap={vi.fn()} onStart={onStart} />;
  const { rerender } = render(selection('extra-crispy'));
  await screen.findByText('Extra Crispy', { selector: 'p' });

  rerender(selection(customMap.mapId));
  expect(screen.getByText('Loading maps…')).toBeVisible();
  expect(await screen.findByText('Custom Course', { selector: 'p' })).toBeVisible();
  expect(maps).toHaveBeenLastCalledWith(expect.any(AbortSignal), room.gameId);
  await userEvent.click(screen.getByRole('button', { name: 'Pick a free tile' }));
  expect(onStart).toHaveBeenCalledOnce();

  rerender(selection('extra-crispy'));
  expect(screen.getByText('Extra Crispy', { selector: 'p' })).toBeVisible();
  expect(maps).toHaveBeenCalledTimes(2);
});
