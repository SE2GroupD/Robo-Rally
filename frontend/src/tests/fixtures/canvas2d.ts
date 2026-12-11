/** jsdom has no 2D canvas; this one accepts every drawing call so painted textures can be built. */
export function stubCanvas2d(context: '2d' | null = '2d') {
  const drawing = new Proxy<Record<string, unknown>>(
    {
      measureText: () => ({ actualBoundingBoxLeft: 0, actualBoundingBoxRight: 0 }),
    },
    {
      get: (target, key) => (key in target ? target[key as string] : () => undefined),
      set: (target, key, value) => {
        target[key as string] = value;
        return true;
      },
    },
  );
  return vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockImplementation(((kind: string) => (kind === context ? drawing : null)) as never);
}
