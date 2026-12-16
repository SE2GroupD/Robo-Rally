import { createContext, useContext } from 'react';
import {
  BoxGeometry,
  CanvasTexture,
  MeshStandardMaterial,
  PCFShadowMap,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three';
import steelImage from '../../../../../assets/steel.png';
import type { ResolutionPhase } from '../../../types/GameStateDto';
import { beltArrow, beltBand, SOLID_BAND, type ArtShape } from '../../../data/conveyorArt';
import type { BeltInputs } from '../../../data/conveyorBelts';

export const HAZARD = '#f6c945';

/**
 * How every board renderer is set up. The warm-up uses the same settings, so the shaders it compiles
 * are exactly the ones the game board asks for and the browser can reuse them.
 */
export const RENDERER = {
  shadows: { type: PCFShadowMap },
  gl: { alpha: true, antialias: true },
  camera: { fov: 32, near: 0.1, far: 300, position: [0, 20, 14] as [number, number, number] },
};
/** Height of the top of a floor tile; everything standing on a tile starts here. */
export const FLOOR_TOP = 0.12;
export const LASER_HEIGHT = FLOOR_TOP + 0.17;
export const LASER_MUZZLE_Z = 0.225;

const LASER_BARRELS = [[0], [-0.09, 0.09], [-0.12, 0, 0.12]] as const;

export function laserBarrelOffsets(beams: number): readonly number[] {
  return LASER_BARRELS[Math.min(Math.max(beams, 1), 3) - 1];
}

export interface SceneSettings {
  /** The player asked for less motion: nothing idles, robots jump straight to their tile. */
  still: boolean;
  /** The replay phase being shown, so the elements that act in it can light up. */
  phase?: ResolutionPhase;
}

export const SceneSettingsContext = createContext<SceneSettings>({ still: false });

export const useSceneSettings = () => useContext(SceneSettingsContext);

const textures = new Map<string, Texture | null>();

/**
 * A texture painted once on a 2D canvas and shared by every tile that shows it.
 * Without a 2D canvas (as in tests) the surfaces simply stay plain.
 */
export function paintedTexture(
  key: string,
  width: number,
  height: number,
  paint: (context: CanvasRenderingContext2D) => void,
): Texture | null {
  if (!textures.has(key)) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    let texture: Texture | null = null;
    if (context) {
      paint(context);
      texture = new CanvasTexture(canvas);
      texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
    }
    textures.set(key, texture);
  }
  return textures.get(key)!;
}

/** The same steel plate as the flat board, so both views feel like one factory floor. */
export function steelTexture(): Texture {
  if (!textures.has('steel')) {
    const texture = new TextureLoader().load(steelImage);
    texture.colorSpace = SRGBColorSpace;
    textures.set('steel', texture);
  }
  return textures.get('steel')!;
}

/** Diagonal yellow and black hazard stripes. */
export function hazardStripes(): Texture | null {
  const texture = paintedTexture('hazard', 128, 32, (context) => {
    context.fillStyle = '#15171b';
    context.fillRect(0, 0, 128, 32);
    context.fillStyle = HAZARD;
    for (let x = -32; x < 160; x += 32) {
      context.beginPath();
      context.moveTo(x, 32);
      context.lineTo(x + 16, 32);
      context.lineTo(x + 32, 0);
      context.lineTo(x + 16, 0);
      context.fill();
    }
  });
  if (texture) {
    texture.wrapS = RepeatWrapping;
  }
  return texture;
}

/** A belt surface with chevrons pointing up the texture (north before turning). */
export function beltTexture(express: boolean): Texture | null {
  const texture = paintedTexture(`belt-${express}`, 64, 128, (context) => {
    context.fillStyle = '#1b2026';
    context.fillRect(0, 0, 64, 128);
    // Ribs across the belt.
    context.fillStyle = '#232a32';
    for (let y = 0; y < 128; y += 8) context.fillRect(0, y, 64, 3);
    context.strokeStyle = express ? '#5fd3ff' : HAZARD;
    context.lineWidth = 9;
    context.lineJoin = 'round';
    for (const top of express ? [8, 40, 72, 104] : [24, 88]) {
      context.beginPath();
      context.moveTo(12, top + 20);
      context.lineTo(32, top);
      context.lineTo(52, top + 20);
      context.stroke();
    }
  });
  if (texture) {
    texture.wrapT = RepeatWrapping;
  }
  return texture;
}

/** A number on a coloured card, for checkpoint flags and push panels. */
export function labelTexture(text: string, background: string, ink: string): Texture | null {
  return paintedTexture(`label-${text}-${background}`, 128, 96, (context) => {
    context.fillStyle = background;
    context.fillRect(0, 0, 128, 96);
    context.fillStyle = ink;
    context.font = `900 ${text.length > 2 ? 44 : 72}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(text, 64, 52);
  });
}

const beltMaterials = new Map<boolean, MeshStandardMaterial>();

/** Every belt of a kind shares one material, so one clock moves and lights them all. */
export function beltMaterial(express: boolean): MeshStandardMaterial {
  if (!beltMaterials.has(express)) {
    const texture = beltTexture(express);
    beltMaterials.set(
      express,
      new MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: '#ffffff',
        emissiveIntensity: 0.35,
        metalness: 0.3,
        roughness: 0.7,
      }),
    );
  }
  return beltMaterials.get(express)!;
}

/** Draws belt artwork, laid out on a 100 x 100 square, onto a canvas `size` pixels wide. */
function paintArt(context: CanvasRenderingContext2D, shapes: readonly ArtShape[], size: number) {
  const scale = size / 100;
  context.lineJoin = 'round';
  context.lineCap = 'round';
  for (const shape of shapes) {
    if (shape.kind === 'rect') {
      context.fillStyle = shape.fill;
      context.fillRect(shape.x * scale, shape.y * scale, shape.width * scale, shape.height * scale);
      continue;
    }
    context.strokeStyle = shape.stroke;
    context.lineWidth = shape.width * scale;
    context.beginPath();
    shape.points.forEach(([x, y], index) =>
      index === 0 ? context.moveTo(x * scale, y * scale) : context.lineTo(x * scale, y * scale),
    );
    if (shape.kind === 'polygon') {
      context.closePath();
      context.fillStyle = shape.fill;
      context.fill();
    }
    context.stroke();
  }
}

const beltShapeMaterials = new Map<string, MeshStandardMaterial>();

const beltShapeKey = (express: boolean, inputs: BeltInputs) =>
  `${express ? 'express' : 'regular'}-${inputs.back ? 'b' : ''}${inputs.left ? 'l' : ''}${inputs.right ? 'r' : ''}`;

/** The surface of a belt tile that turns or merges, shared by every tile of the same speed and shape. */
export function beltShapeMaterial(express: boolean, inputs: BeltInputs): MeshStandardMaterial {
  const key = beltShapeKey(express, inputs);
  if (!beltShapeMaterials.has(key)) {
    const texture = paintedTexture(`belt-shape-${key}`, 128, 128, (context) =>
      paintArt(context, beltBand(inputs, express, SOLID_BAND), 128),
    );
    beltShapeMaterials.set(
      key,
      new MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: '#ffffff',
        emissiveIntensity: 0.35,
        metalness: 0.3,
        roughness: 0.7,
        transparent: true,
      }),
    );
  }
  return beltShapeMaterials.get(key)!;
}

/** How far the arrows on turning and joining belts have travelled, in belt lengths, kept in step with the straight belts. */
export const beltFlow = { regular: 0, express: 0 };

const beltArrowMaterials = new Map<boolean, MeshStandardMaterial>();

/** The arrow head that slides along a belt that turns or joins; every such arrow of a speed shares it. */
export function beltArrowMaterial(express: boolean): MeshStandardMaterial {
  if (!beltArrowMaterials.has(express)) {
    const texture = paintedTexture(`belt-arrow-${express}`, 128, 128, (context) => paintArt(context, beltArrow(express), 128));
    beltArrowMaterials.set(
      express,
      new MeshStandardMaterial({
        map: texture,
        emissiveMap: texture,
        emissive: '#ffffff',
        emissiveIntensity: 0.35,
        metalness: 0.3,
        roughness: 0.7,
        transparent: true,
        depthWrite: false,
      }),
    );
  }
  return beltArrowMaterials.get(express)!;
}

/** Every turning or merging belt surface of a speed made so far, so the belt driver can light them with the rest. */
export function shapedBeltMaterials(express: boolean): MeshStandardMaterial[] {
  const prefix = express ? 'express-' : 'regular-';
  return [...beltShapeMaterials].filter(([key]) => key.startsWith(prefix)).map(([, material]) => material);
}

const sharedResources = new Map<string, unknown>();

/**
 * One geometry or material for every mesh that looks alike. Building a separate copy for each
 * of a board's hundreds of meshes made the first frame slow to prepare.
 */
export function shared<T>(key: string, create: () => T): T {
  if (!sharedResources.has(key)) sharedResources.set(key, create());
  return sharedResources.get(key) as T;
}

export const box = (width: number, height: number, depth: number) =>
  shared(`box ${width} ${height} ${depth}`, () => new BoxGeometry(width, height, depth));

/** A plain painted-metal surface. */
export const surface = (color: string, metalness: number, roughness: number) =>
  shared(`surface ${color} ${metalness} ${roughness}`, () => new MeshStandardMaterial({ color, metalness, roughness }));

/** A surface that gives off its own light, for markers that should read in any lighting. */
export const glow = (color: string, intensity: number) =>
  shared(`glow ${color} ${intensity}`, () => new MeshStandardMaterial({ color, emissive: color, emissiveIntensity: intensity }));
