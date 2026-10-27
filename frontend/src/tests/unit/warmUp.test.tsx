import type { ReactElement } from 'react';

const root = vi.hoisted(() => ({
  configure: vi.fn(async () => undefined),
  render: vi.fn(),
  unmount: vi.fn(),
}));
vi.mock('@react-three/fiber', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createRoot: () => root,
  extend: vi.fn(),
}));

type Ready = ReactElement<{ onReady: () => void; nextCheckpoint: number }>;

beforeEach(() => {
  vi.resetModules();
  root.configure.mockClear();
  root.render.mockReset();
  root.unmount.mockClear();
});

describe('warmUpBoard3D', () => {
  it('compiles a sample board once on a hidden canvas, then lets it go', async () => {
    root.render.mockImplementation((scene: Ready) => scene.props.onReady());
    const { warmUpBoard3D } = await import('../../features/game/components/map/board-3d/warmUp');

    await warmUpBoard3D();
    await warmUpBoard3D();

    expect(root.configure).toHaveBeenCalledTimes(1);
    expect(root.configure).toHaveBeenCalledWith(expect.objectContaining({ frameloop: 'never' }));
    expect((root.render.mock.calls[0][0] as Ready).props.nextCheckpoint).toBe(2);
    expect(root.unmount).toHaveBeenCalledTimes(1);
  });

  it('gives up quietly when the browser cannot draw', async () => {
    root.configure.mockRejectedValueOnce(new Error('no WebGL'));
    const { warmUpBoard3D } = await import('../../features/game/components/map/board-3d/warmUp');
    await expect(warmUpBoard3D()).resolves.toBeUndefined();
  });
});

describe('preloadBoard3D', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('starts the warm-up where WebGL exists', async () => {
    vi.stubGlobal('WebGLRenderingContext', Object);
    const warmUp = vi.fn();
    vi.doMock('../../features/game/components/map/board-3d/warmUp', () => ({ warmUpBoard3D: warmUp }));
    const { preloadBoard3D } = await import('../../features/game/components/map/board-3d/preload');

    preloadBoard3D();
    await vi.waitFor(() => expect(warmUp).toHaveBeenCalled());
  });

  it('does nothing without WebGL', async () => {
    vi.stubGlobal('WebGLRenderingContext', undefined);
    const warmUp = vi.fn();
    vi.doMock('../../features/game/components/map/board-3d/warmUp', () => ({ warmUpBoard3D: warmUp }));
    const { preloadBoard3D } = await import('../../features/game/components/map/board-3d/preload');

    preloadBoard3D();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(warmUp).not.toHaveBeenCalled();
  });
});
