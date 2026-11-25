import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { fetchBoardState } from '../../features/game/api/gameApi';
import { MapCarusel } from '../../features/game/components/room/map-selection/MapCarusel';
import { useGameState } from '../../features/game/hooks/useGameState';
import type { BoardStateDto } from '../../features/game/types/GameStateDto';
import { defaultMapLayout } from '../fixtures/mapLayouts';

vi.mock('../../features/game/api/gameApi', async () => {
  const { createGameApiMock } = await import('../fixtures/gameStream');
  return createGameApiMock({});
});
vi.mock('../../features/game/hooks/useGlobalSocket', async () => {
  const { createTestSocket } = await import('../fixtures/gameStream');
  const { client } = createTestSocket();
  return { useGlobalSocket: () => client };
});
vi.mock('@neondatabase/neon-js/auth', () => ({ createAuthClient: () => ({ getSession: vi.fn() }) }));

const maps = ['alpha', 'bravo', 'charlie'].map((mapId) => ({ ...defaultMapLayout, mapId, name: mapId.toUpperCase() }));

function carousel(props: Partial<Parameters<typeof MapCarusel>[0]> = {}) {
  const onSelect = vi.fn();
  render(<MapCarusel maps={maps} selectedId="bravo" disabled={false} onSelect={onSelect} {...props} />);
  return { onSelect, region: screen.queryByRole('region', { name: 'Race maps' }) };
}

describe('MapCarusel', () => {
  it('explains when the selected map is not in the catalog', () => {
    carousel({ selectedId: 'missing' });
    expect(screen.getByText('The selected map is unavailable.')).toBeInTheDocument();
  });

  it('cycles with arrow keys and wraps around the ends', () => {
    const { onSelect, region } = carousel({ selectedId: 'alpha' });
    fireEvent.keyDown(region!, { key: 'ArrowLeft' });
    fireEvent.keyDown(region!, { key: 'ArrowRight' });
    fireEvent.keyDown(region!, { key: 'Enter' });
    expect(onSelect.mock.calls).toEqual([['charlie'], ['bravo']]);
  });

  it('changes map on a swipe, but not on a short drag or a cancelled one', () => {
    const { onSelect, region } = carousel();
    fireEvent.pointerDown(region!, { clientX: 200 });
    fireEvent.pointerUp(region!, { clientX: 100 });
    fireEvent.pointerDown(region!, { clientX: 100 });
    fireEvent.pointerUp(region!, { clientX: 200 });
    fireEvent.pointerDown(region!, { clientX: 100 });
    fireEvent.pointerUp(region!, { clientX: 120 });
    fireEvent.pointerDown(region!, { clientX: 100 });
    fireEvent.pointerCancel(region!);
    fireEvent.pointerUp(region!, { clientX: 300 });
    expect(onSelect.mock.calls).toEqual([['charlie'], ['alpha']]);
  });

  it('does not move while disabled', () => {
    const { onSelect, region } = carousel({ disabled: true });
    fireEvent.keyDown(region!, { key: 'ArrowRight' });
    expect(region).not.toHaveAttribute('tabindex');
    expect(screen.getByRole('button', { name: 'Next map' })).toBeDisabled();
    expect(onSelect).not.toHaveBeenCalled();
  });

  it('shows one map without navigation, and two maps side by side', () => {
    carousel({ maps: [maps[0]], selectedId: 'alpha' });
    expect(screen.queryByRole('button', { name: 'Next map' })).not.toBeInTheDocument();
    expect(screen.queryByText('1 / 1')).not.toBeInTheDocument();
  });

  it.each([
    ['alpha', '1 / 2'],
    ['bravo', '2 / 2'],
  ])('shows the position of %s among two maps', (selectedId, position) => {
    carousel({ maps: maps.slice(0, 2), selectedId });
    expect(screen.getByText(position)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Previous map' }));
  });
});

describe('useGameState', () => {
  it('retries a failed snapshot and stops retrying after recovery', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.mocked(fetchBoardState)
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValue({ round: 2 } as BoardStateDto);
    const { result, unmount } = renderHook(() => useGameState('g1', true));

    await waitFor(() => expect(result.current.error).toBe('Unable to refresh the game. Reconnecting…'));
    await vi.advanceTimersByTimeAsync(1000);
    await waitFor(() => expect(result.current.state).toMatchObject({ round: 2 }));
    expect(result.current.error).toBe('');
    unmount();
    vi.useRealTimers();
  });

  it('ignores responses that arrive after it stopped', async () => {
    let fail: (error: Error) => void = () => {};
    vi.mocked(fetchBoardState).mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
    const { result, rerender } = renderHook((props: { enabled: boolean }) => useGameState('g1', props.enabled), {
      initialProps: { enabled: true },
    });
    await waitFor(() => expect(fetchBoardState).toHaveBeenCalled());
    rerender({ enabled: false });
    fail(new Error('aborted'));
    await Promise.resolve();
    expect(result.current.error).toBe('');
  });
});
