import { render, screen, waitFor } from '@testing-library/react';
import { RobotPreview } from '../../features/game/components/room/robot-section/RobotPreview';
import { AVATAR_MAP } from '../../features/game/data/avatars';

const preview = vi.hoisted(() => ({ fail: false }));
vi.mock('../../features/game/components/room/robot-section/RobotPreview3D', () => ({
  default: ({ avatarId }: { avatarId: number }) => {
    if (preview.fail) throw new Error('3D preview failed');
    return <span>3D robot {avatarId}</span>;
  },
}));

beforeEach(() => {
  preview.fail = false;
  vi.stubGlobal('WebGLRenderingContext', function WebGLRenderingContext() {});
});
afterEach(() => vi.unstubAllGlobals());

it('shows the selected 3D robot when WebGL is available', async () => {
  render(<RobotPreview avatarId={2} />);
  expect(await screen.findByText('3D robot 2')).toBeInTheDocument();
});

it('falls back to the robot image when 3D rendering fails and retries for a different robot', async () => {
  preview.fail = true;
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const { rerender } = render(<RobotPreview avatarId={2} />);
    await waitFor(() => expect(consoleError).toHaveBeenCalled());
    expect(screen.getByLabelText('Preview of robot 2').querySelector('img')).toHaveAttribute('src', AVATAR_MAP[2]);
    preview.fail = false;
    rerender(<RobotPreview avatarId={3} />);
    expect(await screen.findByText('3D robot 3')).toBeInTheDocument();
  } finally {
    consoleError.mockRestore();
  }
});
