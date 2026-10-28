import { act, renderHook } from '@testing-library/react';
import { usePrefersReducedMotion } from '../../features/game/hooks/usePrefersReducedMotion';
import { useWebGLSupport } from '../../features/game/hooks/useWebGLSupport';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('usePrefersReducedMotion', () => {
  it('assumes full motion when the browser cannot be asked', () => {
    vi.stubGlobal('matchMedia', undefined);
    expect(renderHook(usePrefersReducedMotion).result.current).toBe(false);
  });

  it('follows the system setting as it changes', () => {
    const listeners = new Set<() => void>();
    const query = {
      matches: true,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
    };
    vi.stubGlobal('matchMedia', (text: string) => (text === '(prefers-reduced-motion: reduce)' ? query : null));

    const { result, unmount } = renderHook(usePrefersReducedMotion);
    expect(result.current).toBe(true);

    query.matches = false;
    act(() => listeners.forEach((listener) => listener()));
    expect(result.current).toBe(false);

    unmount();
    expect(listeners.size).toBe(0);
  });
});

describe('useWebGLSupport', () => {
  it('is off where WebGL does not exist', () => {
    vi.stubGlobal('WebGLRenderingContext', undefined);
    expect(renderHook(useWebGLSupport).result.current).toBe(false);
  });

  it('is on where it does', () => {
    vi.stubGlobal('WebGLRenderingContext', Object);
    expect(renderHook(useWebGLSupport).result.current).toBe(true);
  });
});
