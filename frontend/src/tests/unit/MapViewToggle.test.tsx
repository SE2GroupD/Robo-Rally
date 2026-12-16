import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Map } from '../../features/game/components/map/Map';
import { useWebGLSupport } from '../../features/game/hooks/useWebGLSupport';

vi.mock('../../features/game/hooks/useWebGLSupport', () => ({ useWebGLSupport: vi.fn() }));
vi.mock('../../features/game/components/map/board-3d/Board3D', () => ({
  Board3D: () => <div>3D board</div>,
}));

const props = { width: 2, height: 2, tiles: [], robots: [] };

beforeEach(() => {
  localStorage.clear();
  vi.mocked(useWebGLSupport).mockReturnValue(true);
});

describe('board view', () => {
  it('switches views and remembers the selection when the map is reopened', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Map {...props} />);
    expect(await screen.findByText('3D board')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '2D view' }));
    expect(screen.getByRole('region', { name: 'Game map' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2D view' })).toHaveAttribute('aria-pressed', 'true');
    unmount();
    render(<Map {...props} />);
    expect(screen.getByRole('region', { name: 'Game map' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '3D view' }));
    expect(await screen.findByText('3D board')).toBeInTheDocument();
  });

  it('falls back to 2D when WebGL is unavailable without overwriting the preference', () => {
    localStorage.setItem('roborally.mapView', '3d');
    vi.mocked(useWebGLSupport).mockReturnValue(false);
    render(<Map {...props} />);
    expect(screen.getByRole('region', { name: 'Game map' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '3D view' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('3D is unavailable');
    expect(localStorage.getItem('roborally.mapView')).toBe('3d');
  });
});

it('keeps the board usable when browser storage cannot be read or written', async () => {
  const getItem = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
    throw new Error('Storage unavailable');
  });
  const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new Error('Storage unavailable');
  });
  try {
    render(<Map {...props} />);
    expect(await screen.findByText('3D board')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '2D view' }));
    expect(screen.getByRole('region', { name: 'Game map' })).toBeInTheDocument();
  } finally {
    getItem.mockRestore();
    setItem.mockRestore();
  }
});
