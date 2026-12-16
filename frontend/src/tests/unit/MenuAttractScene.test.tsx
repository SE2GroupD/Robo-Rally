import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import MenuAttractScene from '../../features/game/components/map/board-3d/MenuAttractScene';
import { usePrefersReducedMotion } from '../../features/game/hooks/usePrefersReducedMotion';
import type { SceneRobot } from '../../features/game/components/map/board-3d/BoardScene';

vi.mock('@react-three/fiber', () => ({ Canvas: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock('../../features/game/components/map/board-3d/BoardScene', () => ({
  BoardScene: ({ robots, interactive }: { robots: SceneRobot[]; interactive: boolean }) => (
    <output data-testid="scene" data-interactive={String(interactive)}>
      {robots[0].x}
      <span data-testid="positions">{robots.map((robot) => `${robot.x},${robot.y}`).join('|')}</span>
    </output>
  ),
}));
vi.mock('../../features/game/hooks/usePrefersReducedMotion', () => ({ usePrefersReducedMotion: vi.fn() }));

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('WebGLRenderingContext', function WebGLRenderingContext() {});
  vi.mocked(usePrefersReducedMotion).mockReturnValue(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('moves the robots through the decorative scene', () => {
  render(<MenuAttractScene />);
  expect(screen.getByTestId('positions')).toHaveTextContent('1,2|6,2|2,5');
  expect(screen.getByTestId('scene')).toHaveAttribute('data-interactive', 'false');
  act(() => vi.advanceTimersByTime(1200));
  expect(screen.getByTestId('positions')).toHaveTextContent('2,2|6,2|2,5');
  act(() => vi.advanceTimersByTime(1200));
  expect(screen.getByTestId('positions')).toHaveTextContent('2,2|6,3|2,5');
  act(() => vi.advanceTimersByTime(1200));
  expect(screen.getByTestId('positions')).toHaveTextContent('2,2|6,3|3,5');
});

it('uses the static background for reduced motion', () => {
  vi.mocked(usePrefersReducedMotion).mockReturnValue(true);
  render(<MenuAttractScene />);
  expect(screen.queryByTestId('scene')).not.toBeInTheDocument();
});

it('uses the static background when WebGL is unavailable', () => {
  vi.stubGlobal('WebGLRenderingContext', undefined);
  render(<MenuAttractScene />);
  expect(screen.queryByTestId('scene')).not.toBeInTheDocument();
});
