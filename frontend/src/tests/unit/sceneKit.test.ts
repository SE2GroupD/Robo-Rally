import type * as SceneKitModule from '../../features/game/components/map/board-3d/sceneKit';
import { stubCanvas2d } from '../fixtures/canvas2d';

type SceneKit = typeof SceneKitModule;

/** A fresh copy of the module, so its texture cache starts empty. */
async function freshKit(): Promise<SceneKit> {
  vi.resetModules();
  return import('../../features/game/components/map/board-3d/sceneKit');
}

afterEach(() => vi.restoreAllMocks());

describe('sceneKit textures', () => {
  it('paints each texture once and shares it', async () => {
    stubCanvas2d();
    const kit = await freshKit();
    const paint = vi.fn();

    const first = kit.paintedTexture('demo', 8, 8, paint);
    expect(first).not.toBeNull();
    expect(kit.paintedTexture('demo', 8, 8, paint)).toBe(first);
    expect(paint).toHaveBeenCalledTimes(1);

    expect(kit.hazardStripes()?.wrapS).toBe(1000);
    expect(kit.beltTexture(false)?.wrapT).toBe(1000);
    expect(kit.beltTexture(true)).not.toBe(kit.beltTexture(false));
    expect(kit.labelTexture('7', '#000', '#fff')).not.toBeNull();
    expect(kit.labelTexture('1 3 5', '#000', '#fff')).not.toBeNull();
    expect(kit.steelTexture()).toBe(kit.steelTexture());
  });

  it('makes one material for each shape of turning belt and lists them by speed', async () => {
    stubCanvas2d();
    const kit = await freshKit();
    const left = { back: false, left: true, right: false };
    const right = { back: false, left: false, right: true };

    const regular = kit.beltShapeMaterial(false, left);
    expect(kit.beltShapeMaterial(false, left)).toBe(regular);
    expect(kit.beltShapeMaterial(false, right)).not.toBe(regular);
    expect(kit.beltShapeMaterial(true, left)).not.toBe(regular);
    expect(regular.map).not.toBeNull();
    expect(regular.transparent).toBe(true);

    expect(kit.shapedBeltMaterials(false)).toHaveLength(2);
    expect(kit.shapedBeltMaterials(true)).toHaveLength(1);
  });

  it('leaves surfaces plain without a 2D canvas', async () => {
    stubCanvas2d(null);
    const kit = await freshKit();

    expect(kit.paintedTexture('demo', 8, 8, vi.fn())).toBeNull();
    expect(kit.hazardStripes()).toBeNull();
    expect(kit.beltTexture(true)).toBeNull();
  });
});
