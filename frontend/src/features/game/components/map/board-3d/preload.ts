/**
 * Loads the 3D board and compiles its shaders in the background, so that by the time a game opens
 * it can be drawn at once instead of the screen waiting on the graphics card.
 */
export function preloadBoard3D() {
  if (typeof WebGLRenderingContext === 'undefined') return;
  void import('./warmUp').then((module) => module.warmUpBoard3D());
}
