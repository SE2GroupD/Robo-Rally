/**
 * Whether this browser has 3D drawing at all; without it the flat board is shown instead.
 * Starting a throwaway WebGL context to be sure cost a noticeable pause, so a browser that has WebGL
 * but refuses a context is caught when the board tries to start one.
 */
export function useWebGLSupport() {
  return typeof WebGLRenderingContext !== 'undefined';
}
