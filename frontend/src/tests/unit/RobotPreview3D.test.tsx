import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import RobotPreview3D from '../../features/game/components/room/robot-section/RobotPreview3D';
import { usePrefersReducedMotion } from '../../features/game/hooks/usePrefersReducedMotion';

const frame = vi.hoisted(() => ({ callback: undefined as ((state: unknown, delta: number) => void) | undefined }));
vi.mock('@react-three/fiber', () => ({
  Canvas: ({ children, frameloop }: { children: ReactNode; frameloop: string }) => (
    <div data-testid="preview-canvas" data-frameloop={frameloop}>
      {children}
    </div>
  ),
  useFrame: (callback: (state: unknown, delta: number) => void) => {
    frame.callback = callback;
  },
}));
vi.mock('../../features/game/hooks/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: vi.fn() }));
vi.mock('../../features/game/components/map/board-3d/RobotAppearance', () => ({
  RobotAppearance: ({ avatarId }: { avatarId: number }) => <span>Robot model {avatarId}</span>,
}));

it('rotates the selected robot and stops animation when reduced motion is enabled', () => {
  const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
  try {
    vi.mocked(usePrefersReducedMotion).mockReturnValue(false);
    const { container, rerender } = render(<RobotPreview3D avatarId={3} />);
    expect(screen.getByText('Robot model 3')).toBeInTheDocument();
    expect(screen.getByTestId('preview-canvas')).toHaveAttribute('data-frameloop', 'always');
    const robot = container.querySelector('group')!;
    const rotation = { y: 0 };
    Object.assign(robot, { rotation });
    frame.callback?.({}, 2);
    expect(rotation.y).toBeCloseTo(0.9);

    vi.mocked(usePrefersReducedMotion).mockReturnValue(true);
    rerender(<RobotPreview3D avatarId={3} />);
    expect(screen.getByTestId('preview-canvas')).toHaveAttribute('data-frameloop', 'demand');
    frame.callback?.({}, 2);
    expect(rotation.y).toBeCloseTo(0.9);
  } finally {
    consoleError.mockRestore();
  }
});
