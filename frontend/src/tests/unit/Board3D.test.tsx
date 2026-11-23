import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useImperativeHandle, type ComponentProps, type ReactNode } from 'react';
import { Board3D } from '../../features/game/components/map/board-3d/Board3D';
import type { BoardScene } from '../../features/game/components/map/board-3d/BoardScene';
import { Map, type MapRobot } from '../../features/game/components/map/Map';
import { AVATAR_MAP } from '../../features/game/data/avatars';
import { gridBoard } from '../../features/game/data/board3d';
import type { AvatarId } from '../../features/game/types/Board';
import { defaultMapLayout } from '../fixtures/mapLayouts';

const zoomBy = vi.fn();
const scene = vi.hoisted(() => ({
  props: undefined as ComponentProps<typeof BoardScene> | undefined,
  cameraReady: true,
  broken: false,
}));

// WebGL is out of reach in jsdom; the scene itself is covered with the three.js test renderer.
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children, className, frameloop }: { children: ReactNode; className: string; frameloop: string }) => (
    <div data-testid="canvas" className={className} data-frameloop={frameloop}>
      {children}
    </div>
  ),
}));
vi.mock('../../features/game/components/map/board-3d/BoardScene', () => ({
  BoardScene: (props: ComponentProps<typeof BoardScene>) => {
    scene.props = props;
    useImperativeHandle(props.camera, () => (scene.cameraReady ? { zoomBy } : (null as never)));
    if (scene.broken) throw new Error('WebGL context could not be created');
    return (
      <>
        <button type="button" onClick={() => props.onZoomRange?.({ canZoomIn: false, canZoomOut: true })}>
          Reach closest
        </button>
        <button type="button" onClick={props.onReady}>
          Shaders compiled
        </button>
        <button type="button" onClick={props.onFirstFrame}>
          First frame
        </button>
      </>
    );
  },
}));
vi.mock('../../features/game/hooks/useWebGLSupport', () => ({ useWebGLSupport: () => true }));

const robots: MapRobot[] = [
  { playerId: 'me', x: 0, y: 0, direction: 'EAST', avatarId: 2, hue: 0, isCurrentPlayer: true, playedCard: 'MOVE_2' },
  { playerId: 'rival', x: 1, y: 1, direction: 'NORTH', avatarId: 5, hue: 60 },
];

beforeEach(() => {
  zoomBy.mockClear();
  scene.cameraReady = true;
  scene.broken = false;
});

describe('Board3D', () => {
  it('names each robot and floats its played card and "you" badge over it', () => {
    render(<Board3D board={gridBoard(3, 3, [])} robots={robots} phase="BELT" />);

    const map = screen.getByRole('region', { name: 'Game map' });
    expect(map).toHaveAttribute('data-phase', 'BELT');
    expect(within(map).getByRole('img', { name: 'Robot Player 2' })).toBeInTheDocument();
    expect(within(map).getByRole('img', { name: 'Robot Player 5' })).toBeInTheDocument();
    expect(within(map).getByLabelText('Played Move 2')).toBeInTheDocument();
    expect(within(map).getAllByLabelText('Your robot')).toHaveLength(1);
    expect(scene.props?.keyTarget).toBe(map);
    expect(scene.props?.labels?.current.size).toBe(2);
  });

  it('names an unknown avatar after the first robot picture', () => {
    render(<Board3D board={gridBoard(3, 3, [])} robots={[{ ...robots[1], avatarId: 9 as AvatarId }]} />);
    expect(screen.getByRole('img', { name: 'Robot Player 9' })).toHaveAttribute('src', AVATAR_MAP[1]);
  });

  it('draws nothing until the shaders are compiled, then reports the first frame', async () => {
    const onShown = vi.fn();
    render(<Board3D board={gridBoard(3, 3, [])} robots={robots} nextCheckpoint={2} onShown={onShown} />);
    const canvas = screen.getByTestId('canvas');

    expect(canvas).toHaveAttribute('data-frameloop', 'never');
    expect(scene.props?.nextCheckpoint).toBe(2);

    await userEvent.click(screen.getByRole('button', { name: 'Shaders compiled' }));
    expect(canvas).toHaveAttribute('data-frameloop', 'always');
    expect(onShown).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'First frame' }));
    expect(onShown).toHaveBeenCalledTimes(1);
  });

  it('forgets the label of a robot that leaves', () => {
    const { rerender } = render(<Board3D board={gridBoard(3, 3, [])} robots={robots} />);
    rerender(<Board3D board={gridBoard(3, 3, [])} robots={robots.slice(1)} />);
    expect([...scene.props!.labels!.current.keys()]).toEqual(['rival']);
  });

  it('zooms the camera with the buttons and disables the one at its limit', async () => {
    const user = userEvent.setup();
    render(<Board3D board={gridBoard(3, 3, [])} robots={[]} />);

    await user.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomBy).toHaveBeenLastCalledWith(0.8);
    await user.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(zoomBy).toHaveBeenLastCalledWith(1.25);

    await user.click(screen.getByRole('button', { name: 'Reach closest' }));
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled();
  });

  it('ignores the zoom buttons until the camera is ready', async () => {
    scene.cameraReady = false;
    render(<Board3D board={gridBoard(3, 3, [])} robots={[]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    await userEvent.click(screen.getByRole('button', { name: 'Zoom out' }));
    expect(zoomBy).not.toHaveBeenCalled();
  });

  it('shows a grabbing hand while the board is dragged', () => {
    render(<Board3D board={gridBoard(3, 3, [])} robots={[]} />);
    const map = screen.getByRole('region', { name: 'Game map' });

    expect(map).toHaveClass('cursor-grab', 'select-none');
    fireEvent.pointerDown(map);
    expect(map).toHaveClass('cursor-grabbing');
    fireEvent.pointerUp(map);
    expect(map).toHaveClass('cursor-grab');
    fireEvent.pointerDown(map);
    fireEvent.pointerCancel(map);
    expect(map).toHaveClass('cursor-grab');
  });
});

describe('Map in 3D', () => {
  it('builds a catalog layout', async () => {
    render(<Map layout={defaultMapLayout} width={13} height={10} tiles={[]} robots={robots} currentPlayerId="rival" />);
    await screen.findByRole('region', { name: 'Game map' });

    expect(scene.props?.board).toMatchObject({ width: 13, height: 10 });
    expect(scene.props?.robots.map((robot) => robot.isCurrentPlayer)).toEqual([false, true]);
  });

  it('builds the server grid when there is no layout', async () => {
    render(<Map width={4} height={2} tiles={[{ x: 0, y: 0, hasPit: true }]} robots={[]} />);
    await screen.findByRole('region', { name: 'Game map' });
    expect(scene.props?.board.tiles).toHaveLength(8);
  });

  it('falls back to the flat board if 3D drawing cannot start', async () => {
    scene.broken = true;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(<Map layout={defaultMapLayout} width={13} height={10} tiles={[]} robots={robots} />);

    const map = await screen.findByRole('region', { name: 'Game map' });
    expect(within(map).getByRole('region', { name: 'Map layout' })).toBeInTheDocument();
    vi.restoreAllMocks();
  });

  it('reports a broken layout instead of drawing it', () => {
    render(<Map layout={{ mapId: 'broken-map', name: 'Broken Map', boards: [] }} width={1} height={1} tiles={[]} robots={[]} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Map layout is invalid');
  });
});
